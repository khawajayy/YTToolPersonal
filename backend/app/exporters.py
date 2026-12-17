from __future__ import annotations

import csv
import io
import json
import re
import zipfile
from concurrent.futures import ThreadPoolExecutor

import httpx

from app.models import AnalysisResult, ExportRequest, VideoAnalytics


PROMPT_TEMPLATES: dict[str, dict[str, str]] = {
    "competitor_deep_dive": {
        "label": "Competitor & Channel Deep Dive",
        "description": "Compare channels, outlier videos, content positioning, revenue potential, and winning formulas.",
        "instruction": (
            "You are a senior YouTube growth strategist and media analyst. "
            "Compare the channels and videos in the dataset below. Provide:\n"
            "1. **Executive Comparison Table**: Compare average/median views, engagement rates, upload cadence, and estimated monthly revenue potential.\n"
            "2. **Outlier & Viral Pattern Analysis**: Explain WHY the top outlier videos outperformed their channel medians (packaging, topic angle, hook, pacing).\n"
            "3. **Monetization & Business Model Critique**: Assess AdSense vs. sponsorship potential, Long-form vs. Shorts efficiency, and untapped revenue levers.\n"
            "4. **Content & Script Patterns**: Compare opening 30-60s hooks, speaking pace (WPM), recurring topics/keywords, and retention structure.\n"
            "5. **Actionable Playbook**: Give 5 concrete video concepts (with titles, thumbnail visual concepts, and opening 15-second hooks) designed to outperform these benchmarks."
        ),
    },
    "hook_script_audit": {
        "label": "Viral Hook, Pacing & Script Audit",
        "description": "Dissect opening 30s/60s hooks, storytelling structure, pacing (WPM), and retention mechanics.",
        "instruction": (
            "You are an elite YouTube scriptwriter and retention editor. "
            "Analyze the timestamped scripts, 30s/60s hooks, speaking pace (WPM), and chapter structures below. Provide:\n"
            "1. **Hook Breakdown**: Score each video's first 30 seconds (curiosity gap, stakes, clarity, speed to value) and quote exact lines that work or drag.\n"
            "2. **Pacing & Narrative Arc**: Compare WPM, section transitions, and payoff timing using the timestamps.\n"
            "3. **Winning Script Framework**: Synthesize the highest-performing structural template across these videos.\n"
            "4. **Rewrite Examples**: Rewrite the weakest hook into 3 high-retention alternatives."
        ),
    },
    "monetization_strategy": {
        "label": "Revenue, RPM & Monetization Audit",
        "description": "Evaluate money-making potential, AdSense vs. sponsors, niche RPM leverage, and expansion paths.",
        "instruction": (
            "You are a YouTube media CFO and creator-economy monetization strategist. "
            "Using the analytics and revenue estimates below, provide:\n"
            "1. **Revenue Breakdown**: Compare estimated AdSense (min/mid/max) and sponsorship potential per channel and per video.\n"
            "2. **High-ROI Video Formats**: Identify which topics, video lengths (>=8m mid-rolls vs. Shorts), and audience profiles generate the highest revenue per upload.\n"
            "3. **Monetization Gaps**: Recommend sponsorships, digital products, affiliate plays, or B2B offers aligned with the transcript topics and keywords.\n"
            "4. **90-Day Revenue Growth Plan**: Concrete steps to double RPM or sponsorship yield."
        ),
    },
    "thumbnail_title_ctr": {
        "label": "Title, Thumbnail & Packaging CTR Audit",
        "description": "Compare titles, thumbnail URLs, curiosity gaps, and packaging formulas across videos.",
        "instruction": (
            "You are a YouTube packaging and CTR specialist. "
            "Analyze the titles, thumbnail URLs (and downloaded thumbnails if attached), view counts, and outlier scores below. Provide:\n"
            "1. **Title Formula Analysis**: Categorize the title structures (curiosity gap, listicle, contrarian, authority, urgency) and identify which correlate with high outlier scores.\n"
            "2. **Title-Hook Alignment**: Check how well each title's promise is fulfilled in the opening 30 seconds of the transcript.\n"
            "3. **Packaging Upgrade Matrix**: For the bottom-performing videos, propose 3 upgraded title + thumbnail concepts each."
        ),
    },
    "raw_structured": {
        "label": "Raw Structured Data Only",
        "description": "Clean Markdown export of analytics, metadata, and timestamped scripts without a wrapper prompt.",
        "instruction": "",
    },
}


