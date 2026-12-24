from mcp.server.mcpserver import MCPServer

from app.tools.restaurant_tools import (
    register_restaurant_tools
)

from app.tools.dish_tools import (
    register_dish_tools
)


def register_all_tools(mcp: MCPServer):

    register_restaurant_tools(mcp)

    register_dish_tools(mcp)