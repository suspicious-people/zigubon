from dataclasses import dataclass
import os

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    app_name: str = "ai-service"
    app_port: int = int(os.getenv("AI_SERVICE_PORT", "8000"))
    llm_provider: str = os.getenv("LLM_PROVIDER", "stub")
    postgres_host: str = os.getenv("POSTGRES_HOST", "localhost")
    postgres_port: int = int(os.getenv("POSTGRES_PORT", "5432"))
    postgres_db: str = os.getenv("POSTGRES_DB", "earth")
    postgres_user: str = os.getenv("POSTGRES_USER", "earth")
    postgres_password: str = os.getenv("POSTGRES_PASSWORD", "earth")
    redis_host: str = os.getenv("REDIS_HOST", "localhost")
    redis_port: int = int(os.getenv("REDIS_PORT", "6379"))


settings = Settings()
