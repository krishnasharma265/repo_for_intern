import json
import logging
import time

from jsonschema import ValidationError, validate
from mcp import ClientSession

from agent.cart import CART_MUTATION_TOOLS

from agent.state import ToolExecution


logger = logging.getLogger(__name__)




ALLOWED_TOOLS = {

    # Restaurant tools
    "search_restaurants",
    "get_restaurant",

    # Menu tools
    "get_restaurant_menu",
    "search_dishes",
    "get_dish",

    # Cart tools
    "get_cart",
    *CART_MUTATION_TOOLS,

    # Checkout preview
    "preview_checkout",

    # Order tracking
    "get_orders",
    "get_order",
    "get_order_status"
}




RESTRICTED_TOOLS = {
    "confirm_checkout",
    "place_order",
    "create_order",
    "cancel_order",
    "make_payment",
    "process_payment"
}


# Ensure restricted tools cannot appear in the allowlist.

ALLOWED_TOOLS -= RESTRICTED_TOOLS


REJECTIONS = {
    "Unsupported delivery city": "Select a supported delivery city in your profile before ordering.",
    "Restaurant is outside your delivery city": "Choose a restaurant in your saved city or update your delivery profile.",
    "Complete your delivery profile first": "Complete your delivery profile before checkout.",
    "Dish violates recorded diet": "This dish conflicts with your saved diet. Choose a compatible dish.",
    "Dish contains recorded allergens": "This dish contains a restricted allergen. Choose another dish.",
    "Dish allergen information is unavailable": "Allergen information is missing. Choose a different dish.",
    "Cart is empty": "Add items to your cart before checkout.",
    "Restaurant is currently unavailable": "This restaurant is unavailable. Choose an open restaurant.",
    "Cart contains items from another restaurant": "Review your existing cart before switching restaurants.",
    "Maximum quantity is 99": "Choose a quantity of 99 or less.",
    "Requested resource not found": "That item is unavailable. Check the current menu or cart.",
    "Invalid resource ID": "Check the item or order identifier.",
    "Invalid request parameters": "Check the requested item and quantity.",
    "Invalid filter parameters": "Check the search filters or item details.",
    "Request conflicts with current cart or order state; refresh and review": "Review your cart and delivery profile.",
}


def failure_reason(result, name):
    code = result.get("error", {}).get("code")
    if code in {"TOOL_PERMISSION_DENIED", "INVALID_TOOL_ARGUMENTS"}:
        return "rejected", "This action is not permitted or its details are invalid."
    for block in result.get("content", []):
        text = block.get("text", "").removeprefix(f"Error executing tool {name}: ")
        if text in REJECTIONS:
            return "rejected", REJECTIONS[text]
        if text in {"Authentication required", "Authentication failed", "Commerce authentication failed", "Permission denied"}:
            return "auth", "Sign in again or check your account permissions."
        if text in {"Invalid token exchange response", "Invalid Commerce access token", "Too many requests", "Commerce service unavailable", "Unable to obtain Commerce authorization"}:
            return "transient", "The service is temporarily unavailable. Please try again later."
    if name in CART_MUTATION_TOOLS:
        return "uncertain", "I couldn't confirm the cart change."
    return "transient", "I couldn't retrieve the requested information. Please try again later."


async def execute_tool(
    session: ClientSession,
    tool_call,
    available_tools: dict[str, dict]
) -> ToolExecution:

    start_time = time.perf_counter()

    tool_call_id = tool_call.id

    tool_name = tool_call.function.name

    arguments = {}

    result = {}

    success = False
    dispatched = False

    try:

        # 1. Reject restricted tools.

        if tool_name in RESTRICTED_TOOLS:

            raise PermissionError(
                "This operation requires explicit user approval"
            )

        # 2. Validate tool against the allowlist.

        if tool_name not in ALLOWED_TOOLS:

            raise PermissionError(
                f"Tool '{tool_name}' is not permitted"
            )

        # 3. Verify that the MCP server exposes the tool.

        if tool_name not in available_tools:

            raise PermissionError(
                f"Tool '{tool_name}' is not available"
            )

        # 4. Parse LLM-generated arguments.

        parsed_arguments = json.loads(
            tool_call.function.arguments or "{}"
        )

        if not isinstance(parsed_arguments, dict):

            raise ValueError(
                "Tool arguments must be a JSON object"
            )

        schema = available_tools[tool_name]
        # All registered Genie tools use fixed named parameters.
        if set(parsed_arguments) - schema.get("properties", {}).keys():
            raise ValueError("Unknown tool argument")
        validate(parsed_arguments, schema)
        arguments = parsed_arguments

        # 5. Execute the MCP tool.

        dispatched = True
        response = await session.call_tool(
            name=tool_name,
            arguments=arguments
        )

        # 6. Serialize the MCP response.

        result = response.model_dump(
            mode="json",
            by_alias=True,
            exclude_none=True
        )

        # 7. Determine execution status.

        success = not (
            result.get("isError", False)
            or result.get("is_error", False)
        )

    except PermissionError as e:

        result = {
            "error": {
                "code": "TOOL_PERMISSION_DENIED",
                "message": str(e)
            }
        }

        logger.warning(
            "Tool permission denied: %s",
            tool_name
        )

    except (ValueError, ValidationError):

        result = {
            "error": {
                "code": "TOOL_EXECUTION_FAILED" if dispatched else "INVALID_TOOL_ARGUMENTS",
                "message": (
                    "Arguments must match the tool schema"
                )
            }
        }

        logger.warning(
            "Invalid arguments for tool: %s",
            tool_name
        )

    except Exception as e:

        result = {
            "error": {
                "code": "TOOL_EXECUTION_FAILED",
                "message": "Unable to execute the requested tool"
            }
        }

        logger.warning(
            "Tool execution failed: %s | %s",
            tool_name,
            type(e).__name__
        )

    # 8. Calculate execution duration.

    duration_ms = round(
        (time.perf_counter() - start_time) * 1000,
        2
    )

    # 9. Return standardized execution result.

    return ToolExecution(
        tool_call_id=tool_call_id,
        tool_name=tool_name,
        arguments=arguments,
        result=result,
        success=success,
        failure=None if success else failure_reason(result, tool_name)[0],
        duration_ms=duration_ms
    )