from mcp.server.mcpserver import MCPServer,Context
from app.config import settings
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
from dataclasses import dataclass
from app.dependencies import get_commerce_client
from app.lifespan import lifespan,AppContext
from app.auth.token_verifier import TwiggyTokenVerifier
from app.auth.context import get_authenticated_user
from app.auth.permissions import SUPPORTED_SCOPES
from mcp.server.auth.settings import AuthSettings
from pydantic import AnyHttpUrl
from app.auth.token_exchange import (
    get_commerce_access_token
)

from app.auth.permissions import Scope
from app.tools import register_all_tools



mcp= MCPServer(
    name=settings.MCP_SERVER_NAME,
    lifespan=lifespan,
    token_verifier=TwiggyTokenVerifier(),
    auth=AuthSettings(
        issuer_url=AnyHttpUrl(settings.AUTH_SERVER_URL),
        resource_server_url=AnyHttpUrl(settings.MCP_SERVER_URL),
        required_scopes=[],
        scopes_supported=sorted(SUPPORTED_SCOPES),
        validate_token_resource=False
    )
)

register_all_tools(mcp)

@mcp.tool()
async def health_check():

    return {
        "status": "healthy",
        "service": settings.MCP_SERVER_NAME
    }

@mcp.tool()
async def commerce_health_check(
    ctx:Context[AppContext]
):

    client=get_commerce_client(ctx)
    
    return await client.get("/health")


@mcp.tool()
async def whoami():
    
    user = get_authenticated_user()

    return {
        "user_id": str(user.user_id),
        "scopes": sorted(user.scopes)
    }


@mcp.tool()
async def commerce_whoami(
    ctx: Context[AppContext]
):
    """Retrieve the authenticated user's Commerce profile."""

    client = get_commerce_client(ctx)

    token = await get_commerce_access_token(
        client=client,
        scope=Scope.PROFILE_READ
    )

    return await client.get(
        endpoint="/auth/me",
        token=token
    )

    
if __name__ == "__main__":
    mcp.run(transport="streamable-http",
    host=settings.MCP_HOST,
    port=settings.MCP_PORT,
    
    )

    