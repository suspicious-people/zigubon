import logging
import logging.config

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.api.chat import router as chat_router
from app.api.issues import router as issues_router
from app.api.personalization import router as personalization_router
from app.api.summaries import router as summaries_router
from app.core.config import settings
from app.db.postgres import get_postgres_dsn
from app.db.redis import get_redis_dsn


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
            },
        }
    )


configure_logging()
logger = logging.getLogger("ai_service")

app = FastAPI(title=settings.app_name, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins) or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat_router)
app.include_router(issues_router)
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
