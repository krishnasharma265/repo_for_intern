import json
from agent.events import emit_event, EventCallback
from agent.state import ToolExecution
from schemas.cart import CartResponse

CART_MUTATION_TOOLS = {"add_cart_item", "update_cart_item", "remove_cart_item", "clear_cart"}


async def handle_cart_event(execution: ToolExecution, on_event: EventCallback | None):
    if execution.tool_name not in CART_MUTATION_TOOLS | {"get_cart"}:
        return
    if not execution.success:
        return
    result = execution.result
    candidates = [result.get("structuredContent"), result.get("structured_content")]
    for block in result.get("content", []):
        if block.get("type") == "text":
            try:
                candidates.append(json.loads(block["text"]))
            except (ValueError, KeyError):
                continue
    for candidate in candidates:
        try:
            cart = CartResponse.model_validate(candidate)
        except ValueError:
            continue
        await emit_event(on_event, "cart.updated", cart.model_dump(mode="json"))
        return
    await emit_event(on_event, "cart.refresh_required", {"source": execution.tool_name})
