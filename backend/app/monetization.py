from __future__ import annotations

import math
import statistics
from datetime import datetime, timezone

from app.models import (
    ChannelMonetization,
    NichePreset,
    RevenueEstimate,
    VideoAnalytics,
)

# Realistic global blended YouTube RPMs (revenue per 1,000 TOTAL views, accounting for
# non-monetized views, ad blockers, and international audience mix — aligned with
# real creator Studio averages & SocialBlade ranges).
NICHE_PRESETS: dict[str, NichePreset] = {
    "finance": NichePreset(
        key="finance",
        label="Finance, Investing & Crypto",
        description="Personal finance, stocks, real estate, crypto, credit cards",
        long_rpm_min=5.5,
        long_rpm_mid=10.0,
        long_rpm_max=18.0,
        shorts_rpm_min=0.04,
        shorts_rpm_mid=0.09,
        shorts_rpm_max=0.16,
        sponsor_cpm_min=18.0,
        sponsor_cpm_mid=28.0,
        sponsor_cpm_max=42.0,
    ),
    "tech_saas": NichePreset(
        key="tech_saas",
        label="Tech, AI & SaaS",
        description="Software, AI tools, coding, gadgets, tech reviews",
        long_rpm_min=3.5,
        long_rpm_mid=6.5,
        long_rpm_max=12.0,
        shorts_rpm_min=0.03,
        shorts_rpm_mid=0.07,
        shorts_rpm_max=0.13,
        sponsor_cpm_min=15.0,
        sponsor_cpm_mid=24.0,
        sponsor_cpm_max=36.0,
    ),
    "business": NichePreset(
        key="business",
        label="Business & Marketing",
        description="Entrepreneurship, e-commerce, digital marketing, productivity",
        long_rpm_min=4.5,
        long_rpm_mid=8.0,
        long_rpm_max=14.0,
        shorts_rpm_min=0.03,
        shorts_rpm_mid=0.08,
        shorts_rpm_max=0.14,
        sponsor_cpm_min=16.0,
        sponsor_cpm_mid=25.0,
        sponsor_cpm_max=38.0,
    ),
    "education": NichePreset(
        key="education",
        label="Education & Tutorials",
        description="How-to guides, science, history, explainers, courses",
        long_rpm_min=2.0,
        long_rpm_mid=4.0,
        long_rpm_max=7.5,
        shorts_rpm_min=0.02,
        shorts_rpm_mid=0.05,
        shorts_rpm_max=0.10,
        sponsor_cpm_min=12.0,
        sponsor_cpm_mid=18.0,
        sponsor_cpm_max=28.0,
    ),
    "health_fitness": NichePreset(
        key="health_fitness",
        label="Health, Fitness & Wellness",
        description="Workouts, nutrition, biohacking, mental health",
        long_rpm_min=2.0,
        long_rpm_mid=3.8,
        long_rpm_max=7.0,
        shorts_rpm_min=0.02,
        shorts_rpm_mid=0.05,
        shorts_rpm_max=0.09,
        sponsor_cpm_min=12.0,
        sponsor_cpm_mid=19.0,
        sponsor_cpm_max=30.0,
    ),
    "lifestyle": NichePreset(
        key="lifestyle",
        label="Lifestyle, Travel & Food",
        description="Vlogs, cooking, travel, fashion, home & DIY",
        long_rpm_min=1.5,
        long_rpm_mid=3.0,
        long_rpm_max=5.5,
        shorts_rpm_min=0.02,
        shorts_rpm_mid=0.04,
        shorts_rpm_max=0.08,
        sponsor_cpm_min=10.0,
        sponsor_cpm_mid=16.0,
        sponsor_cpm_max=25.0,
    ),
    "news_commentary": NichePreset(
        key="news_commentary",
        label="News, Podcasts & Commentary",
        description="Video essays, commentary, podcasts, current events",
        long_rpm_min=1.8,
        long_rpm_mid=3.4,
        long_rpm_max=6.0,
        shorts_rpm_min=0.02,
        shorts_rpm_mid=0.04,
        shorts_rpm_max=0.08,
        sponsor_cpm_min=10.0,
        sponsor_cpm_mid=17.0,
        sponsor_cpm_max=26.0,
    ),
    "entertainment": NichePreset(
        key="entertainment",
        label="Entertainment & Comedy",
        description="Challenges, skits, reactions, pop culture, viral videos",
        long_rpm_min=1.0,
        long_rpm_mid=2.2,
        long_rpm_max=4.0,
        shorts_rpm_min=0.015,
        shorts_rpm_mid=0.035,
        shorts_rpm_max=0.07,
        sponsor_cpm_min=8.0,
        sponsor_cpm_mid=14.0,
        sponsor_cpm_max=22.0,
    ),
    "gaming": NichePreset(
        key="gaming",
        label="Gaming & Esports",
        description="Let's plays, game reviews, walkthroughs, esports",
        long_rpm_min=0.8,
        long_rpm_mid=1.8,
        long_rpm_max=3.5,
        shorts_rpm_min=0.015,
        shorts_rpm_mid=0.03,
        shorts_rpm_max=0.06,
        sponsor_cpm_min=8.0,
        sponsor_cpm_mid=13.0,
        sponsor_cpm_max=20.0,
    ),
    "general": NichePreset(
        key="general",
        label="General / Mixed Content",
        description="Balanced global YouTube average (aligned with SocialBlade)",
        long_rpm_min=1.2,
        long_rpm_mid=2.6,
        long_rpm_max=4.8,
        shorts_rpm_min=0.02,
        shorts_rpm_mid=0.04,
        shorts_rpm_max=0.08,
        sponsor_cpm_min=10.0,
        sponsor_cpm_mid=16.0,
        sponsor_cpm_max=25.0,
    ),
}


