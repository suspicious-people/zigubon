from app.core.config import settings


def get_redis_dsn() -> str:
    return f"redis://{settings.redis_host}:{settings.redis_port}/0"
