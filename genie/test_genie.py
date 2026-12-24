import asyncio
import json
import getpass

from mcp_client.client import get_mcp_session

from mcp_client.adapter import (
    discover_tools,
    convert_mcp_tools
)


async def main():

    token = getpass.getpass(
        "Enter MCP access token: "
    ).strip()

    if not token:
        print("MCP access token is required")
        return

    async with get_mcp_session(token) as session:

        print("\nMCP connection successful")

        tools = await discover_tools(session)

        print(f"\nDiscovered {len(tools)} tools")

        for index, tool in enumerate(tools, start=1):

            print(f"{index}. {tool.name}")

        llm_tools = convert_mcp_tools(tools)

        print("\nLLM-compatible schemas:")

        print(json.dumps(llm_tools, indent=4))

        available_tools = {
            tool.name for tool in tools
        }

        if "get_cart" in available_tools:

            result = await session.call_tool(
                name="get_cart",
                arguments={}
            )

            print("\nCart result:")

            print(result.model_dump_json(indent=4))


if __name__ == "__main__":

    asyncio.run(main())