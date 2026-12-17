import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  DollarSign,
  Eye,
  FileText,
  Flame,
  Image as ImageIcon,
  Layers,
  Search,
  Sparkles,
  Youtube,
} from "lucide-react";
import {
  fetchPresets,
  pollJob,
  recalculateRevenue,
  startAnalysis,
} from "./api";
import { AIExportStudio } from "./components/AIExportStudio";
import { ChannelComparisonView } from "./components/ChannelComparisonView";
import { InputPanel } from "./components/InputPanel";
import { ThumbnailGallery } from "./components/ThumbnailGallery";
import { VideoDetailModal } from "./components/VideoDetailModal";
import type {
  AnalysisResult,
  AnalyzeRequestPayload,
  JobStatus,
  NichePreset,
  PromptTemplateMeta,
  VideoAnalytics,
} from "./types";
import { formatCompactNumber, formatCurrency, formatDate } from "./utils";

type ActiveTab = "channels" | "videos" | "thumbnails" | "export";

export default function App() {
  const [niches, setNiches] = useState<NichePreset[]>([]);
  const [templates, setTemplates] = useState<PromptTemplateMeta[]>([]);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("channels");
  const [selectedVideo, setSelectedVideo] = useState<VideoAnalytics | null>(null);
  const [selectedVideoIds, setSelectedVideoIds] = useState<string[]>([]);
  const [videoSearch, setVideoSearch] = useState("");
  const [videoFilter, setVideoFilter] = useState<"all" | "long" | "shorts" | "outliers">("all");
  const [videoSort, setVideoSort] = useState<"views" | "revenue" | "engagement" | "outlier" | "date">("views");

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    fetchPresets()
      .then((data) => {
        setNiches(data.niches);
        setTemplates(data.prompt_templates);
      })
      .catch(() => {
        // Backend may still be booting
      });
    return () => {
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
  }, []);

  const handleAnalyze = async (payload: AnalyzeRequestPayload) => {
    setError(null);
    setIsRunning(true);
    try {
      const initialJob = await startAnalysis(payload);
      setJob(initialJob);

      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = window.setInterval(async () => {
        try {
          const status = await pollJob(initialJob.job_id);
          setJob(status);
          if (status.status === "completed" && status.result) {
            if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
            setIsRunning(false);
            setResult(status.result);
            setSelectedVideoIds(status.result.videos.map((v) => v.video_id));
            setActiveTab(status.result.channels.length > 0 ? "channels" : "videos");
          } else if (status.status === "failed") {
            if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
            setIsRunning(false);
            setError(status.error || "Analysis failed.");
          }
        } catch (err) {
          if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
          setIsRunning(false);
          setError(err instanceof Error ? err.message : "Lost connection to backend.");
        }
      }, 900);
    } catch (err) {
      setIsRunning(false);
      setError(err instanceof Error ? err.message : "Failed to start analysis.");
    }
  };

  const handleQuickNicheSwitch = async (newNiche: string) => {
    if (!result) return;
    try {
      const updated = await recalculateRevenue({
        result,
        niche: newNiche,
        custom_long_rpm: null,
        custom_shorts_rpm: null,
      });
      setResult(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to recalculate revenue.");
    }
  };

  const filteredVideos = useMemo(() => {
    if (!result) return [];
    const q = videoSearch.trim().toLowerCase();
    let list = result.videos.filter((v) => {
      if (videoFilter === "long" && v.is_short) return false;
      if (videoFilter === "shorts" && !v.is_short) return false;
      if (videoFilter === "outliers" && !v.is_outlier) return false;
      if (q) {
        const hay = `${v.title} ${v.channel_title} ${v.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (videoSort === "views") return b.view_count - a.view_count;
      if (videoSort === "revenue") return b.revenue.total_potential_mid - a.revenue.total_potential_mid;
      if (videoSort === "engagement") return b.engagement_rate - a.engagement_rate;
      if (videoSort === "outlier") return (b.outlier_score || 0) - (a.outlier_score || 0);
      return (b.published_at || b.upload_date || "").localeCompare(
        a.published_at || a.upload_date || ""
      );
    });
    return list;
  }, [result, videoSearch, videoFilter, videoSort]);

  const kpis = useMemo(() => {
    if (!result) return null;
    const totalViews = result.videos.reduce((s, v) => s + v.view_count, 0);
    const avgEng =
      result.videos.length > 0
        ? result.videos.reduce((s, v) => s + v.engagement_rate, 0) / result.videos.length
        : 0;
    const totalMonthlyAdsenseMin = result.channels.reduce(
      (s, c) => s + c.monetization.monthly_adsense_min,
      0
    );
    const totalMonthlyAdsenseMax = result.channels.reduce(
      (s, c) => s + c.monetization.monthly_adsense_max,
      0
    );
    const totalMonthlySponsors = result.channels.reduce(
      (s, c) => s + c.monetization.monthly_sponsor_mid,
      0
    );
    const outliers = result.videos.filter((v) => v.is_outlier).length;
    const transcriptsCount = result.videos.filter((v) => v.transcript_available).length;
    return {
      totalViews,
      avgEng,
      totalMonthlyAdsenseMin,
      totalMonthlyAdsenseMax,
      totalMonthlySponsors,
      outliers,
      transcriptsCount,
    };
  }, [result]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-lg shadow-rose-900/40">
              <Youtube className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                YTAnalytics Studio
              </h1>
              <p className="text-[11px] text-slate-400">
                Channel Intelligence · Monetization · Timestamped Scripts · AI Export
              </p>
            </div>
          </div>

          {result && niches.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Live RPM Model:</span>
              <select
                value={result.niche}
                onChange={(e) => handleQuickNicheSwitch(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
              >
                {niches.map((n) => (
                  <option key={n.key} value={n.key}>
                    {n.label} (${n.long_rpm_min}–${n.long_rpm_max} RPM)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Multi-Link Input Panel */}
        <InputPanel
          niches={niches}
          isRunning={isRunning}
          job={job}
          onAnalyze={handleAnalyze}
        />

        {/* Error Alert */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <div className="font-semibold">Analysis Error</div>
              <p className="mt-0.5 text-rose-300/90">{error}</p>
            </div>
          </div>
        )}

        {/* Warnings */}
        {result && result.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-3.5 text-xs text-amber-200">
            <div className="font-semibold text-amber-300">Notes from Extraction:</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-200/85">
              {result.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Results Dashboard */}
        {result && kpis && (
          <div className="space-y-6">
            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">Channels</div>
                <div className="mt-1 text-xl font-bold text-white">
                  {result.channels.length}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">Videos Analyzed</div>
                <div className="mt-1 text-xl font-bold text-white">
                  {result.videos.length}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">Combined Views</div>
                <div className="mt-1 text-xl font-bold text-white">
                  {formatCompactNumber(kpis.totalViews)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">Avg Engagement</div>
                <div className="mt-1 text-xl font-bold text-emerald-400">
                  {kpis.avgEng.toFixed(2)}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">Scripts Extracted</div>
                <div className="mt-1 text-xl font-bold text-sky-400">
                  {kpis.transcriptsCount}/{result.videos.length}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-3.5">
                <div className="text-[11px] text-emerald-300/80">Est. Monthly AdSense</div>
                <div className="mt-1 text-base font-bold text-emerald-400">
                  {formatCurrency(kpis.totalMonthlyAdsenseMin, true)} –{" "}
                  {formatCurrency(kpis.totalMonthlyAdsenseMax, true)}
                </div>
                {kpis.totalMonthlySponsors > 0 && (
                  <div className="text-[10px] text-amber-300/80">
                    +{formatCurrency(kpis.totalMonthlySponsors, true)} sponsor upside
                  </div>
                )}
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    id: "channels" as const,
                    label: `Channels & Revenue (${result.channels.length})`,
                    icon: BarChart3,
                  },
                  {
                    id: "videos" as const,
                    label: `Videos, Hooks & Scripts (${result.videos.length})`,
                    icon: FileText,
                  },
                  {
                    id: "thumbnails" as const,
                    label: "Thumbnail Board",
                    icon: ImageIcon,
                  },
                  {
                    id: "export" as const,
                    label: "AI Export Studio",
                    icon: Sparkles,
                  },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        active
                          ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                          : "bg-slate-900/70 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {activeTab !== "export" && (
                <button
                  onClick={() => setActiveTab("export")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-rose-950/40 transition hover:from-rose-500 hover:to-pink-500"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Export for AI Comparison
                </button>
              )}
            </div>

            {/* Tab Views */}
            {activeTab === "channels" && (
              <ChannelComparisonView channels={result.channels} />
            )}

            {activeTab === "videos" && (
              <div className="space-y-4">
                {/* Video Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[240px] max-w-md">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      value={videoSearch}
                      onChange={(e) => setVideoSearch(e.target.value)}
                      placeholder="Filter by title, channel, or tag..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={videoFilter}
                      onChange={(e) =>
                        setVideoFilter(
                          e.target.value as "all" | "long" | "shorts" | "outliers"
                        )
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="all">All Formats</option>
                      <option value="long">Long-form Only</option>
                      <option value="shorts">Shorts Only</option>
                      <option value="outliers">Outliers Only ({kpis.outliers})</option>
                    </select>

                    <select
                      value={videoSort}
                      onChange={(e) =>
                        setVideoSort(
                          e.target.value as
                            | "views"
                            | "revenue"
                            | "engagement"
                            | "outlier"
                            | "date"
                        )
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="views">Sort: Most Views</option>
                      <option value="revenue">Sort: Highest Est. Revenue</option>
                      <option value="outlier">Sort: Outlier Score</option>
                      <option value="engagement">Sort: Engagement Rate</option>
                      <option value="date">Sort: Most Recent</option>
                    </select>
                  </div>
                </div>

                {/* Videos Table */}
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Video</th>
                          <th className="px-3 py-3 font-medium">Views</th>
                          <th className="px-3 py-3 font-medium">Eng.</th>
                          <th className="px-3 py-3 font-medium">Outlier</th>
                          <th className="px-3 py-3 font-medium">Est. Revenue</th>
                          <th className="px-3 py-3 font-medium">Script / Hook</th>
                          <th className="px-4 py-3 text-right font-medium">Inspect</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {filteredVideos.map((v) => (
                          <tr
                            key={v.video_id}
                            onClick={() => setSelectedVideo(v)}
                            className="cursor-pointer transition hover:bg-slate-800/45"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-md bg-slate-950">
                                  <img
                                    src={v.thumbnail_url}
                                    alt={v.title}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="absolute right-1 bottom-0.5 rounded bg-black/80 px-1 font-mono text-[10px] text-white">
                                    {v.duration_formatted}
                                  </span>
                                </div>
                                <div className="min-w-0 max-w-md">
                                  <div className="line-clamp-1 font-semibold text-slate-100">
                                    {v.title}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                                    <span>{v.channel_title}</span>
                                    <span>·</span>
                                    <span>{formatDate(v.published_at || v.upload_date)}</span>
                                    {v.is_short && (
                                      <span className="rounded bg-rose-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-rose-300">
                                        Short
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 font-medium text-slate-100">
                              <div className="flex items-center gap-1">
                                <Eye className="h-3 w-3 text-slate-500" />
                                {formatCompactNumber(v.view_count)}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {formatCompactNumber(v.views_per_day)}/d
                              </div>
                            </td>
                            <td className="px-3 py-3 text-emerald-400">
                              {v.engagement_rate.toFixed(2)}%
                            </td>
                            <td className="px-3 py-3">
                              {v.outlier_score !== null ? (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    v.is_outlier
                                      ? "bg-amber-500/20 text-amber-300"
                                      : "bg-slate-800 text-slate-400"
                                  }`}
                                >
                                  {v.is_outlier && <Flame className="h-3 w-3" />}
                                  {v.outlier_score}x
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-0.5 font-semibold text-emerald-400">
                                <DollarSign className="h-3 w-3" />
                                {formatCurrency(v.revenue.adsense_mid, true).replace("$", "")}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                +{formatCurrency(v.revenue.sponsor_mid, true)} sp.
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              {v.transcript_available ? (
                                <div>
                                  <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                                    {v.hook_analysis.total_word_count.toLocaleString()} words ·{" "}
                                    {v.hook_analysis.speaking_pace_wpm} WPM
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-500">
                                  No transcript
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedVideo(v);
                                }}
                                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-rose-500/60 hover:text-white"
                              >
                                View Script
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "thumbnails" && (
              <ThumbnailGallery
                videos={filteredVideos}
                onSelectVideo={(v) => setSelectedVideo(v)}
              />
            )}

            {activeTab === "export" && (
              <AIExportStudio
                result={result}
                templates={templates}
                selectedVideoIds={selectedVideoIds}
                onChangeSelectedIds={setSelectedVideoIds}
              />
            )}
          </div>
        )}

        {/* Empty State */}
        {!result && !isRunning && (
          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Layers,
                title: "Multi-Link & Channel Scans",
                desc: "Paste individual videos, Shorts, playlists, or full channels (@handles) together in one run.",
              },
              {
                icon: DollarSign,
                title: "Monetization Estimator",
                desc: "Niche-calibrated AdSense (min/mid/max), Shorts vs. Long-form split, and sponsorship value.",
              },
              {
                icon: FileText,
                title: "Timestamped Scripts & Hooks",
                desc: "Extracts [MM:SS] transcripts, 30s/60s opening hooks, WPM speaking pace, keywords & chapters.",
              },
              {
                icon: Sparkles,
                title: "1-Click AI Export Studio",
                desc: "Copy structured comparison prompts for ChatGPT/Claude/Gemini or download a ZIP with HD thumbnails.",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5"
                >
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-rose-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Video Detail Modal */}
      <VideoDetailModal
        video={selectedVideo}
        onClose={() => setSelectedVideo(null)}
      />
    </div>
  );
}
