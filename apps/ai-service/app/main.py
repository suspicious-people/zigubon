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
from app.api.embeddings import router as embeddings_router
from app.api.issues import router as issues_router
from app.api.personas import router as personas_router
from app.api.personalization import router as personalization_router
from app.api.summaries import router as summaries_router
from app.core.config import settings
from app.clustering.embedder import warm_up_embedding_model
from app.db.postgres import get_postgres_dsn
from app.db.redis import get_redis_dsn
from app.jobs.collect_articles import run as collect_run
from app.clustering.clustering_service import run_clustering_pipeline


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
    if settings.embedding_model_warmup_enabled:
        logger.info("[embedder] startup warm-up enabled")
        await asyncio.to_thread(warm_up_embedding_model)
    else:
        logger.info("[embedder] startup warm-up disabled")

    if settings.pipeline_scheduler_enabled:
        scheduler = AsyncIOScheduler()
        # 수집: 2시간마다 (0시, 2시, 4시, ... 정각)
        scheduler.add_job(collect_run, "cron", hour="*/2", minute=0, id="collect")
        # 클러스터링: 6시간마다 (0시, 6시, 12시, 18시 정각)
        scheduler.add_job(run_clustering_pipeline, "cron", hour="*/6", minute=0, id="cluster")
        scheduler.start()
        logger.info("[scheduler] 스케줄러 시작 — 수집 2시간마다 / 클러스터링 6시간마다")
    else:
        scheduler = None
        logger.info("[scheduler] 스케줄러 비활성화 (PIPELINE_SCHEDULER_ENABLED=false)")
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
app.include_router(embeddings_router)
app.include_router(issues_router)
app.include_router(personas_router)
app.include_router(summaries_router)
app.include_router(personalization_router)

logger.info(
    "[ai-service] logging_configured level=%s cors_origins=%s",
    settings.log_level.upper(),
    ",".join(settings.cors_origins) or "*",
)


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
