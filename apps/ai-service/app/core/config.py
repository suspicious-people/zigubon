from dataclasses import dataclass, field
import os

from dotenv import load_dotenv

load_dotenv()


def _split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "ai-service"
    app_port: int = int(os.getenv("AI_SERVICE_PORT", "8000"))
    log_level: str = os.getenv("AI_SERVICE_LOG_LEVEL", "INFO")
    llm_provider: str = os.getenv("LLM_PROVIDER", "stub")
    gms_chat_completions_url: str = os.getenv(
        "GMS_CHAT_COMPLETIONS_URL",
        "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions",
    )
    gms_key: str = os.getenv("GMS_KEY", "")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-5-mini")
    openai_intent_model: str = os.getenv(
        "OPENAI_INTENT_MODEL",
        os.getenv("OPENAI_MODEL", "gpt-5-nano"),
    )
    openai_intent_reasoning_effort: str = os.getenv(
        "OPENAI_INTENT_REASONING_EFFORT",
        "minimal",
    )
    openai_intent_max_completion_tokens: int = int(
        os.getenv("OPENAI_INTENT_MAX_COMPLETION_TOKENS", "512")
    )
    openai_explanation_model: str = os.getenv(
        "OPENAI_EXPLANATION_MODEL",
        os.getenv("OPENAI_MODEL", "gpt-5-mini"),
    )
    openai_timeout_seconds: float = float(os.getenv("OPENAI_TIMEOUT_SECONDS", "8"))
    chat_intent_min_confidence: float = float(
        os.getenv("CHAT_INTENT_MIN_CONFIDENCE", "0.6")
    )
    chat_intent_cache_enabled: bool = (
        os.getenv("CHAT_INTENT_CACHE_ENABLED", "true").lower() == "true"
    )
    chat_intent_cache_ttl_seconds: int = int(
        os.getenv("CHAT_INTENT_CACHE_TTL_SECONDS", "86400")
    )
    chat_intent_cache_min_confidence: float = float(
        os.getenv("CHAT_INTENT_CACHE_MIN_CONFIDENCE", "0.8")
    )
    chat_intent_cache_version: str = os.getenv("CHAT_INTENT_CACHE_VERSION", "v1")
    redis_timeout_ms: int = int(os.getenv("REDIS_TIMEOUT_MS", "50"))
    cors_origins: list[str] = field(
        default_factory=lambda: _split_csv(
            os.getenv(
                "AI_SERVICE_CORS_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000",
            )
        )
    )
    postgres_host: str = os.getenv("POSTGRES_HOST", "localhost")
    postgres_port: int = int(os.getenv("POSTGRES_PORT", "5432"))
    postgres_db: str = os.getenv("POSTGRES_DB", "earth")
    postgres_user: str = os.getenv("POSTGRES_USER", "earth")
    postgres_password: str = os.getenv("POSTGRES_PASSWORD", "earth")
    redis_host: str = os.getenv("REDIS_HOST", "localhost")
    redis_port: int = int(os.getenv("REDIS_PORT", "6379"))
    redis_password: str = os.getenv("REDIS_PASSWORD", "")


settings = Settings()
