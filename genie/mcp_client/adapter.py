from mcp import ClientSession
from mcp.types import Tool, PaginatedRequestParams


def convert_mcp_tools(tools: list[Tool]) -> list[dict]:

    return [
        {
            "type": "function",
            "function": {
                "name": tool.name,
                "description": tool.description or "",
                "parameters": tool.input_schema
            }
        }

        for tool in tools
    ]


async def discover_tools(
    session: ClientSession
) -> list[Tool]:

    tools = []
    cursor = None

    while True:

        result = await session.list_tools(
            params=PaginatedRequestParams(
                cursor=cursor
            )
        )

        tools.extend(result.tools)

        cursor = result.next_cursor

        if not cursor:
            break

    return tools


async def get_llm_tools(
    session: ClientSession,
    allowed_tools: set[str] | None = None
) -> list[dict]:

    tools = await discover_tools(session)

    if allowed_tools is not None:

        tools = [
            tool for tool in tools
            if tool.name in allowed_tools
        ]

    return convert_mcp_tools(tools)