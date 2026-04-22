from fastapi import FastAPI
from pydantic import BaseModel

from app.api.issues import router as issues_router
from app.api.personalization import router as personalization_router
from app.api.summaries import router as summaries_router
from app.core.config import settings
from app.db.postgres import get_postgres_dsn
from app.db.redis import get_redis_dsn

app = FastAPI(title=settings.app_name, version="0.1.0")

app.include_router(issues_router)
app.include_router(summaries_router)
app.include_router(personalization_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.app_name}


@app.get("/health/dependencies")
def health_dependencies() -> dict[str, str]:
    return {
        "postgres": get_postgres_dsn(),
        "redis": get_redis_dsn(),
    }


class PromptRequest(BaseModel):
    prompt: str


@app.post("/generate")
def generate(payload: PromptRequest) -> dict[str, str]:
    return {
        "provider": settings.llm_provider,
        "output": f"[{settings.llm_provider}] {payload.prompt}",
    }