def get_niche_presets() -> list[NichePreset]:
    return list(NICHE_PRESETS.values())


def _parse_video_age_days(video: VideoAnalytics) -> float | None:
    dt: datetime | None = None
    if video.published_at:
        try:
            dt = datetime.fromisoformat(video.published_at.replace("Z", "+00:00"))
        except Exception:
            dt = None
    if dt is None and video.upload_date and len(video.upload_date) == 8 and video.upload_date.isdigit():
        try:
            dt = datetime.strptime(video.upload_date, "%Y%m%d").replace(tzinfo=timezone.utc)
        except Exception:
            dt = None
    if dt is None:
        return None
    return max((datetime.now(timezone.utc) - dt).total_seconds() / 86400.0, 1.0)


def _effective_30d_views(video: VideoAnalytics) -> float:
    """
    Estimate a video's realistic 30-day view yield rather than counting
    multi-year lifetime views as monthly recurring views.
    """
    views = float(max(video.view_count, 0))
    if views <= 0:
        return 0.0
    age_days = _parse_video_age_days(video)
    if age_days is None:
        return views * 0.75
    if age_days <= 45.0:
        return views
    # Decay factor for older videos (especially when scanning 'popular' or slow channels)
    return views * math.sqrt(45.0 / age_days)


def _cadence_per_month(videos: list[VideoAnalytics], fallback_uploads_per_week: float, cap: float) -> float:
    dates: list[datetime] = []
    for v in videos:
        dt: datetime | None = None
        if v.published_at:
            try:
                dt = datetime.fromisoformat(v.published_at.replace("Z", "+00:00"))
            except Exception:
                pass
        if dt is None and v.upload_date and len(v.upload_date) == 8 and v.upload_date.isdigit():
            try:
                dt = datetime.strptime(v.upload_date, "%Y%m%d").replace(tzinfo=timezone.utc)
            except Exception:
                pass
        if dt is not None:
            dates.append(dt)

    if len(dates) >= 2:
        dates.sort(reverse=True)
        span_days = (dates[0] - dates[-1]).total_seconds() / 86400.0
        # Use a minimum 7-day window so same-day batch uploads don't explode cadence
        effective_span = max(span_days, 7.0)
        per_month = ((len(dates) - 1) / effective_span) * 30.44
        return min(max(per_month, 0.25), cap)

    if fallback_uploads_per_week > 0:
        return min(max(fallback_uploads_per_week * 4.33, 0.25), cap)

    return min(float(len(videos)), 4.0)