def _slugify(text: str, max_len: int = 42) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return slug[:max_len] or "video"


def _filter_result(req: ExportRequest) -> tuple[AnalysisResult, list[VideoAnalytics]]:
    res = req.result
    if req.selected_video_ids:
        selected = set(req.selected_video_ids)
        videos = [v for v in res.videos if v.video_id in selected]
    else:
        videos = list(res.videos)
    return res, videos


def build_markdown_export(req: ExportRequest) -> str:
    res, videos = _filter_result(req)
    tpl = PROMPT_TEMPLATES.get(req.template, PROMPT_TEMPLATES["competitor_deep_dive"])
    lines: list[str] = []

    if tpl["instruction"]:
        lines.append("# AI Analysis Prompt")
        lines.append("")
        lines.append(tpl["instruction"])
        lines.append("")
        if req.custom_ai_instructions.strip():
            lines.append("## Additional User Instructions")
            lines.append(req.custom_ai_instructions.strip())
            lines.append("")
        lines.append("---")
        lines.append("")

    lines.append("# YouTube Analytics Dataset")
    lines.append(f"- **Generated:** {res.created_at}")
    lines.append(f"- **Niche / RPM Model:** `{res.niche}`")
    lines.append(f"- **Videos Included:** {len(videos)}")
    lines.append(f"- **Channels Covered:** {len(res.channels)}")
    lines.append("")

    if res.channels:
        lines.append("## Channel Overview & Monetization Potential")
        lines.append("")
        for ch in res.channels:
            lines.append(f"### {ch.channel_title}")
            if ch.channel_url:
                lines.append(f"- **Channel URL:** {ch.channel_url}")
            if ch.subscriber_count is not None:
                lines.append(f"- **Subscribers:** {ch.subscriber_count:,}")
            lines.append(
                f"- **Videos Analyzed:** {ch.videos_analyzed} "
                f"(Long-form: {ch.long_form_count}, Shorts: {ch.shorts_count})"
            )
            lines.append(
                f"- **Views:** Total {ch.total_views:,} | Avg {ch.avg_views:,.0f} | Median {ch.median_views:,.0f}"
            )
            lines.append(
                f"- **Engagement Rate:** {ch.avg_engagement_rate:.2f}% | "
                f"**Outliers (>=1.8x median):** {ch.outlier_count}"
            )
            if ch.avg_views_to_sub_ratio is not None:
                lines.append(f"- **Avg Views-to-Subscriber Ratio:** {ch.avg_views_to_sub_ratio:.2f}x")
            if ch.uploads_per_week > 0:
                lines.append(
                    f"- **Upload Cadence:** {ch.uploads_per_week:.2f} videos/week "
                    f"(avg every {ch.avg_days_between_uploads} days)"
                )
            if req.include_revenue:
                m = ch.monetization
                lines.append(
                    f"- **Est. Monthly Views:** {m.estimated_monthly_views:,}"
                )
                lines.append(
                    f"- **Est. Monthly AdSense:** ${m.monthly_adsense_min:,.0f} – "
                    f"${m.monthly_adsense_mid:,.0f} – ${m.monthly_adsense_max:,.0f} "
                    f"(Annual mid: ${m.annual_adsense_mid:,.0f})"
                )
                lines.append(
                    f"- **Est. Monthly Sponsorship Potential:** ${m.monthly_sponsor_min:,.0f} – "
                    f"${m.monthly_sponsor_mid:,.0f} – ${m.monthly_sponsor_max:,.0f}"
                )
                lines.append(
                    f"- **Est. Total Monthly Earning Potential:** ${m.monthly_total_min:,.0f} – "
                    f"${m.monthly_total_mid:,.0f} – ${m.monthly_total_max:,.0f}"
                )
            if ch.top_tags:
                tags_str = ", ".join(f"{t.term} ({t.count})" for t in ch.top_tags[:10])
                lines.append(f"- **Top Channel Tags:** {tags_str}")
            lines.append("")

    lines.append("## Video Breakdown")
    lines.append("")

    for idx, v in enumerate(videos, start=1):
        badge = "SHORT" if v.is_short else "LONG-FORM"
        outlier_txt = f" | OUTLIER {v.outlier_score}x" if v.is_outlier else ""
        lines.append(f"### {idx}. {v.title} [{badge}{outlier_txt}]")
        lines.append(f"- **Channel:** {v.channel_title}")
        lines.append(f"- **Video URL:** {v.url}")
        if req.include_thumbnails and v.thumbnail_url:
            lines.append(f"- **Thumbnail URL:** {v.thumbnail_url}")
        lines.append(
            f"- **Performance:** {v.view_count:,} views | "
            f"{v.like_count:,} likes | " if v.like_count is not None else f"- **Performance:** {v.view_count:,} views | "
        )
        # Cleanly format full performance line
        perf_parts = [f"{v.view_count:,} views"]
        if v.like_count is not None:
            perf_parts.append(f"{v.like_count:,} likes")
        if v.comment_count is not None:
            perf_parts.append(f"{v.comment_count:,} comments")
        perf_parts.append(f"{v.engagement_rate:.2f}% engagement")
        perf_parts.append(f"{v.views_per_day:,.1f} views/day")
        if v.outlier_score is not None:
            perf_parts.append(f"{v.outlier_score}x channel median")
        lines[-1] = f"- **Performance:** {' | '.join(perf_parts)}"

        lines.append(
            f"- **Duration:** {v.duration_formatted} ({v.duration_seconds}s) | "
            f"**Published:** {v.published_at or v.upload_date or 'Unknown'}"
        )

        if req.include_revenue:
            r = v.revenue
            lines.append(
                f"- **Est. Video AdSense (RPM ${r.rpm_min}-${r.rpm_max}):** "
                f"${r.adsense_min:,.2f} – ${r.adsense_mid:,.2f} – ${r.adsense_max:,.2f}"
            )
            lines.append(
                f"- **Est. Video Sponsorship Value:** "
                f"${r.sponsor_min:,.2f} – ${r.sponsor_mid:,.2f} – ${r.sponsor_max:,.2f}"
            )

        if req.include_metadata:
            if v.tags:
                lines.append(f"- **Tags:** {', '.join(v.tags[:20])}")
            if v.categories:
                lines.append(f"- **Categories:** {', '.join(v.categories)}")
            if v.chapters:
                ch_str = " | ".join(f"[{c.timestamp}] {c.title}" for c in v.chapters)
                lines.append(f"- **Chapters:** {ch_str}")
            if v.description:
                desc_snippet = v.description.strip().replace("\r\n", "\n")
                if len(desc_snippet) > 600:
                    desc_snippet = desc_snippet[:600] + "..."
                lines.append("- **Description:**")
                lines.append("```text")
                lines.append(desc_snippet)
                lines.append("```")

        if req.include_hooks and v.transcript_available:
            h = v.hook_analysis
            lines.append(
                f"- **Script Metrics:** {h.total_word_count:,} words | "
                f"{h.speaking_pace_wpm} WPM | "
                f"30s Hook: {h.hook_30s_word_count} words | 60s Hook: {h.hook_60s_word_count} words"
            )
            if h.top_keywords:
                lines.append(
                    "- **Top Script Keywords:** "
                    + ", ".join(f"{k.term} ({k.count})" for k in h.top_keywords[:10])
                )
            if h.top_phrases:
                lines.append(
                    "- **Top Phrases:** "
                    + ", ".join(f"{k.term} ({k.count})" for k in h.top_phrases[:6])
                )
            if h.hook_30s:
                lines.append(f"- **Opening 30s Hook:** \"{h.hook_30s}\"")

        if req.include_transcripts:
            if v.transcript_available and v.timestamped_script:
                lines.append(f"- **Timestamped Script ({v.transcript_language or 'auto'}):**")
                lines.append("```text")
                lines.append(v.timestamped_script)
                lines.append("```")
            else:
                lines.append(f"- **Timestamped Script:** Unavailable ({v.transcript_error or 'Not fetched'})")

        lines.append("")

    return "\n".join(lines)


