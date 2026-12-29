from datetime import timedelta
from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api import deps
from app.core import security
from app.core.config import settings
from app.core.exceptions import (
    AuthenticationError,
    DatabaseError,
    DuplicateResourceError,
)
from app.models.user import User
from app.schemas.user import UserCreate, UserResponse, Token

router = APIRouter()


@router.post("/register", response_model=UserResponse)
def register_user(
    user_in: UserCreate,
    db: Session = Depends(deps.get_db),
) -> User:
    """
    Register a new Relationship Manager (RM).
    Normalizes email to lowercase for case-insensitive uniqueness and login.
    """
    normalized_email = user_in.email.strip().lower()

    try:
        user = (
            db.query(User)
            .filter(func.lower(User.email) == normalized_email)
            .first()
        )
    except SQLAlchemyError as exc:
        raise DatabaseError(
            detail="A database error occurred while checking existing user.",
            internal_detail=str(exc),
        ) from exc

    if user:
        raise DuplicateResourceError(
            detail="The user with this email already exists in the system."
        )

    user = User(
        email=normalized_email,
        hashed_password=security.get_password_hash(user_in.password),
        full_name=user_in.full_name,
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateResourceError(
            detail="The user with this email already exists in the system."
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise DatabaseError(
            detail="A database error occurred while registering user.",
            internal_detail=str(exc),
        ) from exc

    return user


@router.post("/login", response_model=Token)
def login_access_token(
    db: Session = Depends(deps.get_db),
    form_data: OAuth2PasswordRequestForm = Depends(),
) -> Token:
    """
    OAuth2 compatible token login, get an access token for future requests.
    Supports case-insensitive email matching (e.g. darshan@gmail.com matches Darshan@gmail.com).
    """
    normalized_email = (form_data.username or "").strip().lower()

    try:
        user = (
            db.query(User)
            .filter(func.lower(User.email) == normalized_email)
            .first()
        )
    except SQLAlchemyError as exc:
        raise DatabaseError(
            detail="A database error occurred during login verification.",
            internal_detail=str(exc),
        ) from exc

    if not user or not security.verify_password(form_data.password, user.hashed_password):
        raise AuthenticationError(detail="Incorrect email or password", status_code=400)

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return Token(
        access_token=security.create_access_token(
            user.id, expires_delta=access_token_expires
        ),
        token_type="bearer",
    )


@router.get("/me", response_model=UserResponse)
def read_users_me(
    current_user: User = Depends(deps.get_current_user),
) -> User:
    """
    Get current user (RM).
    """
    return current_user
