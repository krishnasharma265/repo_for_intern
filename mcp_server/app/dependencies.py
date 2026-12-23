from mcp.server.mcpserver import Context
from app.lifespan import AppContext
from app.clients.commerce_client import CommerceClient


def get_commerce_client(ctx: Context):

    return ctx.request_context.lifespan_context["commerce_client"]