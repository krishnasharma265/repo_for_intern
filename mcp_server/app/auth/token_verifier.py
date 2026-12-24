import jwt

from uuid import UUID
from jwt.exceptions import InvalidTokenError

from mcp.server.auth.provider import (
    AccessToken,
    TokenVerifier
)

from app.config import settings
from app.auth.permissions import SUPPORTED_SCOPES


class TwiggyTokenVerifier(TokenVerifier):

    async def verify_token(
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
                    "iss": payload["iss"]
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