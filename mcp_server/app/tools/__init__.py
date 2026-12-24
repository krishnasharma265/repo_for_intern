from mcp.server.mcpserver import MCPServer
from app.tools.restaurant_tools import register_restaurant_tools
from app.tools.dish_tools import register_dish_tools
from app.tools.cart_tools import register_cart_tools
from app.tools.checkout_tools import register_checkout_tools
from app.tools.order_tools import register_order_tools
from app.tools.profile_tools import register_profile_tools

def register_all_tools(mcp: MCPServer):
    register_restaurant_tools(mcp)
    register_dish_tools(mcp)
    register_cart_tools(mcp)
    register_checkout_tools(mcp)
    register_order_tools(mcp)
    register_profile_tools(mcp)
