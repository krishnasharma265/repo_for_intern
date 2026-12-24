import logging
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator
from dataclasses import dataclass
from mcp.server.mcpserver import MCPServer
from app.clients.commerce_client import CommerceClient



logger=logging.getLogger(__name__)

@dataclass
class AppContext:

    commerce_client:CommerceClient


@asynccontextmanager
async def lifespan(
    server:MCPServer
):
    commerce_client=CommerceClient()

    logger.info("Commerce Client initialized")

    try:
        yield AppContext(
            commerce_client=commerce_client
        )
    finally:
        await commerce_client.close()

        logger.info("Commerce Client closed")