from mcp.server.mcpserver import MCPServer,Context
from app.config import settings
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
from dataclasses import dataclass
from app.dependencies import get_commerce_client
from app.lifespan import lifespan,AppContext


mcp= MCPServer(
    name=settings.MCP_SERVER_NAME
)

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

if __name__ == "__main__":
    mcp.run(transport="streamable-http",
    host=settings.MCP_HOST,
    port=settings.MCP_PORT,
    
    )

    