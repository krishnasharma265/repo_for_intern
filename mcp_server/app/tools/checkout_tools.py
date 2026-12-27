from mcp.server.mcpserver import MCPServer, Context

from app.auth.permissions import Scope
from app.config import settings
from app.lifespan import AppContext
from app.tools.common import commerce_get, commerce_request
from app.schemas.outputs import PendingPreview


def register_checkout_tools(mcp: MCPServer):
    @mcp.tool()
    async def preview_order(ctx: Context[AppContext]) -> PendingPreview:
        """Create a pending ID. Show approval_url and wait for explicit browser approval before placement."""
        preview = await commerce_request(ctx, "/cart/preview", Scope.CHECKOUT_PREPARE, method="POST")
        approval_ref = preview.pop("approval_ref")
        return {
            **preview,
            "approval_url": (
                f"{settings.CHECKOUT_PUBLIC_BASE_URL}approve/{preview['snapshot_hash']}"
                f"/{approval_ref}"
            ),
            "next_steps": "Ask the customer to review and confirm at approval_url. "
                          "Wait for their confirmation before calling place_order once with this ID.",
        }

    async def preview_checkout(ctx: Context[AppContext]):
        """Preview only. Use the built-in Twiggy review when available. External assistants must show
        approval_url to the customer. A snapshot hash is not a confirmation ID.
        The customer must sign in and explicitly confirm on Twiggy. Wait for the customer to
        supply the resulting confirmation ID before calling place_order. Never approve for them.
        """
        preview = await commerce_get(ctx, "/cart/checkout", Scope.CHECKOUT_PREPARE)
        return {
            **preview,
            "approval_url": f"{settings.CHECKOUT_PUBLIC_BASE_URL}approve/{preview['snapshot_hash']}",
            "next_steps": (
                "Use the built-in checkout card in Genie. External assistants must show the approval "
                "URL to the customer. They must sign in to Twiggy, review "
                "the order and click Confirm Order. Only call place_order after they provide "
                "the confirmation ID from that page. The snapshot hash is not an approval."
            ),
        }

    mcp.tool()(preview_checkout)
    mcp.tool(name="order_preview")(preview_checkout)
