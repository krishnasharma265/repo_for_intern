def convert_mcp_tools(mcp_tools):

    return [
        {
            "type": "function",
            "function": {
                "name": tool.name,
                "description": tool.description or "",
                "parameters": tool.inputSchema
            }
        }

        for tool in mcp_tools
    ]


async def discover_tools(session):

    tools = []
    cursor = None

    while True:

        result = await session.list_tools(
            cursor=cursor
        )

        tools.extend(result.tools)

        cursor = result.nextCursor

        if not cursor:
            break

    return convert_mcp_tools(tools)