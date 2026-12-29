from typing import Generator
from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import (
    ApplicationError,
    DatabaseConnectionError,
    DatabaseError,
    EntityNotFoundError,
    PermissionDeniedError,
)
from app.db.session import SessionLocal
from app.models.user import User
from app.schemas.user import TokenPayload

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")


def get_db() -> Generator[Session, None, None]:
    try:
        db = SessionLocal()
    except Exception as exc:
        raise DatabaseConnectionError(
            detail="Database connection unavailable",
            internal_detail=str(exc),
        ) from exc

    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_current_user(
    db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)
) -> User:
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        token_data = TokenPayload(**payload)
    except JWTError:
        raise PermissionDeniedError(detail="Could not validate credentials")

    try:
        user_id = int(token_data.sub)
    except (ValueError, TypeError):
        raise ApplicationError(detail="Invalid token subject", status_code=400)

    try:
        user = db.query(User).filter(User.id == user_id).first()
    except SQLAlchemyError as exc:
        raise DatabaseError(
            detail="A database error occurred validating current user.",
            internal_detail=str(exc),
        ) from exc

    if not user:
        raise EntityNotFoundError(
            detail="User not found",
            entity_name="User",
            entity_id=str(user_id),
        )

    return user
