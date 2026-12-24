from pwdlib import PasswordHash
from datetime import datetime, timedelta, timezone
import jwt
from uuid import UUID
from models.user import User
from database.database import get_db
from jwt.exceptions import InvalidTokenError

from core.config import settings
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from core.permissions import DEFAULT_USER_SCOPES
import secrets


password_hasher=PasswordHash.recommended()


def hash_password(password:str):
    return password_hasher.hash(password)

def verify_password(password:str,hashed_password:str):
    return password_hasher.verify(password,hashed_password)

def create_access_token(
    user_id: UUID,
    *,
    audience: str | None = None,
    scopes: set[str] | frozenset[str] | None = None
) -> str:

    if audience is None:

        audience = settings.COMMERCE_TOKEN_AUDIENCE

    if audience not in {
        settings.COMMERCE_TOKEN_AUDIENCE,
        settings.MCP_TOKEN_AUDIENCE
    }:

        raise ValueError("Invalid token audience")

    if scopes is None:

        scopes = DEFAULT_USER_SCOPES

    if not set(scopes).issubset(DEFAULT_USER_SCOPES):

        raise ValueError("Invalid token scopes")

    if audience == settings.MCP_TOKEN_AUDIENCE:

        expire_minutes = (
            settings.MCP_ACCESS_TOKEN_EXPIRE_MINUTES
        )

    else:

        expire_minutes = (
            settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )

    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(user_id),

        "iss": settings.JWT_ISSUER,

        "aud": audience,

        "iat": now,

        "exp": now + timedelta(
            minutes=expire_minutes
        ),

        "type": "access",

        "scope": " ".join(sorted(scopes))
    }

    return jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )

def decode_access_token(
    token: str,
    *,
    audience: str | None = None
) -> dict:

    if audience is None:

        audience = settings.COMMERCE_TOKEN_AUDIENCE

    payload = jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],

        issuer=settings.JWT_ISSUER,

        audience=audience,

        options={
            "require": [
                "sub",
                "exp",
                "iat",
                "type",
                "iss",
                "aud",
                "scope"
            ]
        }
    )

    if payload["type"] != "access":

        raise InvalidTokenError(
            "Invalid token type"
        )

    if not isinstance(payload["scope"], str):

        raise InvalidTokenError(
            "Invalid token scope"
        )

    return payload


bearer_scheme = HTTPBearer(auto_error=False)

async def get_current_user(db: AsyncSession=Depends(get_db),credentials:HTTPAuthorizationCredentials=Depends(bearer_scheme)
        ):

    
    credentials_exception = HTTPException(
        status_code=401,
        detail="Invalid or expired access token",
        headers={"WWW-Authenticate": "Bearer"}
    )
    if credentials is None:
        raise credentials_exception


    try:

        payload = decode_access_token(
            credentials.credentials
        )

        user_id = UUID(payload["sub"])

    except (InvalidTokenError, ValueError, KeyError):
        raise credentials_exception

    user = await db.get(User, user_id)

    if user is None:
        raise credentials_exception

    return user

def require_commerce_scope(required_scope: str):

    async def dependency(
        user: User = Depends(get_current_user),

        credentials: HTTPAuthorizationCredentials = Depends(
            bearer_scheme
        )
    ) -> User:

        if credentials is None:

            raise HTTPException(
                status_code=401,
                detail="Authentication required",
                headers={"WWW-Authenticate": "Bearer"}
            )

        try:

            payload = decode_access_token(
                credentials.credentials
            )

        except InvalidTokenError:

            raise HTTPException(
                status_code=401,
                detail="Invalid or expired access token",
                headers={"WWW-Authenticate": "Bearer"}
            )

        scopes = set(
            payload["scope"].split()
        )

        if required_scope not in scopes:

            raise HTTPException(
                status_code=403,
                detail=f"Missing required permission: {required_scope}"
            )

        return user

    return dependency

async def exchange_mcp_token(
    subject_token: str,
    requested_scopes: list[str],
    service_secret: str,
    db: AsyncSession
) -> dict:

    # 1. Authenticate the MCP service

    if not secrets.compare_digest(
        service_secret.encode("utf-8"),
        settings.MCP_SERVICE_SECRET.encode("utf-8")
    ):

        raise HTTPException(
            status_code=401,
            detail="Invalid service credentials"
        )

    # 2. Validate the original MCP access token

    try:

        payload = decode_access_token(
            subject_token,
            audience=settings.MCP_TOKEN_AUDIENCE
        )

        if payload["aud"] != settings.MCP_TOKEN_AUDIENCE:

            raise InvalidTokenError(
                "Invalid token audience"
            )

        user_id = UUID(payload["sub"])

        granted_scopes = set(
            payload["scope"].split()
        )

    except (
        InvalidTokenError,
        ValueError,
        KeyError,
        TypeError
    ):

        raise HTTPException(
            status_code=401,
            detail="Invalid or expired MCP token"
        )

    # 3. Verify that the user still exists

    user = await db.get(User, user_id)

    if user is None:

        raise HTTPException(
            status_code=401,
            detail="Invalid user"
        )

    # 4. Validate requested permissions

    requested = set(requested_scopes)

    allowed_scopes = (
        granted_scopes
        & DEFAULT_USER_SCOPES
    )

    if not requested or not requested.issubset(
        allowed_scopes
    ):

        raise HTTPException(
            status_code=403,
            detail="Requested permissions are not allowed"
        )

    # 5. Calculate delegated token expiration

    now = datetime.now(timezone.utc)

    expires_at = min(
        int(payload["exp"]),
        int(now.timestamp())
        + settings.DELEGATED_TOKEN_EXPIRE_SECONDS
    )

    if expires_at <= int(now.timestamp()):

        raise HTTPException(
            status_code=401,
            detail="MCP token expired"
        )

    # 6. Generate delegated Commerce token

    delegated_payload = {
        "sub": str(user_id),

        "iss": settings.JWT_ISSUER,

        "aud": settings.COMMERCE_TOKEN_AUDIENCE,

        "iat": now,

        "exp": expires_at,

        "type": "access",

        "scope": " ".join(sorted(requested)),

        "act": {
            "sub": "twiggy-mcp"
        }
    }

    access_token = jwt.encode(
        delegated_payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }