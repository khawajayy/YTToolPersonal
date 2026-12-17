import React, { useEffect, useState } from "react";
import {
  Archive,
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import { downloadExportFile, fetchMarkdownExport } from "../api";
import type {
  AnalysisResult,
  ExportRequestPayload,
  PromptTemplateMeta,
} from "../types";
import { estimateTokens, formatCompactNumber } from "../utils";

interface AIExportStudioProps {
  result: AnalysisResult;
  templates: PromptTemplateMeta[];
  selectedVideoIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
}

export const AIExportStudio: React.FC<AIExportStudioProps> = ({
  result,
  templates,
  selectedVideoIds,
  onChangeSelectedIds,
}) => {
  const [template, setTemplate] = useState("competitor_deep_dive");
  const [includeTranscripts, setIncludeTranscripts] = useState(true);
  const [includeHooks, setIncludeHooks] = useState(true);
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [includeRevenue, setIncludeRevenue] = useState(true);
  const [includeThumbnails, setIncludeThumbnails] = useState(true);
  const [customInstructions, setCustomInstructions] = useState("");
  const [previewMd, setPreviewMd] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  const buildPayload = (): ExportRequestPayload => ({
    result,
    template,
    include_transcripts: includeTranscripts,
    include_hooks: includeHooks,
    include_metadata: includeMetadata,
    include_revenue: includeRevenue,
    include_thumbnails: includeThumbnails,
    selected_video_ids:
      selectedVideoIds.length > 0 && selectedVideoIds.length < result.videos.length
        ? selectedVideoIds
        : null,
    custom_ai_instructions: customInstructions,
  });

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const md = await fetchMarkdownExport(buildPayload());
        if (active) setPreviewMd(md);
      } catch (err) {
        if (active) setPreviewMd(`Error generating preview: ${String(err)}`);
      } finally {
        if (active) setLoadingPreview(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    result,
    template,
    includeTranscripts,
    includeHooks,
    includeMetadata,
    includeRevenue,
    includeThumbnails,
    selectedVideoIds,
    customInstructions,
  ]);

  const handleCopy = async () => {
    if (!previewMd) return;
    await navigator.clipboard.writeText(previewMd);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async (format: "markdown" | "json" | "csv" | "zip") => {
    setDownloading(format);
    try {
      await downloadExportFile(format, buildPayload());
    } finally {
      setDownloading(null);
    }
  };

  const selectAll = () => onChangeSelectedIds(result.videos.map((v) => v.video_id));
  const selectOutliers = () => {
    const outliers = result.videos.filter((v) => v.is_outlier).map((v) => v.video_id);
    if (outliers.length > 0) onChangeSelectedIds(outliers);
  };

  const toggleVideo = (vid: string) => {
    if (selectedVideoIds.includes(vid)) {
      if (selectedVideoIds.length > 1) {
        onChangeSelectedIds(selectedVideoIds.filter((id) => id !== vid));
      }
    } else {
      onChangeSelectedIds([...selectedVideoIds, vid]);
    }
  };

  const tokens = estimateTokens(previewMd);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Configuration Column */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-rose-400" />
            <h3 className="text-sm font-semibold text-white">
              1. Choose AI Comparison Prompt
            </h3>
          </div>
          <div className="space-y-2">
            {templates.map((t) => (
              <label
                key={t.key}
                className={`block cursor-pointer rounded-xl border p-3 transition ${
                  template === t.key
                    ? "border-rose-500/60 bg-rose-500/10"
                    : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="template"
                    value={t.key}
                    checked={template === t.key}
                    onChange={() => setTemplate(t.key)}
                    className="accent-rose-500"
                  />
                  <span className="text-xs font-semibold text-slate-100">
                    {t.label}
                  </span>
                </div>
                <p className="mt-1 pl-5 text-[11px] text-slate-400">
                  {t.description}
                </p>
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">
            2. Data Sections to Include
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              { label: "Timestamped Scripts", val: includeTranscripts, set: setIncludeTranscripts },
              { label: "30s/60s Hooks & Keywords", val: includeHooks, set: setIncludeHooks },
              { label: "Revenue & RPM Estimates", val: includeRevenue, set: setIncludeRevenue },
              { label: "Metadata, Tags & Chapters", val: includeMetadata, set: setIncludeMetadata },
              { label: "Thumbnails (URLs + ZIP JPGs)", val: includeThumbnails, set: setIncludeThumbnails },
            ].map((opt) => (
              <label
                key={opt.label}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-200"
              >
                <input
                  type="checkbox"
                  checked={opt.val}
                  onChange={(e) => opt.set(e.target.checked)}
                  className="h-3.5 w-3.5 accent-rose-500"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="mt-4">
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Custom Instructions for External AI (Optional)
            </label>
            <textarea
              rows={2}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g., Focus on how I can replicate their storytelling for a B2B SaaS audience..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-rose-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Video Selection */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              3. Videos Included ({selectedVideoIds.length}/{result.videos.length})
            </h3>
            <div className="flex gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={selectAll}
                className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300 hover:text-white"
              >
                All
              </button>
              <button
                type="button"
                onClick={selectOutliers}
                className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300 hover:bg-amber-500/20"
              >
                Outliers Only
              </button>
            </div>
          </div>

          <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
            {result.videos.map((v) => {
              const checked = selectedVideoIds.includes(v.video_id);
              return (
                <label
                  key={v.video_id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    checked
                      ? "border-slate-700 bg-slate-800/70 text-slate-100"
                      : "border-slate-800/70 bg-slate-950/50 text-slate-500"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleVideo(v.video_id)}
                    className="h-3.5 w-3.5 shrink-0 accent-rose-500"
                  />
                  <span className="truncate flex-1">{v.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {formatCompactNumber(v.view_count)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Preview & Download Column */}
      <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/75 p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              AI-Ready Export Bundle
            </h3>
            <p className="text-xs text-slate-400">
              Copy directly into ChatGPT, Claude, or Gemini — or download the complete ZIP with HD thumbnails & transcripts.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              ~{tokens.toLocaleString()} tokens
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={handleCopy}
            disabled={!previewMd}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-rose-950/40 transition hover:from-rose-500 hover:to-pink-500 disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" /> Copied AI Prompt!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" /> Copy AI Prompt
              </>
            )}
          </button>

          <button
            onClick={() => handleDownload("zip")}
            disabled={downloading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {downloading === "zip" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            Download ZIP Bundle (Thumbnails + Scripts)
          </button>

          <button
            onClick={() => handleDownload("markdown")}
            disabled={downloading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
          >
            <FileText className="h-3.5 w-3.5" /> .MD
          </button>

          <button
            onClick={() => handleDownload("json")}
            disabled={downloading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
          >
            <FileCode2 className="h-3.5 w-3.5" /> .JSON
          </button>

          <button
            onClick={() => handleDownload("csv")}
            disabled={downloading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> .CSV
          </button>
        </div>

        {/* Live Markdown Preview */}
        <div className="relative mt-4 flex-1">
          {loadingPreview && (
            <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-md bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300">
              <Loader2 className="h-3 w-3 animate-spin" /> Updating preview...
            </div>
          )}
          <pre className="h-[520px] overflow-auto rounded-xl border border-slate-800 bg-slate-950/90 p-4 font-mono text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
            {previewMd || "Generating AI-ready export..."}
          </pre>
        </div>
      </div>
    </div>
  );
};
