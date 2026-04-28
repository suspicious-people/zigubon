from functools import lru_cache

from redis import Redis

from app.core.config import settings


def get_redis_dsn() -> str:
    return f"redis://{settings.redis_host}:{settings.redis_port}/0"


@lru_cache(maxsize=1)
def get_redis_client() -> Redis:
    timeout_seconds = max(settings.redis_timeout_ms, 1) / 1000
    return Redis(
        host=settings.redis_host,
        port=settings.redis_port,
        db=0,
        password=settings.redis_password or None,
        decode_responses=True,
        socket_connect_timeout=timeout_seconds,
        socket_timeout=timeout_seconds,
    )
