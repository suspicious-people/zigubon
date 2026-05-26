import asyncio
import logging
import logging.config
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.api.articles import router as articles_router
from app.api.chat import router as chat_router
from app.api.clustering_reports import router as clustering_reports_router
from app.api.embeddings import router as embeddings_router
from app.api.issues import router as issues_router
from app.api.personas import router as personas_router
from app.api.personalization import router as personalization_router
from app.api.pipeline_control import router as pipeline_control_router
from app.api.summaries import router as summaries_router
from app.core.config import settings
from app.clustering.embedder import warm_up_embedding_model
from app.jobs.pipeline import run_pipeline


def configure_logging() -> None:
    level_name = settings.log_level.upper()
    logging.config.dictConfig(
        {
            "version": 1,
            "disable_existing_loggers": False,
            "formatters": {
                "default": {
                    "format": "%(asctime)s %(levelname)s [%(name)s] %(message)s",
                }
            },
            "handlers": {
                "default": {
                    "class": "logging.StreamHandler",
                    "formatter": "default",
                }
            },
            "root": {
                "level": level_name,
                "handlers": ["default"],
            },
            "loggers": {
                "ai_service": {
                    "level": level_name,
                    "handlers": ["default"],
                    "propagate": False,
                },
                "httpx": {
                    "level": "WARNING",
                    "handlers": ["default"],
                    "propagate": False,
                },
            },
        }
    )


configure_logging()
logger = logging.getLogger("ai_service")


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = None
    if settings.embedding_model_warmup_enabled:
        logger.info("[embedder] startup warm-up enabled")
        try:
            await asyncio.to_thread(warm_up_embedding_model)
        except Exception:
            logger.exception("[embedder] startup warm-up failed")
            if settings.embedding_model_warmup_required:
                raise
    else:
        logger.info("[embedder] startup warm-up disabled")

    if settings.pipeline_scheduler_enabled:
        scheduler = AsyncIOScheduler()
        # 2시간마다: 수집 → 기존 이슈 배정 → others ≥ δsize면 즉시 HAC
        scheduler.add_job(
            run_pipeline,
            "cron",
            hour="*/2",
            minute=0,
            id="pipeline",
            coalesce=True,
            max_instances=1,
            replace_existing=True,
        )
        scheduler.start()
        logger.info("[scheduler] 스케줄러 시작 — 2시간마다 (수집 + 즉시 배정 + δsize HAC)")
    else:
        logger.info("[scheduler] 스케줄러 비활성화 (PIPELINE_SCHEDULER_ENABLED=false)")
    app.state.pipeline_scheduler = scheduler
    yield
    if scheduler:
        scheduler.shutdown()
        logger.info("[scheduler] 스케줄러 종료")


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins) or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(articles_router)
app.include_router(chat_router)
app.include_router(clustering_reports_router)
app.include_router(embeddings_router)
app.include_router(issues_router)
app.include_router(personas_router)
app.include_router(summaries_router)
app.include_router(personalization_router)
app.include_router(pipeline_control_router)

logger.info(
    "[ai-service] logging_configured level=%s cors_origins=%s",
    settings.log_level.upper(),
    ",".join(settings.cors_origins) or "*",
)


class PromptRequest(BaseModel):
    prompt: str


@app.post("/generate")
def generate(payload: PromptRequest) -> dict[str, str]:
    return {
        "provider": settings.llm_provider,
        "output": f"[{settings.llm_provider}] {payload.prompt}",
    }
