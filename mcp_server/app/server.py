from urllib.parse import urlsplit
import asyncio
import logging

from mcp.server.mcpserver import MCPServer, Context
from mcp.server.transport_security import TransportSecuritySettings
from app.config import settings
from app.dependencies import get_commerce_client
from app.lifespan import lifespan, AppContext
from app.auth.token_verifier import TwiggyTokenVerifier
from app.auth.context import get_authenticated_user
from app.auth.settings import build_auth_settings
from app.auth.token_exchange import get_commerce_access_token
from app.auth.permissions import Scope
from app.tools import register_all_tools

logger = logging.getLogger(__name__)
token_verifier = TwiggyTokenVerifier()
resource_url = urlsplit(str(settings.OAUTH_RESOURCE_URL))
allowed_hosts = ['127.0.0.1', '127.0.0.1:*', 'localhost', 'localhost:*']
allowed_origins = ['http://127.0.0.1:*', 'http://localhost:*', 'https://claude.ai']
internal_url = urlsplit(str(settings.MCP_SERVER_URL))
if internal_url.hostname:
    allowed_hosts.append(internal_url.netloc)
if resource_url.hostname:
    allowed_hosts.append(resource_url.netloc)
    allowed_origins.append(f'{resource_url.scheme}://{resource_url.netloc}')
transport_security = TransportSecuritySettings(
    enable_dns_rebinding_protection=True,
    allowed_hosts=allowed_hosts,
    allowed_origins=allowed_origins,
)
mcp = MCPServer(
    name=settings.MCP_SERVER_NAME,
    lifespan=lifespan,
    token_verifier=token_verifier,
    auth=build_auth_settings(),
)
register_all_tools(mcp)

@mcp.tool()
async def health_check():
    """Check whether the Twiggy MCP server is healthy."""
    return {'status': 'healthy', 'service': settings.MCP_SERVER_NAME}

@mcp.tool()
async def commerce_health_check(ctx: Context[AppContext]):
    """Check connectivity to the Twiggy Commerce API."""
    return await get_commerce_client(ctx).get('/health')

@mcp.tool()
async def whoami():
    """Retrieve the authenticated Twiggy user identity."""
    user = get_authenticated_user()
    return {'user_id': str(user.user_id), 'auth_type': user.auth_type,
            'scopes': sorted(user.scopes)}

@mcp.tool()
async def commerce_whoami(ctx: Context[AppContext]):
    """Retrieve the authenticated user's Commerce profile."""
    client = get_commerce_client(ctx)
    token = await get_commerce_access_token(client=client, scope=Scope.PROFILE_READ)
    return await client.get(endpoint='/auth/me', token=token)

# Export a stateless ASGI application for Vercel.
if __name__ != "__main__":
    app = mcp.streamable_http_app(
        streamable_http_path='/mcp',
        json_response=True,
        stateless_http=True,
        transport_security=transport_security,
    )

async def main() -> None:
    logger.info('Starting Twiggy MCP Server')
    try:
        await mcp.run_streamable_http_async(
            host=settings.MCP_HOST,
            port=settings.MCP_PORT,
            transport_security=transport_security,
        )
    finally:
        await token_verifier.close()
        logger.info('OAuth authentication resources closed')

if __name__ == '__main__':
    asyncio.run(main())
