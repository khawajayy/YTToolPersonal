from __future__ import annotations

import re
import statistics
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any, Callable
from urllib.parse import parse_qs, urlparse

import httpx
import yt_dlp

from app.models import (
    AnalysisResult,
    AnalyzeRequest,
    ChannelSummary,
    ChapterItem,
    HookAnalysis,
    KeywordItem,
    VideoAnalytics,
)
from app.monetization import estimate_channel_monetization, estimate_video_revenue
from app.transcript import analyze_transcript, fetch_transcript, format_timestamp


ProgressCallback = Callable[[int, str, str], None]


def normalize_url(raw: str) -> str:
    url = raw.strip()
    if not url:
        return ""
    if url.startswith("@"):
        return f"https://www.youtube.com/{url}"
    if re.fullmatch(r"[A-Za-z0-9_-]{11}", url):
        return f"https://www.youtube.com/watch?v={url}"
    if not url.startswith(("http://", "https://")):
        url = f"https://{url}"
    return url


def classify_url(url: str) -> tuple[str, str | None]:
    """Return ('video' | 'channel' | 'playlist', id_or_handle)."""
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    path = parsed.path.rstrip("/")
    qs = parse_qs(parsed.query)

    if "youtu.be" in host:
        vid = path.lstrip("/").split("/")[0]
        if vid:
            return "video", vid

    if path == "/watch" and "v" in qs:
        return "video", qs["v"][0]

    for prefix in ("/shorts/", "/live/", "/embed/"):
        if path.startswith(prefix):
            vid = path[len(prefix):].split("/")[0]
            if vid:
                return "video", vid

    if path == "/playlist" and "list" in qs:
        return "playlist", qs["list"][0]

    if path.startswith("/@") or path.startswith("/channel/") or path.startswith("/c/") or path.startswith("/user/"):
        return "channel", path

    return "video", None


def _channel_base_url(url: str) -> str:
    parsed = urlparse(url)
    parts = [p for p in parsed.path.split("/") if p]
    if not parts:
        return url.rstrip("/")
    if parts[0].startswith("@"):
        base_path = f"/{parts[0]}"
    elif parts[0] in ("channel", "c", "user") and len(parts) >= 2:
        base_path = f"/{parts[0]}/{parts[1]}"
    else:
        base_path = "/" + "/".join(parts)
    return f"https://www.youtube.com{base_path}"


def _format_duration(seconds: int) -> str:
    seconds = max(0, int(seconds))
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def _parse_iso8601_duration(dur: str) -> int:
    match = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", dur or "")
    if not match:
        return 0
    h = int(match.group(1) or 0)
    m = int(match.group(2) or 0)
    s = int(match.group(3) or 0)
    return h * 3600 + m * 60 + s


def _parse_upload_date(upload_date: str | None, published_at: str | None) -> datetime | None:
    if published_at:
        try:
            return datetime.fromisoformat(published_at.replace("Z", "+00:00"))
        except Exception:
            pass
    if upload_date and len(upload_date) == 8 and upload_date.isdigit():
        try:
            return datetime.strptime(upload_date, "%Y%m%d").replace(tzinfo=timezone.utc)
        except Exception:
            pass
    return None


def _extract_chapters_from_description(description: str) -> list[ChapterItem]:
    chapters: list[ChapterItem] = []
    if not description:
        return chapters
    pattern = re.compile(r"(?m)^(?:[-•*]\s*)?(\d{1,2}:\d{2}(?::\d{2})?)\s+[-–—:]?\s*(.+)$")
    for m in pattern.finditer(description):
        ts_str, title = m.group(1), m.group(2).strip()
        parts = [int(p) for p in ts_str.split(":")]
        if len(parts) == 2:
            sec = parts[0] * 60 + parts[1]
        else:
            sec = parts[0] * 3600 + parts[1] * 60 + parts[2]
        chapters.append(
            ChapterItem(
                title=title[:120],
                start_time=float(sec),
                timestamp=format_timestamp(sec),
            )
        )
    return chapters


