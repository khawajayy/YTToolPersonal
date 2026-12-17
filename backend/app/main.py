from __future__ import annotations

import threading
import uuid
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response
from pydantic import BaseModel

from app.exporters import (
    PROMPT_TEMPLATES,
    build_csv_export,
    build_json_export,
    build_markdown_export,
    build_zip_bundle,
)
from app.extractor import run_analysis
from app.models import AnalysisResult, AnalyzeRequest, ExportRequest, JobStatus
from app.monetization import (
    estimate_channel_monetization,
    estimate_video_revenue,
    get_niche_presets,
)

app = FastAPI(
    title="YTAnalytics Studio API",
    description="Zero-setup YouTube analytics, monetization estimator, transcript/hook analyzer, and AI export engine.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_JOBS: dict[str, JobStatus] = {}
_JOBS_LOCK = threading.Lock()


def _update_job(job_id: str, **kwargs: Any) -> None:
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
        if not job:
            return
        updated = job.model_copy(update=kwargs)
        _JOBS[job_id] = updated


def _run_job_thread(job_id: str, req: AnalyzeRequest) -> None:
    _update_job(job_id, status="running", progress=2, stage="Starting", detail="Initializing analyzer...")

    def on_progress(pct: int, stage: str, detail: str) -> None:
        _update_job(job_id, status="running", progress=pct, stage=stage, detail=detail)

    try:
        result = run_analysis(job_id=job_id, req=req, progress_cb=on_progress)
        _update_job(
            job_id,
            status="completed",
            progress=100,
            stage="Complete",
            detail=f"Analyzed {len(result.videos)} video(s) across {len(result.channels)} channel(s).",
            result=result,
        )
    except Exception as exc:
        _update_job(
            job_id,
            status="failed",
            stage="Failed",
            detail=str(exc),
            error=str(exc),
        )


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/presets")
def presets() -> dict[str, Any]:
    return {
        "niches": [p.model_dump() for p in get_niche_presets()],
        "prompt_templates": [
            {"key": k, "label": v["label"], "description": v["description"]}
            for k, v in PROMPT_TEMPLATES.items()
        ],
    }


@app.post("/api/analyze", response_model=JobStatus)
def start_analysis(req: AnalyzeRequest) -> JobStatus:
    cleaned = [u.strip() for u in req.urls if u.strip()]
    if not cleaned:
        raise HTTPException(status_code=400, detail="Please provide at least one YouTube link.")

    job_id = uuid.uuid4().hex[:12]
    job = JobStatus(
        job_id=job_id,
        status="queued",
        progress=0,
        stage="Queued",
        detail=f"Queued {len(cleaned)} link(s)...",
    )
    with _JOBS_LOCK:
        _JOBS[job_id] = job

    worker = threading.Thread(target=_run_job_thread, args=(job_id, req), daemon=True)
    worker.start()
    return job


@app.get("/api/jobs/{job_id}", response_model=JobStatus)
def get_job_status(job_id: str) -> JobStatus:
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job


class RecalculateRequest(BaseModel):
    result: AnalysisResult
    niche: str = "general"
    custom_long_rpm: float | None = None
    custom_long_rpm_min: float | None = None
    custom_long_rpm_max: float | None = None
    custom_shorts_rpm: float | None = None
    custom_shorts_rpm_min: float | None = None
    custom_shorts_rpm_max: float | None = None


@app.post("/api/recalculate-revenue", response_model=AnalysisResult)
def recalculate_revenue(req: RecalculateRequest) -> AnalysisResult:
    """Instantly recalculate revenue estimates for a new niche or custom RPM range without re-scraping."""
    res = req.result.model_copy(deep=True)
    res.niche = req.niche
    res.custom_long_rpm = req.custom_long_rpm
    res.custom_long_rpm_min = req.custom_long_rpm_min
    res.custom_long_rpm_max = req.custom_long_rpm_max
    res.custom_shorts_rpm = req.custom_shorts_rpm
    res.custom_shorts_rpm_min = req.custom_shorts_rpm_min
    res.custom_shorts_rpm_max = req.custom_shorts_rpm_max

    for v in res.videos:
        v.revenue = estimate_video_revenue(
            views=v.view_count,
            is_short=v.is_short,
            niche=req.niche,
            custom_long_rpm=req.custom_long_rpm,
            custom_shorts_rpm=req.custom_shorts_rpm,
            duration_seconds=v.duration_seconds,
            custom_long_rpm_min=req.custom_long_rpm_min,
            custom_long_rpm_max=req.custom_long_rpm_max,
            custom_shorts_rpm_min=req.custom_shorts_rpm_min,
            custom_shorts_rpm_max=req.custom_shorts_rpm_max,
        )

    by_channel: dict[str, list[Any]] = {}
    for v in res.videos:
        key = v.channel_id or v.channel_title.lower().strip()
        by_channel.setdefault(key, []).append(v)

    for ch in res.channels:
        vids = by_channel.get(ch.channel_key, [])
        ch.monetization = estimate_channel_monetization(
            videos=vids,
            uploads_per_week=ch.uploads_per_week,
            niche=req.niche,
        )

    return res


@app.post("/api/export/markdown")
def export_markdown(req: ExportRequest) -> PlainTextResponse:
    content = build_markdown_export(req)
    return PlainTextResponse(
        content=content,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="yt_ai_comparison.md"'},
    )


@app.post("/api/export/json")
def export_json(req: ExportRequest) -> Response:
    content = build_json_export(req)
    return Response(
        content=content.encode("utf-8"),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="yt_analytics.json"'},
    )


@app.post("/api/export/csv")
def export_csv(req: ExportRequest) -> Response:
    content = build_csv_export(req)
    return Response(
        content=content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="yt_analytics.csv"'},
    )


@app.post("/api/export/zip")
def export_zip(req: ExportRequest) -> Response:
    data = build_zip_bundle(req)
    return Response(
        content=data,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="yt_ai_bundle.zip"'},
    )
