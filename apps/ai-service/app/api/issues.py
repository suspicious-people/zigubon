from fastapi import APIRouter
from pydantic import BaseModel

from app.clustering.cluster_builder import build_issue_clusters

router = APIRouter(prefix="/issues", tags=["issues"])


class IssueResponse(BaseModel):
    id: str
    title: str
    summary: str


@router.get("", response_model=list[IssueResponse])
def list_issues() -> list[IssueResponse]:
    clusters = build_issue_clusters()
    return [
        IssueResponse(
            id=cluster["id"],
            title=cluster["title"],
            summary=cluster["summary"],
        )
        for cluster in clusters
    ]