def _pick_best_thumbnail(video_id: str, thumbnails: list[dict[str, Any]] | None, fallback: str = "") -> str:
    if fallback:
        return fallback
    if thumbnails:
        sorted_t = sorted(
            thumbnails,
            key=lambda t: (int(t.get("width") or 0) * int(t.get("height") or 0)),
            reverse=True,
        )
        for t in sorted_t:
            if t.get("url"):
                return str(t["url"])
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"


def _ytdlp_flat_entries(url: str, limit: int) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": "in_playlist",
        "playlistend": limit,
        "ignoreerrors": True,
        "skip_download": True,
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)
    if not info:
        return [], {}
    entries = [e for e in (info.get("entries") or []) if e]
    return entries, info


def _ytdlp_video_info(video_url: str) -> dict[str, Any] | None:
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "ignoreerrors": True,
        "noplaylist": True,
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(video_url, download=False)
    return info


def _fetch_channel_via_api(
    url: str,
    api_key: str,
    max_videos: int,
    channel_sort: str,
    content_filter: str,
) -> tuple[list[dict[str, Any]], dict[str, Any]] | None:
    """Fast YouTube Data API v3 fetch for channels. Returns (video_dicts, channel_meta) or None."""
    parsed = urlparse(url)
    parts = [p for p in parsed.path.split("/") if p]
    if not parts:
        return None

    params: dict[str, str] = {"part": "snippet,statistics,contentDetails", "key": api_key}
    if parts[0].startswith("@"):
        params["forHandle"] = parts[0].lstrip("@")
    elif parts[0] == "channel" and len(parts) >= 2:
        params["id"] = parts[1]
    elif parts[0] == "user" and len(parts) >= 2:
        params["forUsername"] = parts[1]
    else:
        return None

    with httpx.Client(timeout=20.0) as client:
        ch_resp = client.get("https://www.googleapis.com/youtube/v3/channels", params=params)
        if ch_resp.status_code != 200:
            return None
        ch_data = ch_resp.json()
        items = ch_data.get("items") or []
        if not items:
            return None
        ch = items[0]
        uploads_playlist = ch.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
        if not uploads_playlist:
            return None

        channel_meta = {
            "channel_id": ch.get("id"),
            "channel_title": ch.get("snippet", {}).get("title", "Unknown Channel"),
            "description": ch.get("snippet", {}).get("description", ""),
            "subscriber_count": int(ch.get("statistics", {}).get("subscriberCount", 0) or 0),
            "avatar_url": (
                ch.get("snippet", {}).get("thumbnails", {}).get("high", {}).get("url")
                or ch.get("snippet", {}).get("thumbnails", {}).get("default", {}).get("url")
            ),
            "channel_url": f"https://www.youtube.com/channel/{ch.get('id')}",
        }

        # Pull extra video IDs when sorting by popular or filtering Shorts/Long-form
        fetch_target = min(max_videos * 3 if (channel_sort == "popular" or content_filter != "all") else max_videos, 50)
        pl_resp = client.get(
            "https://www.googleapis.com/youtube/v3/playlistItems",
            params={
                "part": "contentDetails",
                "playlistId": uploads_playlist,
                "maxResults": fetch_target,
                "key": api_key,
            },
        )
        if pl_resp.status_code != 200:
            return None
        video_ids = [
            it["contentDetails"]["videoId"]
            for it in (pl_resp.json().get("items") or [])
            if it.get("contentDetails", {}).get("videoId")
        ]
        if not video_ids:
            return [], channel_meta

        v_resp = client.get(
            "https://www.googleapis.com/youtube/v3/videos",
            params={
                "part": "snippet,statistics,contentDetails",
                "id": ",".join(video_ids[:50]),
                "key": api_key,
            },
        )
        if v_resp.status_code != 200:
            return None

        videos_raw: list[dict[str, Any]] = []
        for v in v_resp.json().get("items") or []:
            snippet = v.get("snippet", {})
            stats = v.get("statistics", {})
            cd = v.get("contentDetails", {})
            dur_s = _parse_iso8601_duration(cd.get("duration", ""))
            is_short = dur_s > 0 and dur_s <= 61
            if content_filter == "long_form" and is_short:
                continue
            if content_filter == "shorts" and not is_short:
                continue

            thumbs_obj = snippet.get("thumbnails", {})
            thumbs_list = [
                {"id": k, "url": tv.get("url"), "width": tv.get("width"), "height": tv.get("height")}
                for k, tv in thumbs_obj.items()
                if isinstance(tv, dict) and tv.get("url")
            ]
            best_thumb = (
                thumbs_obj.get("maxres", {}).get("url")
                or thumbs_obj.get("standard", {}).get("url")
                or thumbs_obj.get("high", {}).get("url")
                or thumbs_obj.get("medium", {}).get("url")
                or f"https://i.ytimg.com/vi/{v['id']}/hqdefault.jpg"
            )
            pub = snippet.get("publishedAt")
            videos_raw.append(
                {
                    "id": v["id"],
                    "webpage_url": f"https://www.youtube.com/watch?v={v['id']}",
                    "title": snippet.get("title", "Untitled"),
                    "channel_id": channel_meta["channel_id"],
                    "channel": channel_meta["channel_title"],
                    "channel_url": channel_meta["channel_url"],
                    "channel_follower_count": channel_meta["subscriber_count"],
                    "description": snippet.get("description", ""),
                    "published_at": pub,
                    "upload_date": pub[:10].replace("-", "") if pub else None,
                    "duration": dur_s,
                    "is_short": is_short,
                    "view_count": int(stats.get("viewCount", 0) or 0),
                    "like_count": int(stats["likeCount"]) if "likeCount" in stats else None,
                    "comment_count": int(stats["commentCount"]) if "commentCount" in stats else None,
                    "thumbnail": best_thumb,
                    "thumbnails": thumbs_list,
                    "tags": snippet.get("tags") or [],
                    "categories": [snippet.get("categoryId")] if snippet.get("categoryId") else [],
                    "chapters": None,
                }
            )

        if channel_sort == "popular":
            videos_raw.sort(key=lambda x: x.get("view_count", 0), reverse=True)

        return videos_raw[:max_videos], channel_meta


