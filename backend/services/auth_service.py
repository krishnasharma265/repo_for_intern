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
from services.oauth_service import (
    verify_oauth_access_token,
    OAuthServiceError
)

from core.permissions import (
    resolve_oauth_permissions
)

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

    if user is None or not user.is_active:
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

def is_delegated_checkout(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)
) -> bool:
    # Used after the required orders:create scope has authenticated this bearer.
    payload = decode_access_token(credentials.credentials)
    return "act" in payload or "auth_type" in payload


def require_direct_checkout_user(
    user: User = Depends(require_commerce_scope("orders:create")),
    delegated: bool = Depends(is_delegated_checkout)
) -> User:
    # Only a direct Commerce login token can approve checkout.
    if delegated:
        raise HTTPException(status_code=403, detail="Checkout requires direct user approval")
    return user


async def exchange_mcp_token(

    subject_token: str,

    requested_scopes: list[str],

    service_secret: str,

    db: AsyncSession

) -> dict:

    # ============================================
    # 1. Authenticate the MCP service
    # ============================================

    if not settings.MCP_SERVICE_SECRET or not secrets.compare_digest(

        service_secret.encode("utf-8"),

        settings.MCP_SERVICE_SECRET.encode("utf-8")

    ):

        raise HTTPException(

            status_code=401,

            detail="Invalid service credentials"

        )

    # ============================================
    # 2. Validate subject token
    # ============================================

    if not subject_token or len(subject_token) > 4096:

        raise HTTPException(

            status_code=401,

            detail="Invalid subject token"

        )

    auth_type: str

    actor_claims: dict = {

        "sub": "twiggy-mcp"

    }

    # ============================================
    # 3. JWT authentication
    # ============================================

    if subject_token.count(".") == 2:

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

            subject_expires_at = int(
                payload["exp"]
            )

            auth_type = "jwt"

        except (

            InvalidTokenError,

            ValueError,

            TypeError,

            KeyError,

            OverflowError

        ):

            raise HTTPException(

                status_code=401,

                detail="Invalid or expired MCP token"

            )

    # ============================================
    # 4. OAuth authentication
    # ============================================

    else:

        if not settings.OAUTH_ENABLED:

            raise HTTPException(

                status_code=401,

                detail="OAuth authentication disabled"

            )

        try:

            verified = await verify_oauth_access_token(

                subject_token

            )

        except OAuthServiceError:

            raise HTTPException(

                status_code=503,

                detail="OAuth verification service unavailable"

            )

        if verified is None:

            raise HTTPException(

                status_code=401,

                detail="Invalid or expired OAuth token"

            )

        user_id = verified.user_id

        granted_scopes = set(

            resolve_oauth_permissions(
                verified.scopes
            )

        )

        subject_expires_at = verified.expires_at

        auth_type = "oauth"

        actor_claims["client_id"] = verified.client_id

        actor_claims["grant_id"] = verified.grant_id

    # ============================================
    # 5. Verify authenticated user
    # ============================================

    user = await db.get(
        User,
        user_id
    )

    if user is None or not user.is_active:

        raise HTTPException(

            status_code=401,

            detail="Invalid or inactive user"

        )

    # ============================================
    # 6. Validate requested permissions
    # ============================================

    requested = set(
        requested_scopes
    )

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

    # ============================================
    # 7. Calculate delegated token expiration
    # ============================================

    now = datetime.now(
        timezone.utc
    )

    current_timestamp = int(
        now.timestamp()
    )

    delegated_lifetime = min(

        settings.DELEGATED_TOKEN_EXPIRE_SECONDS,

        60

    ) if auth_type == "oauth" else (

        settings.DELEGATED_TOKEN_EXPIRE_SECONDS

    )

    expires_at = min(

        subject_expires_at,

        current_timestamp + delegated_lifetime

    )

    if expires_at <= current_timestamp:

        raise HTTPException(

            status_code=401,

            detail="Subject token expired"

        )

    # ============================================
    # 8. Generate delegated Commerce JWT
    # ============================================

    delegated_payload = {

        "sub": str(user_id),

        "iss": settings.JWT_ISSUER,

        "aud": settings.COMMERCE_TOKEN_AUDIENCE,

        "iat": now,

        "exp": expires_at,

        "type": "access",

        "scope": " ".join(
            sorted(requested)
        ),

        "auth_type": auth_type,

        "act": actor_claims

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