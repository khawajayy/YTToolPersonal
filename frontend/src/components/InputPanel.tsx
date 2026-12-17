import React, { useState } from "react";
import {
  Key,
  Link2,
  Loader2,
  Play,
  Settings2,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import type { AnalyzeRequestPayload, JobStatus, NichePreset } from "../types";

interface InputPanelProps {
  niches: NichePreset[];
  isRunning: boolean;
  job: JobStatus | null;
  onAnalyze: (payload: AnalyzeRequestPayload) => void;
}

export const InputPanel: React.FC<InputPanelProps> = ({
  niches,
  isRunning,
  job,
  onAnalyze,
}) => {
  const [rawUrls, setRawUrls] = useState("");
  const [maxVideos, setMaxVideos] = useState(10);
  const [channelSort, setChannelSort] = useState<"latest" | "popular">("latest");
  const [contentFilter, setContentFilter] = useState<"all" | "long_form" | "shorts">("all");
  const [includeTranscripts, setIncludeTranscripts] = useState(true);
  const [transcriptLang, setTranscriptLang] = useState("en");
  const [niche, setNiche] = useState("general");
  const [customLongRpmMin, setCustomLongRpmMin] = useState("");
  const [customLongRpmMax, setCustomLongRpmMax] = useState("");
  const [customShortsRpmMin, setCustomShortsRpmMin] = useState("");
  const [customShortsRpmMax, setCustomShortsRpmMax] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [apiKey, setApiKey] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const urls = rawUrls
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length === 0) return;

    const langs = transcriptLang
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean);

    onAnalyze({
      urls,
      max_videos_per_channel: maxVideos,
      channel_sort: channelSort,
      content_filter: contentFilter,
      include_transcripts: includeTranscripts,
      transcript_languages: langs.length > 0 ? langs : ["en"],
      niche,
      custom_long_rpm: null,
      custom_long_rpm_min: customLongRpmMin ? Number(customLongRpmMin) : null,
      custom_long_rpm_max: customLongRpmMax ? Number(customLongRpmMax) : null,
      custom_shorts_rpm: null,
      custom_shorts_rpm_min: customShortsRpmMin ? Number(customShortsRpmMin) : null,
      custom_shorts_rpm_max: customShortsRpmMax ? Number(customShortsRpmMax) : null,
      youtube_api_key: apiKey.trim() || null,
    });
  };

  const loadSample = (type: "video" | "channel" | "multi") => {
    if (type === "video") {
      setRawUrls("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    } else if (type === "channel") {
      setRawUrls("https://www.youtube.com/@Veritasium");
      setMaxVideos(8);
    } else {
      setRawUrls(
        "https://www.youtube.com/@Veritasium\nhttps://www.youtube.com/@mkbhd"
      );
      setMaxVideos(6);
    }
  };

  const selectedPreset = niches.find((n) => n.key === niche);

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-black/25 backdrop-blur"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
            <Link2 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              YouTube Links (Videos, Channels, Playlists, or Mixed)
            </h2>
            <p className="text-xs text-slate-400">
              Paste one or multiple URLs (one per line). Supports{" "}
              <code className="text-slate-300">@handles</code>, video links, Shorts, channels, and playlists.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-500">Quick fill:</span>
          <button
            type="button"
            onClick={() => loadSample("video")}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            Single Video
          </button>
          <button
            type="button"
            onClick={() => loadSample("channel")}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            Channel
          </button>
          <button
            type="button"
            onClick={() => loadSample("multi")}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            Compare 2 Channels
          </button>
        </div>
      </div>

      <textarea
        value={rawUrls}
        onChange={(e) => setRawUrls(e.target.value)}
        rows={3}
        placeholder={
          "https://www.youtube.com/watch?v=...\nhttps://www.youtube.com/@ChannelHandle\nhttps://www.youtube.com/playlist?list=..."
        }
        className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-rose-500/70 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
      />

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {/* Niche / RPM Model */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Niche / RPM Preset
          </label>
          <select
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
          >
            {niches.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label} (${p.long_rpm_min}–${p.long_rpm_max} RPM)
              </option>
            ))}
          </select>
          {selectedPreset && (
            <p className="mt-1 truncate text-[11px] text-slate-500">
              Long: ${selectedPreset.long_rpm_min}–${selectedPreset.long_rpm_max} | Shorts: $
              {selectedPreset.shorts_rpm_min}–${selectedPreset.shorts_rpm_max}
            </p>
          )}
        </div>

        {/* Videos per channel */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Videos / Channel
          </label>
          <select
            value={maxVideos}
            onChange={(e) => setMaxVideos(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
          >
            {[5, 8, 10, 15, 20, 30, 50].map((n) => (
              <option key={n} value={n}>
                Up to {n} videos
              </option>
            ))}
          </select>
        </div>

        {/* Sort */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Channel Order
          </label>
          <select
            value={channelSort}
            onChange={(e) => setChannelSort(e.target.value as "latest" | "popular")}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
          >
            <option value="latest">Latest Uploads</option>
            <option value="popular">Top Performing (Popular)</option>
          </select>
        </div>

        {/* Content filter */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Format Filter
          </label>
          <select
            value={contentFilter}
            onChange={(e) =>
              setContentFilter(e.target.value as "all" | "long_form" | "shorts")
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
          >
            <option value="all">All (Long-form + Shorts)</option>
            <option value="long_form">Long-form Only</option>
            <option value="shorts">Shorts Only</option>
          </select>
        </div>

        {/* Transcripts toggle */}
        <div className="flex flex-col justify-between">
          <label className="mb-1 block text-xs font-medium text-slate-400">
            Timestamped Scripts
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={includeTranscripts}
              onChange={(e) => setIncludeTranscripts(e.target.checked)}
              className="h-3.5 w-3.5 accent-rose-500"
            />
            <span>Extract transcripts & hooks</span>
          </label>
        </div>
      </div>

      {/* Advanced options toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>
            {showAdvanced ? "Hide" : "Show"} Advanced (Custom RPM, Languages, Optional YouTube API Key)
          </span>
        </button>

        <button
          type="submit"
          disabled={isRunning || !rawUrls.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-900/30 transition hover:from-rose-500 hover:to-pink-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analyzing...</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              <span>Run Analytics</span>
            </>
          )}
        </button>
      </div>

      {showAdvanced && (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-400">
              <Settings2 className="h-3 w-3" /> Custom Long-form RPM Range ($)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.5"
                min="0"
                placeholder="Min"
                value={customLongRpmMin}
                onChange={(e) => setCustomLongRpmMin(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
              />
              <span className="text-xs text-slate-500">–</span>
              <input
                type="number"
                step="0.5"
                min="0"
                placeholder="Max"
                value={customLongRpmMax}
                onChange={(e) => setCustomLongRpmMax(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Custom Shorts RPM Range ($)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Min"
                value={customShortsRpmMin}
                onChange={(e) => setCustomShortsRpmMin(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
              />
              <span className="text-xs text-slate-500">–</span>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Max"
                value={customShortsRpmMax}
                onChange={(e) => setCustomShortsRpmMax(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Transcript Languages (comma-sep)
            </label>
            <input
              type="text"
              value={transcriptLang}
              onChange={(e) => setTranscriptLang(e.target.value)}
              placeholder="en, es, fr"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-400">
              <Key className="h-3 w-3" /> Optional YouTube Data API v3 Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave blank for zero-setup mode"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Live Progress Bar */}
      {isRunning && job && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/90 p-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-medium text-rose-300">
              <Sparkles className="h-3.5 w-3.5 animate-pulse" />
              {job.stage}
            </span>
            <span className="font-mono text-slate-400">{job.progress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-300"
              style={{ width: `${Math.max(4, job.progress)}%` }}
            />
          </div>
          {job.detail && (
            <p className="mt-1.5 truncate text-[11px] text-slate-400">{job.detail}</p>
          )}
        </div>
      )}
    </form>
  );
};