def _build_video_analytics(
    info: dict[str, Any],
    req: AnalyzeRequest,
    source_url: str,
    channel_fallback: dict[str, Any] | None = None,
) -> VideoAnalytics:
    vid = str(info.get("id") or "")
    webpage_url = str(info.get("webpage_url") or f"https://www.youtube.com/watch?v={vid}")
    duration = int(info.get("duration") or 0)
    is_short = bool(
        info.get("is_short")
        or "/shorts/" in webpage_url
        or (0 < duration <= 61)
    )

    views = int(info.get("view_count") or 0)
    likes = info.get("like_count")
    likes = int(likes) if likes is not None else None
    comments = info.get("comment_count")
    comments = int(comments) if comments is not None else None

    engagement_rate = 0.0
    if views > 0:
        eng_total = (likes or 0) + (comments or 0)
        engagement_rate = round((eng_total / views) * 100.0, 2)

    upload_date = info.get("upload_date")
    published_at = info.get("published_at")
    dt = _parse_upload_date(upload_date, published_at)
    if dt and not published_at:
        published_at = dt.isoformat()

    views_per_day = 0.0
    if dt and views > 0:
        days_since = max((datetime.now(timezone.utc) - dt).total_seconds() / 86400.0, 1.0)
        views_per_day = round(views / days_since, 1)

    ch_subs = info.get("channel_follower_count")
    if ch_subs is None and channel_fallback:
        ch_subs = channel_fallback.get("subscriber_count")
    ch_subs = int(ch_subs) if ch_subs is not None else None

    views_to_sub_ratio = None
    if ch_subs and ch_subs > 0 and views > 0:
        views_to_sub_ratio = round(views / ch_subs, 3)

    # Chapters
    chapters: list[ChapterItem] = []
    raw_chapters = info.get("chapters") or []
    for ch in raw_chapters:
        st = float(ch.get("start_time") or 0.0)
        et = ch.get("end_time")
        chapters.append(
            ChapterItem(
                title=str(ch.get("title") or "Chapter"),
                start_time=st,
                end_time=float(et) if et is not None else None,
                timestamp=format_timestamp(st),
            )
        )
    if not chapters:
        chapters = _extract_chapters_from_description(str(info.get("description") or ""))

    thumbnails = [
        {
            "url": t.get("url"),
            "width": t.get("width"),
            "height": t.get("height"),
            "id": t.get("id"),
        }
        for t in (info.get("thumbnails") or [])
        if isinstance(t, dict) and t.get("url")
    ]
    thumb_url = _pick_best_thumbnail(vid, thumbnails, str(info.get("thumbnail") or ""))

    # Transcript & Hook analysis
    transcript_available = False
    transcript_lang = None
    transcript_error = None
    segments = []
    timestamped_script = ""
    hook_analysis = HookAnalysis()

    if req.include_transcripts and vid:
        segments, transcript_lang, transcript_error = fetch_transcript(vid, req.transcript_languages)
        if segments:
            transcript_available = True
            timestamped_script, hook_analysis = analyze_transcript(segments, duration)

    revenue = estimate_video_revenue(
        views=views,
        is_short=is_short,
        niche=req.niche,
        custom_long_rpm=req.custom_long_rpm,
        custom_shorts_rpm=req.custom_shorts_rpm,
        duration_seconds=duration,
        custom_long_rpm_min=req.custom_long_rpm_min,
        custom_long_rpm_max=req.custom_long_rpm_max,
        custom_shorts_rpm_min=req.custom_shorts_rpm_min,
        custom_shorts_rpm_max=req.custom_shorts_rpm_max,
    )

    ch_title = (
        info.get("channel")
        or info.get("uploader")
        or (channel_fallback.get("channel_title") if channel_fallback else None)
        or "Unknown Channel"
    )
    ch_id = info.get("channel_id") or (channel_fallback.get("channel_id") if channel_fallback else None)
    ch_url = (
        info.get("channel_url")
        or info.get("uploader_url")
        or (channel_fallback.get("channel_url") if channel_fallback else None)
    )

    return VideoAnalytics(
        video_id=vid,
        url=webpage_url,
        title=str(info.get("title") or "Untitled"),
        channel_id=ch_id,
        channel_title=str(ch_title),
        channel_url=ch_url,
        channel_subscribers=ch_subs,
        description=str(info.get("description") or ""),
        published_at=published_at,
        upload_date=upload_date,
        duration_seconds=duration,
        duration_formatted=_format_duration(duration),
        is_short=is_short,
        view_count=views,
        like_count=likes,
        comment_count=comments,
        engagement_rate=engagement_rate,
        views_per_day=views_per_day,
        views_to_sub_ratio=views_to_sub_ratio,
        thumbnail_url=thumb_url,
        thumbnails=thumbnails,
        tags=[str(t) for t in (info.get("tags") or [])],
        categories=[str(c) for c in (info.get("categories") or [])],
        chapters=chapters,
        transcript_available=transcript_available,
        transcript_language=transcript_lang,
        transcript_error=transcript_error,
        transcript_segments=segments,
        timestamped_script=timestamped_script,
        hook_analysis=hook_analysis,
        revenue=revenue,
        source_url=source_url,
    )


