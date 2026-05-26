import asyncio
from datetime import datetime, timezone
from typing import Any

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.core.config import settings
from app.db.repos.pipeline_run_repo import get_latest_pipeline_run
from app.jobs.pipeline import get_pipeline_execution_state
from app.jobs.pipeline_control import (
    get_pipeline_auto_enabled,
    set_pipeline_auto_enabled,
)

router = APIRouter(prefix="/internal/pipeline-control", tags=["pipeline-control"])


class PipelineRunSnapshot(BaseModel):
    id: int
    run_at: datetime
    status: str
    total_articles: int | None
    created_at: datetime


class PipelineControlStatus(BaseModel):
    auto_enabled: bool
    scheduler_enabled: bool
    scheduler_running: bool
    job_exists: bool
    job_next_run_at: datetime | None
    pipeline_running: bool
    pipeline_started_at: datetime | None
    latest_run: PipelineRunSnapshot | None
    control_store_available: bool
    control_store_error: str | None
    updated_at: datetime


def _get_scheduler(request: Request) -> AsyncIOScheduler | None:
    scheduler = getattr(request.app.state, "pipeline_scheduler", None)
    return scheduler if isinstance(scheduler, AsyncIOScheduler) else None


def _get_next_run_at(scheduler: AsyncIOScheduler | None) -> tuple[bool, datetime | None]:
    if scheduler is None:
        return False, None
    job = scheduler.get_job("pipeline")
    if job is None:
        return False, None
    return True, job.next_run_time


async def _build_status(request: Request) -> PipelineControlStatus:
    auto_enabled, store_available, store_error = get_pipeline_auto_enabled()
    scheduler = _get_scheduler(request)
    job_exists, next_run_at = _get_next_run_at(scheduler)
    execution_state: dict[str, Any] = get_pipeline_execution_state()
    latest_run = await asyncio.to_thread(get_latest_pipeline_run)

    return PipelineControlStatus(
        auto_enabled=auto_enabled,
        scheduler_enabled=settings.pipeline_scheduler_enabled,
        scheduler_running=bool(scheduler and scheduler.running),
        job_exists=job_exists,
        job_next_run_at=next_run_at,
        pipeline_running=bool(execution_state["pipeline_running"]),
        pipeline_started_at=execution_state["pipeline_started_at"],
        latest_run=latest_run,
        control_store_available=store_available,
        control_store_error=store_error,
        updated_at=datetime.now(timezone.utc),
    )


@router.get("/status", response_model=PipelineControlStatus)
async def get_status(request: Request) -> PipelineControlStatus:
    return await _build_status(request)


@router.post("/pause", response_model=PipelineControlStatus)
async def pause_pipeline(request: Request) -> PipelineControlStatus:
    _, store_available, store_error = set_pipeline_auto_enabled(False)
    if not store_available:
        raise HTTPException(
            status_code=503,
            detail=f"Pipeline control store is not available: {store_error}",
        )
    return await _build_status(request)


@router.post("/resume", response_model=PipelineControlStatus)
async def resume_pipeline(request: Request) -> PipelineControlStatus:
    _, store_available, store_error = set_pipeline_auto_enabled(True)
    if not store_available:
        raise HTTPException(
            status_code=503,
            detail=f"Pipeline control store is not available: {store_error}",
        )
    return await _build_status(request)