def estimate_video_revenue(
    views: int,
    is_short: bool,
    niche: str = "general",
    custom_long_rpm: float | None = None,
    custom_shorts_rpm: float | None = None,
    duration_seconds: int = 0,
    custom_long_rpm_min: float | None = None,
    custom_long_rpm_max: float | None = None,
    custom_shorts_rpm_min: float | None = None,
    custom_shorts_rpm_max: float | None = None,
) -> RevenueEstimate:
    preset = NICHE_PRESETS.get(niche, NICHE_PRESETS["general"])

    if is_short:
        if custom_shorts_rpm_min is not None or custom_shorts_rpm_max is not None:
            r_min = custom_shorts_rpm_min if custom_shorts_rpm_min is not None else round((custom_shorts_rpm_max or 0.0) * 0.5, 3)
            r_max = custom_shorts_rpm_max if custom_shorts_rpm_max is not None else round(r_min * 1.8, 3)
            if r_min > r_max:
                r_min, r_max = r_max, r_min
            rpm_min = round(r_min, 3)
            rpm_max = round(r_max, 3)
            rpm_mid = round((rpm_min + rpm_max) / 2.0, 3)
        elif custom_shorts_rpm is not None:
            rpm_mid = custom_shorts_rpm
            rpm_min = round(custom_shorts_rpm * 0.6, 3)
            rpm_max = round(custom_shorts_rpm * 1.4, 3)
        else:
            rpm_min = preset.shorts_rpm_min
            rpm_mid = preset.shorts_rpm_mid
            rpm_max = preset.shorts_rpm_max
    else:
        # Modest mid-roll bonus (~12%) for videos >= 8 minutes (480s)
        midroll_multiplier = 1.12 if duration_seconds >= 480 else 1.0
        if custom_long_rpm_min is not None or custom_long_rpm_max is not None:
            r_min = custom_long_rpm_min if custom_long_rpm_min is not None else round((custom_long_rpm_max or 0.0) * 0.5, 2)
            r_max = custom_long_rpm_max if custom_long_rpm_max is not None else round(r_min * 1.8, 2)
            if r_min > r_max:
                r_min, r_max = r_max, r_min
            rpm_min = round(r_min, 2)
            rpm_max = round(r_max, 2)
            rpm_mid = round((rpm_min + rpm_max) / 2.0, 2)
        elif custom_long_rpm is not None:
            rpm_mid = custom_long_rpm
            rpm_min = round(custom_long_rpm * 0.65, 2)
            rpm_max = round(custom_long_rpm * 1.35, 2)
        else:
            rpm_min = round(preset.long_rpm_min * midroll_multiplier, 2)
            rpm_mid = round(preset.long_rpm_mid * midroll_multiplier, 2)
            rpm_max = round(preset.long_rpm_max * midroll_multiplier, 2)

    thousands = max(views, 0) / 1000.0
    adsense_min = round(thousands * rpm_min, 2)
    adsense_mid = round(thousands * rpm_mid, 2)
    adsense_max = round(thousands * rpm_max, 2)

    # Sponsorship value applies to long-form videos with >= 5,000 views
    # Sponsors typically price on expected 30-day views (~45% of lifetime views)
    if is_short:
        sponsor_factor = 0.05 if views >= 100_000 else 0.0
    else:
        sponsor_factor = 0.45 if views >= 5_000 else 0.0

    sponsor_thousands = (max(views, 0) * sponsor_factor) / 1000.0
    sponsor_min = round(sponsor_thousands * preset.sponsor_cpm_min, 2)
    sponsor_mid = round(sponsor_thousands * preset.sponsor_cpm_mid, 2)
    sponsor_max = round(sponsor_thousands * preset.sponsor_cpm_max, 2)

    return RevenueEstimate(
        niche=niche,
        is_short=is_short,
        rpm_min=rpm_min,
        rpm_mid=rpm_mid,
        rpm_max=rpm_max,
        adsense_min=adsense_min,
        adsense_mid=adsense_mid,
        adsense_max=adsense_max,
        sponsor_min=sponsor_min,
        sponsor_mid=sponsor_mid,
        sponsor_max=sponsor_max,
        total_potential_min=round(adsense_min + sponsor_min, 2),
        total_potential_mid=round(adsense_mid + sponsor_mid, 2),
        total_potential_max=round(adsense_max + sponsor_max, 2),
    )


