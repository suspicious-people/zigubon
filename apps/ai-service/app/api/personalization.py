from fastapi import APIRouter
from pydantic import BaseModel

from app.personalization.impact_analyzer import analyze_personalized_impact
from app.personalization.scorer import score_user_interests

router = APIRouter(prefix="/personalization", tags=["personalization"])


class PersonalizationRequest(BaseModel):
    user_id: str
    interests: list[str]
    issue_ids: list[str]


class RecommendationItem(BaseModel):
    issue_id: str
    score: float


class PersonalizationResponse(BaseModel):
    user_id: str
    recommendations: list[RecommendationItem]


@router.post("", response_model=PersonalizationResponse)
def personalize(payload: PersonalizationRequest) -> PersonalizationResponse:
    scores = score_user_interests(payload.interests, payload.issue_ids)
    recommendations = analyze_personalized_impact(scores)
    return PersonalizationResponse(
        user_id=payload.user_id, recommendations=recommendations
    )
