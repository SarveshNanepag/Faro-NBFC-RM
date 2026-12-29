from typing import Any, Dict, Generator, Optional
from sqlalchemy import create_engine, text, Engine
from sqlalchemy.orm import sessionmaker, Session

from app.core.config import settings
from app.core.exceptions import DatabaseConnectionError

_engine: Optional[Engine] = None
_SessionLocal: Optional[sessionmaker] = None


def get_engine() -> Optional[Engine]:
    """Initialize or return the cached SQLAlchemy Engine."""
    global _engine, _SessionLocal
    if _engine is not None:
        return _engine

    database_url = settings.DATABASE_URL
    if not database_url:
        return None

    # Normalize driver for synchronous SQLAlchemy using psycopg (psycopg3)
    if database_url.startswith("postgresql+asyncpg://"):
        engine_url = database_url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
    elif database_url.startswith("postgresql://") and not database_url.startswith("postgresql+psycopg://"):
        engine_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)
    else:
        engine_url = database_url

    _engine = create_engine(
        engine_url,
        pool_pre_ping=True,
        echo=False,
    )
    _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    return _engine


def get_session_factory() -> Optional[sessionmaker]:
    """Return the configured session factory."""
    get_engine()
    return _SessionLocal


# Expose engine and SessionLocal for imports
def SessionLocal() -> Session:
    factory = get_session_factory()
    if factory is None:
        raise DatabaseConnectionError(
            detail="Database connection unavailable",
            internal_detail="Database session factory is not configured. DATABASE_URL is not set.",
        )
    return factory()


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for obtaining a database session with automated rollback on failure."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def check_db_connection() -> Dict[str, Any]:
    """Perform a lightweight database connectivity check (SELECT 1)."""
    engine = get_engine()
    if engine is None:
        return {
            "connected": False,
            "error": "DATABASE_URL is not configured or engine is not initialized",
        }
    try:
        with engine.connect() as connection:
            result = connection.execute(text("SELECT 1"))
            scalar_value = result.scalar()
            if scalar_value == 1:
                return {
                    "connected": True,
                    "message": "PostgreSQL connection successful",
                }
            return {
                "connected": False,
                "error": f"Unexpected query output: {scalar_value}",
            }
    except Exception as exc:
        return {
            "connected": False,
            "error": str(exc),
        }
