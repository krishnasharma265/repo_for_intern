import json
from agent.events import emit_event, EventCallback
from agent.state import ToolExecution
from schemas.cart import CartResponse

CART_MUTATION_TOOLS = {"add_cart_item", "update_cart_item", "remove_cart_item", "clear_cart"}


def snapshot(result):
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
        if cart.total_items == sum(i.quantity for i in cart.items) and cart.subtotal == sum(i.total_price for i in cart.items):
            return cart
    return None


async def handle_cart_event(execution: ToolExecution, on_event: EventCallback | None):
    if execution.tool_name not in CART_MUTATION_TOOLS | {"get_cart"}:
        return
    cart = snapshot(execution.result) if execution.success else None
    if execution.tool_name == "get_cart" and not execution.success:
        return
    update = {
        "source": execution.tool_name,
        "success": execution.success,
        "refresh_required": cart is None,
    }
    if execution.failure:
        update["outcome"] = "uncertain" if execution.failure == "uncertain" else "rejected"
    if cart:
        update["cart"] = cart.model_dump(mode="json")
    await emit_event(on_event, "cart.updated", update)


async def reconcile(session, execution, before, on_event):
    """Read once. Never infer that a particular write committed from a snapshot."""
    try:
        response = await session.call_tool(name="get_cart", arguments={})
        result = response.model_dump(mode="json", by_alias=True, exclude_none=True)
        current = None if response.is_error else snapshot(result)
    except Exception:
        current = None
    if current is None:
        return "Reopen the cart and verify its contents before requesting another change."
    if before and (before.id != current.id or before.user_id != current.user_id
                   or before.version > current.version):
        return "The cart changed unexpectedly. Check it before requesting another change."
    await emit_event(on_event, "cart.updated", {
        "source": "get_cart", "success": True, "refresh_required": False,
        "cart": current.model_dump(mode="json"),
    })
    dish = execution.arguments.get("dish_id")
    def quantity(cart):
        return sum(item.quantity for item in cart.items if item.dish_id == dish)
    if execution.tool_name == "clear_cart":
        detail = f"The cart now contains {current.total_items} items."
        matches = current.total_items == 0
    else:
        actual = quantity(current)
        detail = f"The current quantity for this dish is {actual}."
        target = execution.arguments.get("quantity", 0)
        if execution.tool_name == "add_cart_item":
            target = quantity(before) + execution.arguments.get("quantity", 1) if before else None
        matches = actual == target if target is not None else None
    if matches is not None:
        detail += (" The cart matches your request." if matches
                   else " The cart does not currently match your request.")
    return detail + " Review the cart before requesting another change."
