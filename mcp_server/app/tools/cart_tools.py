from app.schemas.outputs import Cart
from typing import Annotated, Literal
from uuid import UUID
from pydantic import Field
from mcp.server.mcpserver import MCPServer, Context
from app.lifespan import AppContext
from app.auth.permissions import Scope
from app.tools.common import commerce_get, commerce_request, encode_id

Quantity = Annotated[int, Field(ge=1, le=99)]

def register_cart_tools(mcp: MCPServer):
    @mcp.tool()
    @mcp.tool(name="view_cart")
    async def get_cart(ctx: Context[AppContext]) -> Cart:
        """Read the authenticated user's current cart and totals."""
        return await commerce_get(ctx, "/cart", Scope.CART_READ)

    @mcp.tool()
    @mcp.tool(name="add_to_cart")
    async def add_cart_item(ctx: Context[AppContext], dish_id: str, quantity: Quantity = 1) -> Cart:
        """Add a dish from search results when the user requests it. Do not retry blindly."""
        return await commerce_request(ctx, "/cart/items", Scope.CART_WRITE, method="POST", data={"dish_id": dish_id, "quantity": quantity})

    @mcp.tool()
    async def update_cart_item(ctx: Context[AppContext], dish_id: str, quantity: Quantity):
        """Set the absolute quantity of an existing cart dish (not an increment)."""
        return await commerce_request(ctx, f"/cart/items/{encode_id(dish_id)}", Scope.CART_WRITE, method="PATCH", data={"quantity": quantity})

    @mcp.tool()
    async def remove_cart_item(ctx: Context[AppContext], dish_id: str):
        """Remove a dish from the cart when requested by the user."""
        return await commerce_request(ctx, f"/cart/items/{encode_id(dish_id)}", Scope.CART_WRITE, method="DELETE")

    @mcp.tool()
    async def clear_cart(ctx: Context[AppContext]):
        """Empty the entire cart only when the user explicitly requests it."""
        return await commerce_request(ctx, "/cart", Scope.CART_WRITE, method="DELETE")
