from typing import Annotated, Literal
from uuid import UUID
from pydantic import Field
from mcp.server.mcpserver import MCPServer, Context
from app.lifespan import AppContext
from app.auth.permissions import Scope
from app.tools.common import commerce_get, commerce_request, encode_id

def register_checkout_tools(mcp: MCPServer):
    @mcp.tool()
    async def preview_checkout(ctx: Context[AppContext]):
        """Preview checkout totals, address and confirmation requirements. Does not approve or place an order. Show the preview to the user."""
        return await commerce_get(ctx, "/cart/checkout", Scope.CHECKOUT_PREPARE)
