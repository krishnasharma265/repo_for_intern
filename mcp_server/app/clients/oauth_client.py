import logging
import re
import time

import httpx

from pydantic import ValidationError

from app.config import settings

from app.schemas.oauth import (
    ActiveOAuthToken,
    InactiveOAuthToken
)


logger = logging.getLogger(__name__)


class OAuthServiceError(Exception):

    pass


class OAuthClient:

    def __init__(self):

        if not re.fullmatch(
            r"[a-fA-F0-9]{64}",
            settings.OAUTH_INTERNAL_SERVICE_KEY
        ):

            raise ValueError(
                "Invalid OAuth internal service key"
            )

        self._client = httpx.AsyncClient(

            base_url=settings.OAUTH_SERVER_URL.rstrip("/"),

            timeout=httpx.Timeout(
                settings.OAUTH_REQUEST_TIMEOUT
            ),

            headers={

                "X-Internal-Service-Key":
                    settings.OAUTH_INTERNAL_SERVICE_KEY,

                "Accept": "application/json"

            },

            follow_redirects=False,

            trust_env=False,

            limits=httpx.Limits(

                max_connections=50,

                max_keepalive_connections=20

            )

        )


    async def verify_token(

        self,

        token: str

    ) -> ActiveOAuthToken | None:

        if not token or len(token) > 4096:

            return None

        try:

            response = await self._client.post(

                "/internal/token/verify",

                json={
                    "token": token
                }

            )

        except httpx.RequestError as exc:

            logger.error(
                "OAuth verification failed: %s: %s",
                type(exc).__name__,
                str(exc)
            )

            raise OAuthServiceError(
                f"OAuth verification service unavailable: "
                f"{type(exc).__name__}"
            ) from exc


        if response.status_code != 200:

            logger.warning(

                "OAuth verification failed with status %s",

                response.status_code

            )

            raise OAuthServiceError(
                "OAuth verification failed"
            )


        try:

            data = response.json()

            if not isinstance(data, dict):

                raise ValueError(
                    "Invalid OAuth response"
                )

            if data.get("active") is False:

                InactiveOAuthToken.model_validate(data)

                return None

            if data.get("active") is not True:

                raise ValueError(
                    "Invalid OAuth token status"
                )

            verified = ActiveOAuthToken.model_validate(
                data
            )

            # Validate authenticated user UUID.

            _ = verified.user_id

        except (
            ValidationError,
            ValueError,
            TypeError
        ) as exc:

            raise OAuthServiceError(
                "Invalid OAuth verification response"
            ) from exc


        # Validate issuer.

        if verified.iss != settings.OAUTH_ISSUER:

            return None


        # Validate resource binding.

        if verified.aud != settings.OAUTH_RESOURCE_URL:

            return None


        # Validate expiration.

        if verified.exp <= int(time.time()):

            return None


        # Validate required OAuth permission.

        if "mcp:tools" not in verified.scopes:

            return None


        return verified


    async def close(self) -> None:

        await self._client.aclose()