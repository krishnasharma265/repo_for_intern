import logging
import time

from uuid import UUID

import jwt

from jwt.exceptions import InvalidTokenError

from mcp.server.auth.provider import (
    AccessToken,
    TokenVerifier
)

from app.config import settings

from app.auth.permissions import SUPPORTED_SCOPES

from app.clients.oauth_client import (
    OAuthClient,
    OAuthServiceError
)


logger = logging.getLogger(__name__)


class TwiggyTokenVerifier(TokenVerifier):

    def __init__(self):

        self.oauth_client: OAuthClient | None = None

        if settings.OAUTH_ENABLED and settings.APP_ENV != "production":

            self.oauth_client = OAuthClient()


    # ============================================
    # Main authentication entry point
    # ============================================

    async def verify_token(
        self,
        token: str
    ) -> AccessToken | None:

        if not token or len(token) > 4096:

            return None

        # Twiggy JWTs contain three segments.
        # Invalid JWTs must not fall back to OAuth.

        if token.count(".") == 2:

            return self._verify_jwt(token)

        # Otherwise, treat the credential as an
        # opaque OAuth access token.

        if not settings.OAUTH_ENABLED:

            return None

        return await self._verify_oauth(token)


    # ============================================
    # Existing JWT authentication
    # ============================================

    def _verify_jwt(
        self,
        token: str
    ) -> AccessToken | None:

        try:

            payload = jwt.decode(

                token,

                settings.JWT_SECRET_KEY,

                algorithms=[
                    settings.JWT_ALGORITHM
                ],

                issuer=settings.JWT_ISSUER,

                audience=settings.MCP_TOKEN_AUDIENCE,

                options={

                    "require": [
                        "sub",
                        "iss",
                        "aud",
                        "exp",
                        "iat",
                        "type",
                        "scope"
                    ],

                    "strict_aud": True

                }

            )

            if payload["type"] != "access":

                return None

            user_id = str(
                UUID(payload["sub"])
            )

            raw_scopes = payload["scope"]

            if not isinstance(raw_scopes, str):

                return None

            scopes = raw_scopes.split()

            if not scopes:

                return None

            if not set(scopes).issubset(
                SUPPORTED_SCOPES
            ):

                return None

            return AccessToken(

                token=token,

                client_id="twiggy-genie",

                subject=user_id,

                scopes=scopes,

                expires_at=int(payload["exp"]),

                resource=payload["aud"],

                claims={

                    "iss": payload["iss"],

                    "auth_type": "jwt"

                }

            )

        except (

            InvalidTokenError,

            ValueError,

            TypeError,

            KeyError,

            OverflowError

        ):

            return None


    # ============================================
    # External OAuth authentication
    # ============================================

    async def _verify_oauth(
        self,
        token: str
    ) -> AccessToken | None:

        if not settings.OAUTH_ENABLED:
            return None

        temporary_client = settings.APP_ENV == "production"
        client = OAuthClient() if temporary_client else self.oauth_client
        if client is None:
            return None

        try:
            verified = await client.verify_token(token)
        except OAuthServiceError:
            logger.warning("OAuth authentication unavailable")
            return None
        finally:
            if temporary_client:
                await client.close()

        if verified is None:

            return None

        if verified.exp <= int(time.time()):

            return None

        if "mcp:tools" not in verified.scopes:

            return None

        return AccessToken(

            token=token,

            client_id=verified.client_id,

            subject=str(verified.user_id),

            scopes=sorted(verified.scopes),

            expires_at=verified.exp,

            resource=verified.aud,

            claims={

                "iss": verified.iss,

                "auth_type": "oauth",

                "grant_id": verified.grant_id

            }

        )


    # ============================================
    # Resource cleanup
    # ============================================

    async def close(self) -> None:

        if self.oauth_client is not None:

            await self.oauth_client.close()