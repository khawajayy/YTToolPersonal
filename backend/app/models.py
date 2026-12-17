from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


NicheKey = Literal[
    "finance",
    "tech_saas",
    "business",
    "education",
    "health_fitness",
    "lifestyle",
    "news_commentary",
    "entertainment",
    "gaming",
    "general",
    "custom",
]

ContentFilter = Literal["all", "long_form", "shorts"]
ChannelSort = Literal["latest", "popular"]
PromptTemplate = Literal[
    "competitor_deep_dive",
    "hook_script_audit",
    "monetization_strategy",
    "thumbnail_title_ctr",
    "raw_structured",
]


class NichePreset(BaseModel):
    key: str
    label: str
    description: str
    long_rpm_min: float
    long_rpm_mid: float
    long_rpm_max: float
    shorts_rpm_min: float
    shorts_rpm_mid: float
    shorts_rpm_max: float
    sponsor_cpm_min: float
    sponsor_cpm_mid: float
    sponsor_cpm_max: float


class AnalyzeRequest(BaseModel):
    urls: list[str] = Field(..., min_length=1, description="List of video, channel, or playlist URLs")
    max_videos_per_channel: int = Field(default=10, ge=1, le=50)
    channel_sort: ChannelSort = "latest"
    content_filter: ContentFilter = "all"
    include_transcripts: bool = True
    transcript_languages: list[str] = Field(default_factory=lambda: ["en"])
    niche: NicheKey = "general"
    custom_long_rpm: float | None = Field(default=None, ge=0.0, le=200.0)
    custom_long_rpm_min: float | None = Field(default=None, ge=0.0, le=200.0)
    custom_long_rpm_max: float | None = Field(default=None, ge=0.0, le=200.0)
    custom_shorts_rpm: float | None = Field(default=None, ge=0.0, le=20.0)
    custom_shorts_rpm_min: float | None = Field(default=None, ge=0.0, le=20.0)
    custom_shorts_rpm_max: float | None = Field(default=None, ge=0.0, le=20.0)
    youtube_api_key: str | None = None


class TranscriptSegment(BaseModel):
    start: float
    duration: float
    timestamp: str
    text: str


class KeywordItem(BaseModel):
    term: str
    count: int


class ChapterItem(BaseModel):
    title: str
    start_time: float
    end_time: float | None = None
    timestamp: str


class HookAnalysis(BaseModel):
    hook_30s: str = ""
    hook_60s: str = ""
    hook_30s_word_count: int = 0
    hook_60s_word_count: int = 0
    total_word_count: int = 0
    speaking_pace_wpm: float = 0.0
    top_keywords: list[KeywordItem] = Field(default_factory=list)
    top_phrases: list[KeywordItem] = Field(default_factory=list)


class RevenueEstimate(BaseModel):
    niche: str
    is_short: bool
    rpm_min: float
    rpm_mid: float
    rpm_max: float
    adsense_min: float
    adsense_mid: float
    adsense_max: float
    sponsor_min: float
    sponsor_mid: float
    sponsor_max: float
    total_potential_min: float
    total_potential_mid: float
    total_potential_max: float


class VideoAnalytics(BaseModel):
    video_id: str
    url: str
    title: str
    channel_id: str | None = None
    channel_title: str = "Unknown Channel"
    channel_url: str | None = None
    channel_subscribers: int | None = None
    description: str = ""
    published_at: str | None = None
    upload_date: str | None = None
    duration_seconds: int = 0
    duration_formatted: str = "0:00"
    is_short: bool = False
    view_count: int = 0
    like_count: int | None = None
    comment_count: int | None = None
    engagement_rate: float = 0.0
    views_per_day: float = 0.0
    views_to_sub_ratio: float | None = None
    outlier_score: float | None = None
    is_outlier: bool = False
    thumbnail_url: str = ""
    thumbnails: list[dict[str, Any]] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    categories: list[str] = Field(default_factory=list)
    chapters: list[ChapterItem] = Field(default_factory=list)
    transcript_available: bool = False
    transcript_language: str | None = None
    transcript_error: str | None = None
    transcript_segments: list[TranscriptSegment] = Field(default_factory=list)
    timestamped_script: str = ""
    hook_analysis: HookAnalysis = Field(default_factory=HookAnalysis)
    revenue: RevenueEstimate
    source_url: str = ""


class ChannelMonetization(BaseModel):
    niche: str
    long_rpm_min: float = 0.0
    long_rpm_max: float = 0.0
    shorts_rpm_min: float = 0.0
    shorts_rpm_max: float = 0.0
    estimated_monthly_views: int = 0
    monthly_adsense_min: float = 0.0
    monthly_adsense_mid: float = 0.0
    monthly_adsense_max: float = 0.0
    annual_adsense_min: float = 0.0
    annual_adsense_mid: float = 0.0
    annual_adsense_max: float = 0.0
    monthly_sponsor_min: float = 0.0
    monthly_sponsor_mid: float = 0.0
    monthly_sponsor_max: float = 0.0
    monthly_total_min: float = 0.0
    monthly_total_mid: float = 0.0
    monthly_total_max: float = 0.0
    long_form_revenue_share_pct: float = 100.0
    shorts_revenue_share_pct: float = 0.0


class ChannelSummary(BaseModel):
    channel_key: str
    channel_id: str | None = None
    channel_title: str
    channel_url: str | None = None
    subscriber_count: int | None = None
    description: str = ""
    avatar_url: str | None = None
    videos_analyzed: int = 0
    long_form_count: int = 0
    shorts_count: int = 0
    total_views: int = 0
    avg_views: float = 0.0
    median_views: float = 0.0
    avg_likes: float = 0.0
    avg_comments: float = 0.0
    avg_engagement_rate: float = 0.0
    avg_views_to_sub_ratio: float | None = None
    uploads_per_week: float = 0.0
    avg_days_between_uploads: float | None = None
    outlier_count: int = 0
    top_tags: list[KeywordItem] = Field(default_factory=list)
    monetization: ChannelMonetization


class AnalysisResult(BaseModel):
    job_id: str
    created_at: str
    niche: str
    custom_long_rpm: float | None = None
    custom_long_rpm_min: float | None = None
    custom_long_rpm_max: float | None = None
    custom_shorts_rpm: float | None = None
    custom_shorts_rpm_min: float | None = None
    custom_shorts_rpm_max: float | None = None
    source_urls: list[str]
    videos: list[VideoAnalytics]
    channels: list[ChannelSummary]
    warnings: list[str] = Field(default_factory=list)


class JobStatus(BaseModel):
    job_id: str
    status: Literal["queued", "running", "completed", "failed"]
    progress: int = 0
    stage: str = "Queued"
    detail: str = ""
    result: AnalysisResult | None = None
    error: str | None = None


class ExportRequest(BaseModel):
    result: AnalysisResult
    template: PromptTemplate = "competitor_deep_dive"
    include_transcripts: bool = True
    include_hooks: bool = True
    include_metadata: bool = True
    include_revenue: bool = True
    include_thumbnails: bool = True
    selected_video_ids: list[str] | None = None
    custom_ai_instructions: str = ""
