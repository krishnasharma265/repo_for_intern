from dataclasses import dataclass
from uuid import UUID

from mcp.server.auth.middleware.auth_context import (
    get_access_token
)

from mcp.server.mcpserver.exceptions import ToolError

from app.auth.permissions import Scope


@dataclass(frozen=True)
class AuthenticatedUser:

    user_id: UUID

    scopes: frozenset[str]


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

    except ValueError:

        raise ToolError(
            "Invalid user identity"
        )

    return AuthenticatedUser(
        user_id=user_id,

        scopes=frozenset(
            access_token.scopes
        )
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