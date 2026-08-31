import os
from datetime import UTC, datetime, timedelta
import logging

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from pwdlib import PasswordHash
from sqlalchemy import select

from .db.models import User
from .observability import emit_application_metric, log_event
from .db.session import database_enabled, session_scope

router = APIRouter(prefix="/auth", tags=["auth"])

password_hash = PasswordHash.recommended()
bearer_scheme = HTTPBearer(auto_error=False)


class SignupRequest(BaseModel):
    email: EmailStr = Field(description="Email address used to sign in.")
    password: str = Field(
        min_length=8,
        max_length=128,
        description="Password for the new account. Minimum 8 characters.",
    )
    full_name: str | None = Field(
        default=None,
        max_length=120,
        description="Optional display name for the user profile.",
    )


class LoginRequest(BaseModel):
    email: EmailStr = Field(description="Email address for an existing account.")
    password: str = Field(
        min_length=8,
        max_length=128,
        description="Password associated with the account.",
    )


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(description="Unique user identifier.")
    email: EmailStr = Field(description="User email address.")
    full_name: str | None = Field(description="Optional display name.")
    created_at: datetime = Field(
        description="UTC timestamp when the account was created."
    )


class AuthResponse(BaseModel):
    access_token: str = Field(
        description="JWT bearer token for authenticated API calls."
    )
    token_type: str = Field(default="bearer", description="Authentication scheme.")
    user: UserResponse = Field(description="Profile for the authenticated user.")


def _require_database() -> None:
    if not database_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication requires a configured database.",
        )


def _get_auth_secret() -> str:
    return os.getenv("AUTH_SECRET_KEY", "dev-only-change-me")


def _get_token_ttl_minutes() -> int:
    return int(os.getenv("AUTH_ACCESS_TOKEN_TTL_MINUTES", "1440"))


def _normalise_email(email: str) -> str:
    return email.strip().lower()


def _create_access_token(user: User) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "iat": now,
        "exp": now + timedelta(minutes=_get_token_ttl_minutes()),
    }
    return jwt.encode(payload, _get_auth_secret(), algorithm="HS256")


@router.post(
    "/signup",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user account",
    description=(
        "Registers a new user with email and password, then immediately returns "
        "a bearer token for authenticated requests."
    ),
    response_description="Created user profile and bearer token.",
    responses={
        201: {"description": "Account created successfully."},
        409: {"description": "An account with the submitted email already exists."},
        503: {
            "description": "Authentication is unavailable because the database is not configured."
        },
    },
)
def signup(payload: SignupRequest) -> AuthResponse:
    _require_database()

    email = _normalise_email(str(payload.email))
    full_name = payload.full_name.strip() if payload.full_name else None

    with session_scope() as session:
        existing_user = session.scalar(select(User).where(User.email == email))
        if existing_user is not None:
            emit_application_metric(
                "AuthSignupConflict",
                service="auth",
                operation="signup",
                properties={"email_domain": email.split("@")[-1]},
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with that email already exists.",
            )

        user = User(
            email=email,
            full_name=full_name or None,
            password_hash=password_hash.hash(payload.password),
        )
        session.add(user)
        session.flush()

        emit_application_metric(
            "AuthSignupSuccess",
            service="auth",
            operation="signup",
            properties={"email_domain": email.split("@")[-1]},
        )
        log_event(
            "auth_signup_success",
            user_id=user.id,
            email=email,
        )

        return AuthResponse(
            access_token=_create_access_token(user),
            user=UserResponse.model_validate(user),
        )


@router.post(
    "/login",
    response_model=AuthResponse,
    summary="Sign in with email and password",
    description=(
        "Authenticates an existing user and returns a bearer token to include in "
        "the `Authorization` header for protected endpoints."
    ),
    response_description="Authenticated user profile and bearer token.",
    responses={
        200: {"description": "Authentication succeeded."},
        401: {"description": "Email or password was incorrect."},
        503: {
            "description": "Authentication is unavailable because the database is not configured."
        },
    },
)
def login(payload: LoginRequest) -> AuthResponse:
    _require_database()

    email = _normalise_email(str(payload.email))

    with session_scope() as session:
        user = session.scalar(select(User).where(User.email == email))
        if user is None or not password_hash.verify(
            payload.password, user.password_hash
        ):
            emit_application_metric(
                "AuthLoginFailure",
                service="auth",
                operation="login",
                properties={"email_domain": email.split("@")[-1]},
            )
            log_event(
                "auth_login_failure",
                level=logging.WARNING,
                email=email,
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )

        emit_application_metric(
            "AuthLoginSuccess",
            service="auth",
            operation="login",
            properties={"user_id": user.id, "email_domain": email.split("@")[-1]},
        )
        log_event("auth_login_success", user_id=user.id, email=email)
        return AuthResponse(
            access_token=_create_access_token(user),
            user=UserResponse.model_validate(user),
        )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> User:
    _require_database()

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            _get_auth_secret(),
            algorithms=["HS256"],
        )
        user_id = int(payload["sub"])
    except (KeyError, ValueError, jwt.InvalidTokenError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
        ) from exc

    with session_scope() as session:
        user = session.get(User, user_id)
        if user is None:
            emit_application_metric(
                "AuthTokenOrphaned",
                service="auth",
                operation="token_validation",
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User for token no longer exists.",
            )
        emit_application_metric(
            "AuthTokenValidated",
            service="auth",
            operation="token_validation",
            properties={"user_id": user.id},
        )
        return user


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get the current user",
    description="Returns the profile of the user associated with the supplied bearer token.",
    response_description="Profile for the authenticated user.",
    responses={
        200: {"description": "Authenticated user returned successfully."},
        401: {"description": "Bearer token was missing, invalid, or expired."},
        503: {
            "description": "Authentication is unavailable because the database is not configured."
        },
    },
)
def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)
