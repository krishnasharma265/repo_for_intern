from mcp.server.auth.middleware.auth_context import (
    get_access_token
)

from mcp.server.mcpserver.exceptions import ToolError

from app.config import settings

from app.clients.commerce_client import CommerceClient

from app.auth.context import require_scope

from app.auth.permissions import Scope

from app.exceptions import (
    CommerceAPIError,
    CommerceConnectionError
)


async def get_commerce_access_token(
    client: CommerceClient,
    scope: Scope | tuple[Scope, ...]
) -> str:

    # Verify tool-level permission

    scopes = scope if isinstance(scope, tuple) else (scope,)
    for permission in scopes:
        require_scope(permission)

    # Retrieve original authenticated MCP token

    access_token = get_access_token()

    if access_token is None:

        raise ToolError(
            "Authentication required"
        )

    try:

        response = await client.post(
            endpoint="/auth/token/exchange",

            data={
                "subject_token": access_token.token,

                "scopes": [permission.value for permission in scopes]
            },

            extra_headers={
                "X-MCP-Service-Secret":
                    settings.MCP_SERVICE_SECRET
            }
        )

    except CommerceAPIError as e:

        if e.status_code == 401:

            raise ToolError(
                "Authentication failed"
            ) from e

        if e.status_code == 403:

            raise ToolError(
                "Permission denied"
            ) from e

        raise ToolError(
            "Unable to obtain Commerce authorization"
        ) from e

    except CommerceConnectionError as e:

        raise ToolError(
            "Commerce service unavailable"
        ) from e

    if not isinstance(response, dict):

        raise ToolError(
            "Invalid token exchange response"
        )

    token = response.get("access_token")

    if not isinstance(token, str) or not token:

        raise ToolError(
            "Invalid Commerce access token"
        )

    return token