def _aggregate_channels(
    videos: list[VideoAnalytics],
    channel_meta_map: dict[str, dict[str, Any]],
    niche: str,
) -> list[ChannelSummary]:
    grouped: dict[str, list[VideoAnalytics]] = {}
    for v in videos:
        key = v.channel_id or v.channel_title.lower().strip()
        grouped.setdefault(key, []).append(v)

    summaries: list[ChannelSummary] = []
    for key, vids in grouped.items():
        views_list = [v.view_count for v in vids]
        median_views = float(statistics.median(views_list)) if views_list else 0.0
        avg_views = round(sum(views_list) / len(vids), 1) if vids else 0.0

        # Outlier detection: video views >= 1.8x channel median (and > 0)
        outlier_count = 0
        for v in vids:
            if median_views > 0 and len(vids) >= 2:
                score = round(v.view_count / median_views, 2)
                v.outlier_score = score
                v.is_outlier = score >= 1.8
                if v.is_outlier:
                    outlier_count += 1
            else:
                v.outlier_score = 1.0
                v.is_outlier = False

        likes_vals = [v.like_count for v in vids if v.like_count is not None]
        comments_vals = [v.comment_count for v in vids if v.comment_count is not None]
        ratios = [v.views_to_sub_ratio for v in vids if v.views_to_sub_ratio is not None]

        # Upload cadence (using total span so same-day uploads don't skew average gap)
        dates = sorted(
            [d for d in (_parse_upload_date(v.upload_date, v.published_at) for v in vids) if d is not None],
            reverse=True,
        )
        avg_days_between = None
        uploads_per_week = 0.0
        if len(dates) >= 2:
            total_span_days = (dates[0] - dates[-1]).total_seconds() / 86400.0
            effective_span = max(total_span_days, 7.0)
            avg_days_between = round(effective_span / (len(dates) - 1), 1)
            uploads_per_week = round(((len(dates) - 1) / effective_span) * 7.0, 2)

        tag_counter: Counter[str] = Counter()
        for v in vids:
            for t in v.tags:
                tag_counter[t.strip().lower()] += 1
        top_tags = [KeywordItem(term=k, count=c) for k, c in tag_counter.most_common(12)]

        meta = channel_meta_map.get(key) or {}
        sub_count = next((v.channel_subscribers for v in vids if v.channel_subscribers is not None), None)
        if sub_count is None:
            sub_count = meta.get("subscriber_count")

        long_count = sum(1 for v in vids if not v.is_short)
        shorts_count = sum(1 for v in vids if v.is_short)

        monetization = estimate_channel_monetization(
            videos=vids,
            uploads_per_week=uploads_per_week,
            niche=niche,
        )

        summaries.append(
            ChannelSummary(
                channel_key=key,
                channel_id=vids[0].channel_id or meta.get("channel_id"),
                channel_title=vids[0].channel_title or meta.get("channel_title") or "Unknown Channel",
                channel_url=vids[0].channel_url or meta.get("channel_url"),
                subscriber_count=sub_count,
                description=str(meta.get("description") or ""),
                avatar_url=meta.get("avatar_url"),
                videos_analyzed=len(vids),
                long_form_count=long_count,
                shorts_count=shorts_count,
                total_views=sum(views_list),
                avg_views=avg_views,
                median_views=round(median_views, 1),
                avg_likes=round(sum(likes_vals) / len(likes_vals), 1) if likes_vals else 0.0,
                avg_comments=round(sum(comments_vals) / len(comments_vals), 1) if comments_vals else 0.0,
                avg_engagement_rate=round(sum(v.engagement_rate for v in vids) / len(vids), 2),
                avg_views_to_sub_ratio=round(sum(ratios) / len(ratios), 3) if ratios else None,
                uploads_per_week=uploads_per_week,
                avg_days_between_uploads=avg_days_between,
                outlier_count=outlier_count,
                top_tags=top_tags,
                monetization=monetization,
            )
        )

    summaries.sort(key=lambda c: c.total_views, reverse=True)
    return summaries


