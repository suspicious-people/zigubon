import logging

from redis.exceptions import RedisError

from app.core.config import settings
from app.db.redis import get_redis_client

logger = logging.getLogger("ai_service")

PIPELINE_AUTO_ENABLED_KEY = "pipeline:auto_enabled"


def _decode_bool(value: str | bytes | None) -> bool | None:
    if value is None:
        return None
    normalized = value.decode("utf-8") if isinstance(value, bytes) else value
    normalized = normalized.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    return None


def get_pipeline_auto_enabled() -> tuple[bool, bool, str | None]:
    """운영 중 자동 파이프라인 활성화 여부를 반환한다.

    반환값: (enabled, control_store_available, control_store_error)
    Redis에 값이 없으면 부팅 설정값을 기본값으로 사용한다.
    """
    try:
        stored_value = get_redis_client().get(PIPELINE_AUTO_ENABLED_KEY)
    except RedisError as exc:
        logger.warning("[pipeline-control] Redis 상태 조회 실패: %s", exc)
        return settings.pipeline_scheduler_enabled, False, str(exc)

    decoded = _decode_bool(stored_value)
    if decoded is None:
        return settings.pipeline_scheduler_enabled, True, None
    return decoded, True, None


def set_pipeline_auto_enabled(enabled: bool) -> tuple[bool, bool, str | None]:
    value = "true" if enabled else "false"
    try:
        get_redis_client().set(PIPELINE_AUTO_ENABLED_KEY, value)
    except RedisError as exc:
        logger.warning("[pipeline-control] Redis 상태 저장 실패: %s", exc)
        return settings.pipeline_scheduler_enabled, False, str(exc)
    logger.info("[pipeline-control] auto_enabled=%s", value)
    return enabled, True, None
