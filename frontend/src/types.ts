export interface NichePreset {
  key: string;
  label: string;
  description: string;
  long_rpm_min: number;
  long_rpm_mid: number;
  long_rpm_max: number;
  shorts_rpm_min: number;
  shorts_rpm_mid: number;
  shorts_rpm_max: number;
  sponsor_cpm_min: number;
  sponsor_cpm_mid: number;
  sponsor_cpm_max: number;
}

export interface PromptTemplateMeta {
  key: string;
  label: string;
  description: string;
}

export interface TranscriptSegment {
  start: number;
  duration: number;
  timestamp: string;
  text: string;
}

export interface KeywordItem {
  term: string;
  count: number;
}

export interface ChapterItem {
  title: string;
  start_time: number;
  end_time: number | null;
  timestamp: string;
}

export interface HookAnalysis {
  hook_30s: string;
  hook_60s: string;
  hook_30s_word_count: number;
  hook_60s_word_count: number;
  total_word_count: number;
  speaking_pace_wpm: number;
  top_keywords: KeywordItem[];
  top_phrases: KeywordItem[];
}

export interface RevenueEstimate {
  niche: string;
  is_short: boolean;
  rpm_min: number;
  rpm_mid: number;
  rpm_max: number;
  adsense_min: number;
  adsense_mid: number;
  adsense_max: number;
  sponsor_min: number;
  sponsor_mid: number;
  sponsor_max: number;
  total_potential_min: number;
  total_potential_mid: number;
  total_potential_max: number;
}

export interface VideoAnalytics {
  video_id: string;
  url: string;
  title: string;
  channel_id: string | null;
  channel_title: string;
  channel_url: string | null;
  channel_subscribers: number | null;
  description: string;
  published_at: string | null;
  upload_date: string | null;
  duration_seconds: number;
  duration_formatted: string;
  is_short: boolean;
  view_count: number;
  like_count: number | null;
  comment_count: number | null;
  engagement_rate: number;
  views_per_day: number;
  views_to_sub_ratio: number | null;
  outlier_score: number | null;
  is_outlier: boolean;
  thumbnail_url: string;
  thumbnails: Array<{ url?: string; width?: number; height?: number; id?: string }>;
  tags: string[];
  categories: string[];
  chapters: ChapterItem[];
  transcript_available: boolean;
  transcript_language: string | null;
  transcript_error: string | null;
  transcript_segments: TranscriptSegment[];
  timestamped_script: string;
  hook_analysis: HookAnalysis;
  revenue: RevenueEstimate;
  source_url: string;
}

export interface ChannelMonetization {
  niche: string;
  long_rpm_min: number;
  long_rpm_max: number;
  shorts_rpm_min: number;
  shorts_rpm_max: number;
  estimated_monthly_views: number;
  monthly_adsense_min: number;
  monthly_adsense_mid: number;
  monthly_adsense_max: number;
  annual_adsense_min: number;
  annual_adsense_mid: number;
  annual_adsense_max: number;
  monthly_sponsor_min: number;
  monthly_sponsor_mid: number;
  monthly_sponsor_max: number;
  monthly_total_min: number;
  monthly_total_mid: number;
  monthly_total_max: number;
  long_form_revenue_share_pct: number;
  shorts_revenue_share_pct: number;
}

export interface ChannelSummary {
  channel_key: string;
  channel_id: string | null;
  channel_title: string;
  channel_url: string | null;
  subscriber_count: number | null;
  description: string;
  avatar_url: string | null;
  videos_analyzed: number;
  long_form_count: number;
  shorts_count: number;
  total_views: number;
  avg_views: number;
  median_views: number;
  avg_likes: number;
  avg_comments: number;
  avg_engagement_rate: number;
  avg_views_to_sub_ratio: number | null;
  uploads_per_week: number;
  avg_days_between_uploads: number | null;
  outlier_count: number;
  top_tags: KeywordItem[];
  monetization: ChannelMonetization;
}

export interface AnalysisResult {
  job_id: string;
  created_at: string;
  niche: string;
  custom_long_rpm: number | null;
  custom_long_rpm_min?: number | null;
  custom_long_rpm_max?: number | null;
  custom_shorts_rpm: number | null;
  custom_shorts_rpm_min?: number | null;
  custom_shorts_rpm_max?: number | null;
  source_urls: string[];
  videos: VideoAnalytics[];
  channels: ChannelSummary[];
  warnings: string[];
}

export interface JobStatus {
  job_id: string;
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  stage: string;
  detail: string;
  result: AnalysisResult | null;
  error: string | null;
}

export interface AnalyzeRequestPayload {
  urls: string[];
  max_videos_per_channel: number;
  channel_sort: "latest" | "popular";
  content_filter: "all" | "long_form" | "shorts";
  include_transcripts: boolean;
  transcript_languages: string[];
  niche: string;
  custom_long_rpm: number | null;
  custom_long_rpm_min?: number | null;
  custom_long_rpm_max?: number | null;
  custom_shorts_rpm: number | null;
  custom_shorts_rpm_min?: number | null;
  custom_shorts_rpm_max?: number | null;
  youtube_api_key: string | null;
}

export interface ExportRequestPayload {
  result: AnalysisResult;
  template: string;
  include_transcripts: boolean;
  include_hooks: boolean;
  include_metadata: boolean;
  include_revenue: boolean;
  include_thumbnails: boolean;
  selected_video_ids: string[] | null;
  custom_ai_instructions: string;
}
