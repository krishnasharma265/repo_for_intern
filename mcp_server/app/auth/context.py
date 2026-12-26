from dataclasses import dataclass
from uuid import UUID

from mcp.server.auth.middleware.auth_context import (
    get_access_token
)

from mcp.server.mcpserver.exceptions import ToolError

from app.auth.permissions import (

    Scope,

    SUPPORTED_SCOPES,

    resolve_oauth_permissions

)


@dataclass(frozen=True)
class AuthenticatedUser:

    user_id: UUID

    scopes: frozenset[str]

    auth_type: str = "jwt"


def get_authenticated_user() -> AuthenticatedUser:

    access_token = get_access_token()

    if access_token is None:

        raise ToolError(
            "Authentication required"
        )

    if access_token.subject is None:

        raise ToolError(
            "Invalid user identity"
        )

    try:

        user_id = UUID(
            access_token.subject
        )

    except (ValueError, TypeError):

        raise ToolError(
            "Invalid user identity"
        )

    claims = access_token.claims or {}

    auth_type = claims.get(
        "auth_type"
    )

    raw_scopes = frozenset(
        access_token.scopes
    )

    if auth_type == "oauth":

        scopes = resolve_oauth_permissions(
            raw_scopes
        )

    elif auth_type == "jwt":

        scopes = frozenset(

            raw_scopes & SUPPORTED_SCOPES

        )

    else:

        raise ToolError(
            "Unsupported authentication type"
        )

    return AuthenticatedUser(

        user_id=user_id,

        scopes=scopes,

        auth_type=auth_type

    )


def require_scope(
    scope: Scope
) -> AuthenticatedUser:

    user = get_authenticated_user()

    if scope.value not in user.scopes:

        raise ToolError(

            f"Missing required permission: {scope.value}"

        )

    return user