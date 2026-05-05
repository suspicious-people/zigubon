from contextlib import contextmanager
import psycopg2
from app.core.config import settings


def get_postgres_dsn() -> str:
    return (
        f"postgresql://{settings.postgres_user}:{settings.postgres_password}"
        f"@{settings.postgres_host}:{settings.postgres_port}/{settings.postgres_db}"
    )


@contextmanager
def get_connection():
    """psycopg2 커넥션 컨텍스트 매니저. 성공 시 commit, 예외 시 rollback."""
    conn = psycopg2.connect(get_postgres_dsn())
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
