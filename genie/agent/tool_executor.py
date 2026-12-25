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
                "code": "INVALID_TOOL_ARGUMENTS",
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
        duration_ms=duration_ms
    )