from typing import Annotated, Literal
from uuid import UUID
from pydantic import Field
from mcp.server.mcpserver import MCPServer, Context
from app.lifespan import AppContext
from app.auth.permissions import Scope
from app.tools.common import commerce_get, commerce_request, encode_id

def register_profile_tools(mcp: MCPServer):
    @mcp.tool()
    async def get_user_profile(ctx: Context[AppContext]):
        """Read the user's saved dietary preferences, allergens, budget and delivery location when needed for their request."""
        return await commerce_get(ctx, "/users/me/profile", Scope.PROFILE_READ)
