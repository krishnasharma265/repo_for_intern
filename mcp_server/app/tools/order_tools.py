from app.schemas.outputs import Order, Tracking



    
  
from typing import Annotated, Literal
from uuid import UUID
from pydantic import Field
from mcp.server.mcpserver import MCPServer, Context
from app.lifespan import AppContext
from app.auth.permissions import Scope
from app.tools.common import commerce_get, commerce_request, encode_id

OrderStatus = Literal["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]

def register_order_tools(mcp: MCPServer):
    @mcp.tool()
    async def place_order(ctx: Context[AppContext], confirmation_id: UUID) -> Order:
        """Call only after the user explicitly approves on Twiggy and supplies the unexpired confirmation ID. Never use a snapshot hash or invent an ID. Do not retry placement. Check get_orders if the outcome is uncertain."""
        return await commerce_request(ctx, "/orders", Scope.ORDERS_CREATE, method="POST", data={"confirmation_id": str(confirmation_id)})

    @mcp.tool()
    async def get_orders(ctx: Context[AppContext], status: OrderStatus | None = None, limit: Annotated[int, Field(ge=1, le=100)] = 10, offset: Annotated[int, Field(ge=0)] = 0):
        """List the authenticated user's orders, optionally filtered by status."""
        return await commerce_get(ctx, "/orders", Scope.ORDERS_READ, {"status": status, "limit": limit, "offset": offset})

    @mcp.tool()
    async def get_order(ctx: Context[AppContext], order_id: UUID):
        """Get details of an order belonging to the authenticated user."""
        return await commerce_get(ctx, f"/orders/{order_id}", Scope.ORDERS_READ)

    @mcp.tool()
    @mcp.tool(name="track_order")
    async def get_order_status(ctx: Context[AppContext], order_id: UUID) -> Tracking:
        """Track order status, ETA and status history."""
        return await commerce_get(ctx, f"/orders/{order_id}/status", Scope.ORDERS_READ)


    @mcp.tool()
    async def cancel_order(ctx: Context[AppContext], order_id: UUID) -> Order:
        """Cancel an eligible order only when explicitly requested by the user."""
        return await commerce_request(ctx, f"/orders/{order_id}/cancel", Scope.ORDERS_CANCEL, method="POST")
