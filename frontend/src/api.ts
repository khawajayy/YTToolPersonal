import type {
  AnalysisResult,
  AnalyzeRequestPayload,
  ExportRequestPayload,
  JobStatus,
  NichePreset,
  PromptTemplateMeta,
} from "./types";

const API_BASE = "/api";

async function handleResponse<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    let msg = `Request failed (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) msg = String(data.detail);
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return resp.json() as Promise<T>;
}

export async function fetchPresets(): Promise<{
  niches: NichePreset[];
  prompt_templates: PromptTemplateMeta[];
}> {
  const resp = await fetch(`${API_BASE}/presets`);
  return handleResponse(resp);
}

export async function startAnalysis(payload: AnalyzeRequestPayload): Promise<JobStatus> {
  const resp = await fetch(`${API_BASE}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(resp);
}

export async function pollJob(jobId: string): Promise<JobStatus> {
  const resp = await fetch(`${API_BASE}/jobs/${jobId}`);
  return handleResponse(resp);
}

export async function recalculateRevenue(params: {
  result: AnalysisResult;
  niche: string;
  custom_long_rpm?: number | null;
  custom_long_rpm_min?: number | null;
  custom_long_rpm_max?: number | null;
  custom_shorts_rpm?: number | null;
  custom_shorts_rpm_min?: number | null;
  custom_shorts_rpm_max?: number | null;
}): Promise<AnalysisResult> {
  const resp = await fetch(`${API_BASE}/recalculate-revenue`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return handleResponse(resp);
}

export async function fetchMarkdownExport(payload: ExportRequestPayload): Promise<string> {
  const resp = await fetch(`${API_BASE}/export/markdown`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(`Export failed (${resp.status})`);
  return resp.text();
}

export async function downloadExportFile(
  format: "markdown" | "json" | "csv" | "zip",
  payload: ExportRequestPayload
): Promise<void> {
  const resp = await fetch(`${API_BASE}/export/${format}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(`Download failed (${resp.status})`);
  const blob = await resp.blob();
  const ext = format === "markdown" ? "md" : format;
  const filename =
    format === "zip"
      ? "yt_ai_bundle.zip"
      : format === "markdown"
        ? "yt_ai_comparison.md"
        : `yt_analytics.${ext}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