def build_json_export(req: ExportRequest) -> str:
    res, videos = _filter_result(req)
    payload = res.model_dump()
    payload["videos"] = [v.model_dump() for v in videos]
    if not req.include_transcripts:
        for v in payload["videos"]:
            v["transcript_segments"] = []
            v["timestamped_script"] = ""
    if not req.include_metadata:
        for v in payload["videos"]:
            v["description"] = ""
            v["tags"] = []
    return json.dumps(payload, indent=2, ensure_ascii=False)


def build_csv_export(req: ExportRequest) -> str:
    _, videos = _filter_result(req)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "video_id",
        "title",
        "channel_title",
        "channel_subscribers",
        "url",
        "thumbnail_url",
        "published_at",
        "is_short",
        "duration_seconds",
        "duration_formatted",
        "view_count",
        "like_count",
        "comment_count",
        "engagement_rate_pct",
        "views_per_day",
        "views_to_sub_ratio",
        "outlier_score",
        "is_outlier",
        "rpm_mid",
        "adsense_min_usd",
        "adsense_mid_usd",
        "adsense_max_usd",
        "sponsor_mid_usd",
        "total_potential_mid_usd",
        "word_count",
        "speaking_pace_wpm",
        "hook_30s",
        "tags",
    ])
    for v in videos:
        writer.writerow([
            v.video_id,
            v.title,
            v.channel_title,
            v.channel_subscribers or "",
            v.url,
            v.thumbnail_url,
            v.published_at or v.upload_date or "",
            v.is_short,
            v.duration_seconds,
            v.duration_formatted,
            v.view_count,
            v.like_count if v.like_count is not None else "",
            v.comment_count if v.comment_count is not None else "",
            v.engagement_rate,
            v.views_per_day,
            v.views_to_sub_ratio if v.views_to_sub_ratio is not None else "",
            v.outlier_score if v.outlier_score is not None else "",
            v.is_outlier,
            v.revenue.rpm_mid,
            v.revenue.adsense_min,
            v.revenue.adsense_mid,
            v.revenue.adsense_max,
            v.revenue.sponsor_mid,
            v.revenue.total_potential_mid,
            v.hook_analysis.total_word_count,
            v.hook_analysis.speaking_pace_wpm,
            v.hook_analysis.hook_30s,
            "; ".join(v.tags),
        ])
    return buf.getvalue()


