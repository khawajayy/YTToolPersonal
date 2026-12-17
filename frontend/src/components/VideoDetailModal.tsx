import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  DollarSign,
  ExternalLink,
  FileText,
  Flame,
  Hash,
  MessageSquare,
  Search,
  Sparkles,
  ThumbsUp,
  Eye,
  X,
} from "lucide-react";
import type { VideoAnalytics } from "../types";
import { formatCompactNumber, formatCurrency, formatDate } from "../utils";

interface VideoDetailModalProps {
  video: VideoAnalytics | null;
  onClose: () => void;
}

export const VideoDetailModal: React.FC<VideoDetailModalProps> = ({
  video,
  onClose,
}) => {
  const [tab, setTab] = useState<"script" | "hooks" | "metadata">("script");
  const [searchTerm, setSearchTerm] = useState("");
  const [copied, setCopied] = useState(false);

  const filteredSegments = useMemo(() => {
    if (!video) return [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return video.transcript_segments;
    return video.transcript_segments.filter(
      (s) => s.text.toLowerCase().includes(q) || s.timestamp.includes(q)
    );
  }, [video, searchTerm]);

  if (!video) return null;

  const handleCopyScript = async () => {
    if (!video.timestamped_script) return;
    await navigator.clipboard.writeText(video.timestamped_script);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const ytTimestampUrl = (sec: number) =>
    `https://www.youtube.com/watch?v=${video.video_id}&t=${Math.floor(sec)}s`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  video.is_short
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-indigo-500/20 text-indigo-300"
                }`}
              >
                {video.is_short ? "Short" : "Long-Form"}
              </span>
              {video.is_outlier && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                  <Flame className="h-3 w-3" /> {video.outlier_score}x Outlier
                </span>
              )}
              <span className="text-xs text-slate-400">
                {video.channel_title} · {formatDate(video.published_at || video.upload_date)}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-white">{video.title}</h2>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-400 transition hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Top Overview: Thumbnail + Stats + Revenue */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="group relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <img
                  src={video.thumbnail_url}
                  alt={video.title}
                  className="aspect-video w-full object-cover"
                />
                <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-xs text-white">
                  {video.duration_formatted}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <a
                  href={video.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Video
                </a>
                <a
                  href={video.thumbnail_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
                >
                  Open Thumbnail HD
                </a>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-7">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Eye className="h-3 w-3" /> Views
                  </div>
                  <div className="mt-1 text-base font-bold text-white">
                    {formatCompactNumber(video.view_count)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatCompactNumber(video.views_per_day)}/day
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <ThumbsUp className="h-3 w-3" /> Likes
                  </div>
                  <div className="mt-1 text-base font-bold text-white">
                    {formatCompactNumber(video.like_count)}
                  </div>
                  <div className="text-[11px] text-emerald-400">
                    {video.engagement_rate.toFixed(2)}% eng
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <MessageSquare className="h-3 w-3" /> Comments
                  </div>
                  <div className="mt-1 text-base font-bold text-white">
                    {formatCompactNumber(video.comment_count)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {video.views_to_sub_ratio !== null
                      ? `${video.views_to_sub_ratio.toFixed(2)}x subs`
                      : "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" /> Pacing
                  </div>
                  <div className="mt-1 text-base font-bold text-sky-400">
                    {video.hook_analysis.speaking_pace_wpm > 0
                      ? `${video.hook_analysis.speaking_pace_wpm} WPM`
                      : "—"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {video.hook_analysis.total_word_count > 0
                      ? `${video.hook_analysis.total_word_count.toLocaleString()} words`
                      : "No script"}
                  </div>
                </div>
              </div>

              {/* Revenue box */}
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/25 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-400">
                    <DollarSign className="h-4 w-4" /> Estimated Video Revenue
                  </span>
                  <span className="text-slate-400">
                    RPM: ${video.revenue.rpm_min} – ${video.revenue.rpm_max} (mid $
                    {video.revenue.rpm_mid})
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">AdSense (Mid)</div>
                    <div className="mt-0.5 text-base font-bold text-white">
                      {formatCurrency(video.revenue.adsense_mid)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatCurrency(video.revenue.adsense_min)} –{" "}
                      {formatCurrency(video.revenue.adsense_max)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Est. Sponsor Value</div>
                    <div className="mt-0.5 text-base font-bold text-amber-300">
                      {formatCurrency(video.revenue.sponsor_mid)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatCurrency(video.revenue.sponsor_min)} –{" "}
                      {formatCurrency(video.revenue.sponsor_max)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Total Potential</div>
                    <div className="mt-0.5 text-base font-bold text-emerald-400">
                      {formatCurrency(video.revenue.total_potential_mid)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatCurrency(video.revenue.total_potential_min)} –{" "}
                      {formatCurrency(video.revenue.total_potential_max)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Detail Tabs */}
          <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
            <button
              onClick={() => setTab("script")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                tab === "script"
                  ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Timestamped Script ({video.transcript_segments.length})
            </button>
            <button
              onClick={() => setTab("hooks")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                tab === "hooks"
                  ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Hook, Keywords & Chapters
            </button>
            <button
              onClick={() => setTab("metadata")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                tab === "metadata"
                  ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              Full Metadata & Tags
            </button>
          </div>

          {/* Tab Content */}
          <div className="mt-4">
            {tab === "script" && (
              <div>
                {video.transcript_available ? (
                  <>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1 min-w-[220px]">
                        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-500" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Search timestamped script..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                        />
                      </div>
                      <button
                        onClick={handleCopyScript}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copy Full Script
                          </>
                        )}
                      </button>
                    </div>

                    <div className="max-h-96 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-4 font-mono text-xs">
                      {filteredSegments.map((seg, i) => (
                        <div
                          key={`${seg.start}-${i}`}
                          className="flex gap-3 rounded px-2 py-1 hover:bg-slate-900"
                        >
                          <a
                            href={ytTimestampUrl(seg.start)}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 font-semibold text-rose-400 hover:underline"
                          >
                            [{seg.timestamp}]
                          </a>
                          <span className="font-sans text-slate-200">{seg.text}</span>
                        </div>
                      ))}
                      {filteredSegments.length === 0 && (
                        <p className="text-center text-slate-500">
                          No transcript lines match "{searchTerm}".
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-6 text-center text-xs text-slate-400">
                    {video.transcript_error || "No transcript extracted for this video."}
                  </div>
                )}
              </div>
            )}

            {tab === "hooks" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-300">
                        Opening 30-Second Hook
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {video.hook_analysis.hook_30s_word_count} words
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {video.hook_analysis.hook_30s || "Transcript unavailable."}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-300">
                        Opening 60-Second Setup
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {video.hook_analysis.hook_60s_word_count} words
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {video.hook_analysis.hook_60s || "Transcript unavailable."}
                    </p>
                  </div>
                </div>

                {/* Keywords & Phrases */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-2 text-xs font-semibold text-slate-200">
                      Top Script Keywords
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {video.hook_analysis.top_keywords.length > 0 ? (
                        video.hook_analysis.top_keywords.map((k) => (
                          <span
                            key={k.term}
                            className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                          >
                            {k.term}{" "}
                            <span className="text-slate-500">×{k.count}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-500">No keyword data.</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-2 text-xs font-semibold text-slate-200">
                      Recurring 2-Word Phrases
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {video.hook_analysis.top_phrases.length > 0 ? (
                        video.hook_analysis.top_phrases.map((p) => (
                          <span
                            key={p.term}
                            className="rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-rose-200"
                          >
                            "{p.term}"{" "}
                            <span className="text-slate-500">×{p.count}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-500">
                          No repeated phrases detected.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Chapters */}
                {video.chapters.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                    <div className="mb-2 text-xs font-semibold text-slate-200">
                      Chapters ({video.chapters.length})
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {video.chapters.map((ch, idx) => (
                        <a
                          key={idx}
                          href={ytTimestampUrl(ch.start_time)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2 rounded-lg border border-slate-800/70 bg-slate-900/70 px-3 py-1.5 text-xs transition hover:border-rose-500/40"
                        >
                          <span className="font-mono font-semibold text-rose-400">
                            {ch.timestamp}
                          </span>
                          <span className="truncate text-slate-200">{ch.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "metadata" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <div className="mb-2 text-xs font-semibold text-slate-200">
                    Description
                  </div>
                  <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-300">
                    {video.description || "No description."}
                  </pre>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
                  <div className="mb-2 text-xs font-semibold text-slate-200">
                    Video Tags ({video.tags.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {video.tags.length > 0 ? (
                      video.tags.map((tag, i) => (
                        <span
                          key={`${tag}-${i}`}
                          className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-xs text-slate-300"
                        >
                          {tag}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">No tags listed.</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