def estimate_channel_monetization(
    videos: list[VideoAnalytics],
    uploads_per_week: float,
    niche: str = "general",
) -> ChannelMonetization:
    if not videos:
        return ChannelMonetization(niche=niche)

    long_videos = [v for v in videos if not v.is_short]
    shorts_videos = [v for v in videos if v.is_short]

    # Compute Long-form and Shorts separately using MEDIAN age-adjusted 30d views
    # so one viral outlier or old popular video does not inflate monthly projections.
    long_monthly_views = 0.0
    long_adsense_min = 0.0
    long_adsense_mid = 0.0
    long_adsense_max = 0.0
    long_uploads_per_month = 0.0

    if long_videos:
        long_uploads_per_month = _cadence_per_month(long_videos, uploads_per_week, cap=20.0)
        med_long_views = float(statistics.median([_effective_30d_views(v) for v in long_videos]))
        # Include modest ~15% back-catalog evergreen tail
        long_monthly_views = med_long_views * long_uploads_per_month * 1.15
        med_rpm_min = float(statistics.median([v.revenue.rpm_min for v in long_videos]))
        med_rpm_mid = float(statistics.median([v.revenue.rpm_mid for v in long_videos]))
        med_rpm_max = float(statistics.median([v.revenue.rpm_max for v in long_videos]))
        long_adsense_min = (long_monthly_views / 1000.0) * med_rpm_min
        long_adsense_mid = (long_monthly_views / 1000.0) * med_rpm_mid
        long_adsense_max = (long_monthly_views / 1000.0) * med_rpm_max

    shorts_monthly_views = 0.0
    shorts_adsense_min = 0.0
    shorts_adsense_mid = 0.0
    shorts_adsense_max = 0.0

    if shorts_videos:
        shorts_uploads_per_month = _cadence_per_month(shorts_videos, uploads_per_week, cap=45.0)
        med_shorts_views = float(statistics.median([_effective_30d_views(v) for v in shorts_videos]))
        shorts_monthly_views = med_shorts_views * shorts_uploads_per_month
        med_s_rpm_min = float(statistics.median([v.revenue.rpm_min for v in shorts_videos]))
        med_s_rpm_mid = float(statistics.median([v.revenue.rpm_mid for v in shorts_videos]))
        med_s_rpm_max = float(statistics.median([v.revenue.rpm_max for v in shorts_videos]))
        shorts_adsense_min = (shorts_monthly_views / 1000.0) * med_s_rpm_min
        shorts_adsense_mid = (shorts_monthly_views / 1000.0) * med_s_rpm_mid
        shorts_adsense_max = (shorts_monthly_views / 1000.0) * med_s_rpm_max

    estimated_monthly_views = int(round(long_monthly_views + shorts_monthly_views))
    monthly_adsense_min = round(long_adsense_min + shorts_adsense_min, 2)
    monthly_adsense_mid = round(long_adsense_mid + shorts_adsense_mid, 2)
    monthly_adsense_max = round(long_adsense_max + shorts_adsense_max, 2)

    # Realistic sponsorship estimate: only if median long-form views >= 5,000,
    # up to 25% of monthly long-form uploads (capped at 2 sponsored videos/month).
    monthly_sponsor_min = 0.0
    monthly_sponsor_mid = 0.0
    monthly_sponsor_max = 0.0
    if long_videos:
        med_long_raw_views = float(statistics.median([v.view_count for v in long_videos]))
        if med_long_raw_views >= 5_000:
            sponsored_uploads_per_month = min(long_uploads_per_month * 0.25, 2.0)
            med_sp_min = float(statistics.median([v.revenue.sponsor_min for v in long_videos]))
            med_sp_mid = float(statistics.median([v.revenue.sponsor_mid for v in long_videos]))
            med_sp_max = float(statistics.median([v.revenue.sponsor_max for v in long_videos]))
            monthly_sponsor_min = round(med_sp_min * sponsored_uploads_per_month, 2)
            monthly_sponsor_mid = round(med_sp_mid * sponsored_uploads_per_month, 2)
            monthly_sponsor_max = round(med_sp_max * sponsored_uploads_per_month, 2)

    total_adsense_mid = long_adsense_mid + shorts_adsense_mid
    if total_adsense_mid > 0:
        long_share = round((long_adsense_mid / total_adsense_mid) * 100.0, 1)
        shorts_share = round((shorts_adsense_mid / total_adsense_mid) * 100.0, 1)
    else:
        long_share = 100.0 if long_videos else 0.0
        shorts_share = 0.0 if long_videos else 100.0

    preset = NICHE_PRESETS.get(niche, NICHE_PRESETS["general"])
    eff_long_rpm_min = round(float(statistics.median([v.revenue.rpm_min for v in long_videos])), 2) if long_videos else preset.long_rpm_min
    eff_long_rpm_max = round(float(statistics.median([v.revenue.rpm_max for v in long_videos])), 2) if long_videos else preset.long_rpm_max
    eff_shorts_rpm_min = round(float(statistics.median([v.revenue.rpm_min for v in shorts_videos])), 3) if shorts_videos else preset.shorts_rpm_min
    eff_shorts_rpm_max = round(float(statistics.median([v.revenue.rpm_max for v in shorts_videos])), 3) if shorts_videos else preset.shorts_rpm_max

    return ChannelMonetization(
        niche=niche,
        long_rpm_min=eff_long_rpm_min,
        long_rpm_max=eff_long_rpm_max,
        shorts_rpm_min=eff_shorts_rpm_min,
        shorts_rpm_max=eff_shorts_rpm_max,
        estimated_monthly_views=estimated_monthly_views,
        monthly_adsense_min=monthly_adsense_min,
        monthly_adsense_mid=monthly_adsense_mid,
        monthly_adsense_max=monthly_adsense_max,
        annual_adsense_min=round(monthly_adsense_min * 12, 2),
        annual_adsense_mid=round(monthly_adsense_mid * 12, 2),
        annual_adsense_max=round(monthly_adsense_max * 12, 2),
        monthly_sponsor_min=monthly_sponsor_min,
        monthly_sponsor_mid=monthly_sponsor_mid,
        monthly_sponsor_max=monthly_sponsor_max,
        monthly_total_min=round(monthly_adsense_min + monthly_sponsor_min, 2),
        monthly_total_mid=round(monthly_adsense_mid + monthly_sponsor_mid, 2),
        monthly_total_max=round(monthly_adsense_max + monthly_sponsor_max, 2),
        long_form_revenue_share_pct=long_share,
        shorts_revenue_share_pct=shorts_share,
    )
