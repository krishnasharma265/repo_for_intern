from pydantic import AnyHttpUrl

from mcp.server.auth.settings import AuthSettings

from app.config import settings


def build_auth_settings() -> AuthSettings:

    return AuthSettings(

        issuer_url=AnyHttpUrl(
            settings.OAUTH_ISSUER
        ),

        resource_server_url=AnyHttpUrl(
            settings.OAUTH_RESOURCE_URL
        ),

        required_scopes=[],

        scopes_supported=[
            "mcp:tools",
            "mcp:ordering",
            "mcp:cancellation"
        ],

        validate_token_resource=False

    )