import json
import time
import logging
from mcp import ClientSession
from agent.state import ToolExecution

logger=logging.getLogger(__name__)

ALLOWED_TOOLS={
    "search_restaurants",
    "list_restaurants",
    "get_restaurant",
    "get_menu",
    "search_menu",
    "get_menu_item",
    "get_cart",
    "add_to_cart",
    "update_cart",
    "remove_from_cart",
    "get_orders",
    "get_order",
    "get_order_status"
}

async def execute_tool(
    session:ClientSession,
    tool_call,
    available_tools: set[str]
):
    start_time=time.perf_counter()

    tool_name=tool_call.function.name

    arguments={}

    try:
        arguments=json.loads(tool_call.function.arguments)

        if not isinstance(arguments, dict):

            arguments = {}

            raise ValueError(
                "Tool arguments must be a JSON object"
            )

        if tool_name not in available_tools:

            raise ValueError(
                f"Unknown tool: {tool_name}"
            )

        if tool_name not in ALLOWED_TOOLS:

            raise PermissionError(
                "Tool execution is not permitted"
            )

        response=await session.call_tool(
            name=tool_name,
            arguments=arguments
        )

        result=response.model_dump(
            mode="json",
            by_alias=True,
            exclude_none=True
        )

        success=not result.get(
            "isError",
            result.get("is_error",False)

        )


    except (ValueError, PermissionError) as e:

        success = False

        result = {
            "success": False,
            "error": str(e)
        }

    except Exception as e:

        logger.warning(
            "Tool %s failed: %s",
            tool_name,
            type(e).__name__
        )

        success = False

        result = {
            "success": False,
            "error": "MCP tool execution failed"
        }

    duration_ms = round(
        (time.perf_counter() - start_time) * 1000,
        2
    )

    return ToolExecution(
        tool_call_id=tool_call.id,
        tool_name=tool_name,
        arguments=arguments,
        result=result,
        success=success,
        duration_ms=duration_ms
    )