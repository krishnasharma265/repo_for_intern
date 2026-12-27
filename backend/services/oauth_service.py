import logging
import re
import time
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from core.config import settings

logger = logging.getLogger(__name__)


class OAuthServiceError(Exception):
    pass


class OAuthVerificationResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    active: Literal[True]
    sub: str
    client_id: str = Field(min_length=1)
    scope: str
    aud: str
    iss: str
    exp: int
    grant_id: str = Field(min_length=1)
    token_type: Literal["Bearer"]


@dataclass(frozen=True)
class VerifiedOAuthIdentity:
    user_id: UUID
    client_id: str
    grant_id: str
    scopes: frozenset[str]
    expires_at: int


async def verify_oauth_access_token(token: str) -> VerifiedOAuthIdentity | None:
    if not settings.OAUTH_ENABLED:
        logger.warning("OAuth authentication disabled")
        return None

    if not token or len(token) > 4096:
        logger.warning("Invalid OAuth token length")
        return None

    if not re.fullmatch(r"[a-fA-F0-9]{64}", settings.OAUTH_INTERNAL_SERVICE_KEY):
        logger.warning("Invalid OAuth internal service key configuration")
        raise OAuthServiceError("Invalid OAuth service configuration")

    try:
        async with httpx.AsyncClient(
            base_url=settings.OAUTH_SERVER_URL.rstrip("/"),
            timeout=httpx.Timeout(settings.OAUTH_REQUEST_TIMEOUT),
            follow_redirects=False,
            trust_env=False,
        ) as client:
            response = await client.post(
                "/internal/token/verify",
                headers={"X-Internal-Service-Key": settings.OAUTH_INTERNAL_SERVICE_KEY},
                json={"token": token},
            )
    except httpx.RequestError as exc:
        logger.warning("OAuth service connection failed: %s", type(exc).__name__)
        raise OAuthServiceError("OAuth verification service unavailable") from exc

    if response.status_code != 200:
        logger.warning("OAuth service returned status %s", response.status_code)
        raise OAuthServiceError("OAuth verification failed")

    try:
        data = response.json()
        if not isinstance(data, dict):
            raise ValueError("Invalid OAuth response")

        if data.get("active") is False:
            logger.warning("OAuth server returned inactive token")
            return None

        if data.get("active") is not True:
            raise ValueError("Invalid OAuth token status")

        verified = OAuthVerificationResponse.model_validate(data)
        user_id = UUID(verified.sub)
    except (ValidationError, ValueError, TypeError) as exc:
        logger.warning("Invalid OAuth verification response: %s", type(exc).__name__)
        raise OAuthServiceError("Invalid OAuth verification response") from exc

    # Verify issuer.
    if verified.iss != settings.OAUTH_ISSUER:
        logger.warning(
            "OAuth issuer mismatch: received=%r expected=%r",
            verified.iss,
            settings.OAUTH_ISSUER,
        )
        return None

    # Verify resource binding.
    if verified.aud != settings.OAUTH_RESOURCE_URL:
        logger.warning(
            "OAuth resource mismatch: received=%r expected=%r",
            verified.aud,
            settings.OAUTH_RESOURCE_URL,
        )
        return None

    # Verify expiration.
    if verified.exp <= int(time.time()):
        logger.warning("OAuth access token expired")
        return None

    scopes = frozenset(verified.scope.split())
    if "mcp:tools" not in scopes:
        logger.warning("OAuth token missing mcp:tools scope")
        return None

    logger.info("OAuth identity verification successful")
    return VerifiedOAuthIdentity(
        user_id=user_id,
        client_id=verified.client_id,
        grant_id=verified.grant_id,
        scopes=scopes,
        expires_at=verified.exp,
    )