def _download_thumb(video: VideoAnalytics) -> tuple[str, bytes | None]:
    if not video.thumbnail_url:
        return video.video_id, None
    try:
        with httpx.Client(timeout=10.0, follow_redirects=True) as client:
            resp = client.get(video.thumbnail_url)
            if resp.status_code == 200 and resp.content:
                return video.video_id, resp.content
    except Exception:
        pass
    return video.video_id, None


def build_zip_bundle(req: ExportRequest) -> bytes:
    _, videos = _filter_result(req)
    md_content = build_markdown_export(req)
    json_content = build_json_export(req)
    csv_content = build_csv_export(req)

    # Download thumbnails in parallel if requested
    thumb_bytes: dict[str, bytes] = {}
    if req.include_thumbnails and videos:
        with ThreadPoolExecutor(max_workers=6) as pool:
            for vid, data in pool.map(_download_thumb, videos):
                if data:
                    thumb_bytes[vid] = data

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("AI_COMPARISON_PROMPT.md", md_content.encode("utf-8"))
        zf.writestr("analytics.json", json_content.encode("utf-8"))
        zf.writestr("videos.csv", csv_content.encode("utf-8"))

        for v in videos:
            slug = _slugify(v.title)
            if req.include_transcripts and v.timestamped_script:
                header = (
                    f"Title: {v.title}\n"
                    f"Channel: {v.channel_title}\n"
                    f"URL: {v.url}\n"
                    f"Views: {v.view_count:,}\n"
                    f"Duration: {v.duration_formatted}\n"
                    f"Language: {v.transcript_language or 'auto'}\n"
                    f"{'=' * 60}\n\n"
                )
                zf.writestr(
                    f"transcripts/{v.video_id}_{slug}.txt",
                    (header + v.timestamped_script).encode("utf-8"),
                )
            if v.video_id in thumb_bytes:
                zf.writestr(f"thumbnails/{v.video_id}_{slug}.jpg", thumb_bytes[v.video_id])

    return zip_buf.getvalue()
