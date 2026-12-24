from contextlib import asynccontextmanager

from mcp import ClientSession
from mcp.client.streamable_http import (
    streamablehttp_client
)

from genie.config import settings


@asynccontextmanager
async def get_mcp_session(access_token: str):

    headers = {
        "Authorization": f"Bearer {access_token}"
    }

    async with streamablehttp_client(
        url=settings.MCP_SERVER_URL,
        headers=headers
    ) as (read_stream, write_stream, _):

        async with ClientSession(
            read_stream,
            write_stream
        ) as session:

            await session.initialize()

            yield session