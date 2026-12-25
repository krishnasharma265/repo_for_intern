import json

from schemas.cart import CartResponse


CART_READ_TOOLS = {
    "get_cart"
}


CART_MUTATION_TOOLS = {
    "add_cart_item",
    "update_cart_item",
    "remove_cart_item",
    "clear_cart"
}


CART_RESPONSE_TOOLS = (
    CART_READ_TOOLS
    | CART_MUTATION_TOOLS
)


def extract_cart_response(
    result: dict
) -> CartResponse:

    structured = (
        result.get("structuredContent")
        or result.get("structured_content")
    )

    if isinstance(structured, dict):

        try:

            return CartResponse.model_validate(
                structured
            )

        except ValueError:

            pass

    for block in result.get("content", []):

        if not isinstance(block, dict):

            continue

        if block.get("type") != "text":

            continue

        try:

            data = json.loads(
                block["text"]
            )

            return CartResponse.model_validate(
                data
            )

        except (ValueError, KeyError, TypeError):

            continue

    raise ValueError(
        "Invalid cart response from MCP server"
    )

import logging

from agent.events import (
    EventCallback,
    emit_event
)

from agent.state import ToolExecution


logger = logging.getLogger(__name__)


async def handle_cart_event(
    execution: ToolExecution,
    on_event: EventCallback | None = None
):

    if on_event is None:

        return

    tool_name = execution.tool_name

    if tool_name not in CART_RESPONSE_TOOLS:

        return

    if not execution.success:

        if tool_name in CART_MUTATION_TOOLS:

            await emit_event(
                on_event,
                "cart.updated",
                {
                    "source": tool_name,
                    "success": False,
                    "refresh_required": True
                }
            )

        return

    try:

        cart = extract_cart_response(
            execution.result
        )

    except ValueError:

        logger.warning(
            "Unable to extract cart from tool: %s",
            tool_name
        )

        await emit_event(
            on_event,
            "cart.updated",
            {
                "source": tool_name,
                "success": True,
                "refresh_required": True
            }
        )

        return

    await emit_event(
        on_event,
        "cart.updated",
        {
            "source": tool_name,
            "success": True,
            "refresh_required": False,
            "cart": cart.model_dump(
                mode="json"
            )
        }
    )