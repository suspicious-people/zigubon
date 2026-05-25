from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.clustering.visualizer import _REPORTS_BASE

router = APIRouter(prefix="/internal/clustering-reports", tags=["clustering-reports"])

REPORTS_BASE = Path(_REPORTS_BASE).resolve()


class ClusteringReportFile(BaseModel):
    name: str
    size_bytes: int
    updated_at: str
    kind: str


class ClusteringReportRun(BaseModel):
    name: str
    updated_at: str
    files: list[ClusteringReportFile]


class ClusteringReportRunsResponse(BaseModel):
    runs: list[ClusteringReportRun]


def _iso_timestamp(timestamp: float) -> str:
    return datetime.fromtimestamp(timestamp, timezone.utc).isoformat()


def _report_kind(file_name: str) -> str:
    return "dendrogram" if file_name.endswith("_dendrogram.html") else "analysis"


class MonitorReportFile(BaseModel):
    name: str
    country: str
    size_bytes: int
    updated_at: str


class MonitorReportsResponse(BaseModel):
    files: list[MonitorReportFile]


@router.get("/monitor", response_model=MonitorReportsResponse)
def list_monitor_reports() -> MonitorReportsResponse:
    if not REPORTS_BASE.exists():
        return MonitorReportsResponse(files=[])

    files = []
    for f in sorted(REPORTS_BASE.glob("*_monitor.html"), key=lambda p: p.stat().st_mtime, reverse=True):
        stat = f.stat()
        files.append(MonitorReportFile(
            name=f.name,
            country=f.name.replace("_monitor.html", ""),
            size_bytes=stat.st_size,
            updated_at=_iso_timestamp(stat.st_mtime),
        ))
    return MonitorReportsResponse(files=files)


@router.get("/monitor/{file_name}")
def get_monitor_report(file_name: str) -> FileResponse:
    if not file_name.endswith("_monitor.html") or "/" in file_name or "\\" in file_name:
        raise HTTPException(status_code=400, detail="Invalid monitor report file.")

    report_file = (REPORTS_BASE / file_name).resolve()
    if report_file.parent != REPORTS_BASE or not report_file.is_file():
        raise HTTPException(status_code=404, detail="Monitor report not found.")

    return FileResponse(report_file, media_type="text/html; charset=utf-8", filename=report_file.name)


def _resolve_run_dir(run_name: str) -> Path:
    if not run_name or "/" in run_name or "\\" in run_name:
        raise HTTPException(status_code=400, detail="Invalid report run.")

    run_dir = (REPORTS_BASE / run_name).resolve()
    if run_dir.parent != REPORTS_BASE or not run_dir.is_dir():
        raise HTTPException(status_code=404, detail="Report run not found.")
    return run_dir


def _list_html_files(run_dir: Path) -> list[ClusteringReportFile]:
    files: list[ClusteringReportFile] = []
    for report_file in sorted(run_dir.glob("*.html"), key=lambda path: path.name):
        stat = report_file.stat()
        files.append(
            ClusteringReportFile(
                name=report_file.name,
                size_bytes=stat.st_size,
                updated_at=_iso_timestamp(stat.st_mtime),
                kind=_report_kind(report_file.name),
            )
        )
    return files


def _build_run(run_dir: Path) -> ClusteringReportRun:
    stat = run_dir.stat()
    return ClusteringReportRun(
        name=run_dir.name,
        updated_at=_iso_timestamp(stat.st_mtime),
        files=_list_html_files(run_dir),
    )


@router.get("", response_model=ClusteringReportRunsResponse)
def list_clustering_report_runs() -> ClusteringReportRunsResponse:
    if not REPORTS_BASE.exists():
        return ClusteringReportRunsResponse(runs=[])

    runs = [
        _build_run(run_dir)
        for run_dir in sorted(
            (path for path in REPORTS_BASE.iterdir() if path.is_dir()),
            key=lambda path: path.stat().st_mtime,
            reverse=True,
        )
    ]
    return ClusteringReportRunsResponse(runs=runs)


@router.get("/{run_name}", response_model=ClusteringReportRun)
def get_clustering_report_run(run_name: str) -> ClusteringReportRun:
    return _build_run(_resolve_run_dir(run_name))


@router.get("/{run_name}/{file_name}")
def get_clustering_report_file(run_name: str, file_name: str) -> FileResponse:
    if not file_name.endswith(".html") or "/" in file_name or "\\" in file_name:
        raise HTTPException(status_code=400, detail="Invalid report file.")

    run_dir = _resolve_run_dir(run_name)
    report_file = (run_dir / file_name).resolve()
    if report_file.parent != run_dir or not report_file.is_file():
        raise HTTPException(status_code=404, detail="Report file not found.")

    return FileResponse(
        report_file,
        media_type="text/html; charset=utf-8",
        filename=report_file.name,
    )