def run_analysis(
    job_id: str,
    req: AnalyzeRequest,
    progress_cb: ProgressCallback | None = None,
) -> AnalysisResult:
    def report(pct: int, stage: str, detail: str = "") -> None:
        if progress_cb:
            progress_cb(pct, stage, detail)

    cleaned_urls = [normalize_url(u) for u in req.urls if u.strip()]
    warnings: list[str] = []
    channel_meta_map: dict[str, dict[str, Any]] = {}

    # Items to fetch full yt-dlp metadata for: list of (video_url, source_url, channel_fallback)
    ytdlp_targets: list[tuple[str, str, dict[str, Any] | None]] = []
    # Pre-fetched video dicts (from YouTube Data API v3): list of (info_dict, source_url, channel_fallback)
    api_prefetched: list[tuple[dict[str, Any], str, dict[str, Any] | None]] = []
    seen_video_ids: set[str] = set()

    report(5, "Resolving URLs", f"Inspecting {len(cleaned_urls)} link(s)...")

    for idx, url in enumerate(cleaned_urls):
        kind, _ = classify_url(url)
        report(
            5 + int((idx / max(len(cleaned_urls), 1)) * 20),
            "Discovering videos",
            f"Scanning {url}",
        )

        if kind == "video":
            ytdlp_targets.append((url, url, None))
            continue

        if kind == "channel":
            # Try optional YouTube Data API v3 first if key supplied
            if req.youtube_api_key:
                try:
                    api_res = _fetch_channel_via_api(
                        url=url,
                        api_key=req.youtube_api_key.strip(),
                        max_videos=req.max_videos_per_channel,
                        channel_sort=req.channel_sort,
                        content_filter=req.content_filter,
                    )
                    if api_res is not None:
                        v_list, ch_meta = api_res
                        if ch_meta.get("channel_id"):
                            channel_meta_map[ch_meta["channel_id"]] = ch_meta
                        for vdict in v_list:
                            if vdict["id"] not in seen_video_ids:
                                seen_video_ids.add(vdict["id"])
                                api_prefetched.append((vdict, url, ch_meta))
                        continue
                    else:
                        warnings.append(f"YouTube API v3 could not resolve {url}; fell back to yt-dlp.")
                except Exception as exc:
                    warnings.append(f"YouTube API v3 error for {url}: {str(exc)[:100]}; fell back to yt-dlp.")

            # Zero-setup yt-dlp channel scan
            base = _channel_base_url(url)
            tab_urls: list[str] = []
            if req.content_filter == "long_form":
                tab_urls = [f"{base}/videos"]
            elif req.content_filter == "shorts":
                tab_urls = [f"{base}/shorts"]
            else:
                tab_urls = [f"{base}/videos", f"{base}/shorts"]

            flat_pool: list[dict[str, Any]] = []
            ch_fallback: dict[str, Any] = {"channel_url": base}
            scan_limit = (
                min(req.max_videos_per_channel * 3, 60)
                if req.channel_sort == "popular"
                else req.max_videos_per_channel
            )

            for tab_idx, tab_url in enumerate(tab_urls):
                per_tab_limit = scan_limit
                if len(tab_urls) == 2 and tab_idx == 1:
                    # Include up to half as Shorts when scanning 'all'
                    per_tab_limit = max(2, scan_limit // 2)
                try:
                    entries, info = _ytdlp_flat_entries(tab_url, per_tab_limit)
                    if info:
                        ch_fallback["channel_id"] = info.get("channel_id") or ch_fallback.get("channel_id")
                        ch_fallback["channel_title"] = info.get("channel") or info.get("uploader") or ch_fallback.get("channel_title")
                        ch_fallback["subscriber_count"] = info.get("channel_follower_count") or ch_fallback.get("subscriber_count")
                        ch_fallback["description"] = info.get("description") or ch_fallback.get("description", "")
                        if info.get("thumbnails"):
                            ch_fallback["avatar_url"] = info["thumbnails"][-1].get("url")
                    for e in entries:
                        eid = e.get("id")
                        if not eid or len(str(eid)) != 11:
                            continue
                        flat_pool.append(e)
                except Exception:
                    # Shorts tab may not exist on all channels; ignore silently if /videos succeeded
                    if tab_idx == 0 and len(tab_urls) == 1:
                        warnings.append(f"Could not scan channel tab {tab_url}")

            if ch_fallback.get("channel_id"):
                channel_meta_map[ch_fallback["channel_id"]] = ch_fallback

            if req.channel_sort == "popular":
                flat_pool.sort(key=lambda e: int(e.get("view_count") or 0), reverse=True)

            added = 0
            for e in flat_pool:
                eid = str(e.get("id") or "")
                if not eid or eid in seen_video_ids:
                    continue
                seen_video_ids.add(eid)
                e_url = e.get("url") or f"https://www.youtube.com/watch?v={eid}"
                if not str(e_url).startswith("http"):
                    e_url = f"https://www.youtube.com/watch?v={eid}"
                ytdlp_targets.append((str(e_url), url, ch_fallback))
                added += 1
                if added >= req.max_videos_per_channel:
                    break

            if added == 0:
                warnings.append(f"No videos found for channel {url} with filter '{req.content_filter}'.")
            continue

        if kind == "playlist":
            try:
                entries, _ = _ytdlp_flat_entries(url, req.max_videos_per_channel)
                for e in entries:
                    eid = str(e.get("id") or "")
                    if not eid or eid in seen_video_ids:
                        continue
                    seen_video_ids.add(eid)
                    ytdlp_targets.append((f"https://www.youtube.com/watch?v={eid}", url, None))
            except Exception as exc:
                warnings.append(f"Failed to scan playlist {url}: {str(exc)[:120]}")

    total_items = len(ytdlp_targets) + len(api_prefetched)
    if total_items == 0:
        raise ValueError("No valid YouTube videos were found from the provided link(s).")

    report(28, "Extracting analytics & transcripts", f"Processing {total_items} video(s)...")

    videos: list[VideoAnalytics] = []
    completed = 0

    def process_ytdlp(item: tuple[str, str, dict[str, Any] | None]) -> VideoAnalytics | None:
        v_url, src_url, ch_fb = item
        info = _ytdlp_video_info(v_url)
        if not info or not info.get("id"):
            return None
        dur = int(info.get("duration") or 0)
        is_sh = "/shorts/" in str(info.get("webpage_url") or v_url) or (0 < dur <= 61)
        if req.content_filter == "long_form" and is_sh:
            return None
        if req.content_filter == "shorts" and not is_sh:
            return None
        return _build_video_analytics(info, req, src_url, ch_fb)

    def process_api_item(item: tuple[dict[str, Any], str, dict[str, Any] | None]) -> VideoAnalytics:
        vdict, src_url, ch_fb = item
        return _build_video_analytics(vdict, req, src_url, ch_fb)

    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(process_ytdlp, t) for t in ytdlp_targets] + [
            pool.submit(process_api_item, a) for a in api_prefetched
        ]
        for fut in as_completed(futures):
            completed += 1
            pct = 28 + int((completed / total_items) * 65)
            try:
                vid_res = fut.result()
                if vid_res is not None:
                    videos.append(vid_res)
                    report(
                        pct,
                        "Extracting analytics & transcripts",
                        f"Analyzed {completed}/{total_items}: {vid_res.title[:50]}",
                    )
            except Exception as exc:
                warnings.append(f"Skipped a video due to error: {str(exc)[:120]}")

    # Deduplicate by video_id preserving highest detail
    unique_videos: dict[str, VideoAnalytics] = {}
    for v in videos:
        unique_videos[v.video_id] = v
    final_videos = list(unique_videos.values())

    # Sort videos by views descending by default if popular, else publish date descending
    if req.channel_sort == "popular":
        final_videos.sort(key=lambda v: v.view_count, reverse=True)
    else:
        final_videos.sort(key=lambda v: v.published_at or v.upload_date or "", reverse=True)

    report(95, "Computing channel deep-dive & monetization", "Aggregating channel metrics and outlier scores...")
    channels = _aggregate_channels(final_videos, channel_meta_map, req.niche)

    result = AnalysisResult(
        job_id=job_id,
        created_at=datetime.now(timezone.utc).isoformat(),
        niche=req.niche,
        custom_long_rpm=req.custom_long_rpm,
        custom_long_rpm_min=req.custom_long_rpm_min,
        custom_long_rpm_max=req.custom_long_rpm_max,
        custom_shorts_rpm=req.custom_shorts_rpm,
        custom_shorts_rpm_min=req.custom_shorts_rpm_min,
        custom_shorts_rpm_max=req.custom_shorts_rpm_max,
        source_urls=cleaned_urls,
        videos=final_videos,
        channels=channels,
        warnings=warnings,
    )
    report(100, "Complete", f"Analyzed {len(final_videos)} video(s) across {len(channels)} channel(s).")
    return result
