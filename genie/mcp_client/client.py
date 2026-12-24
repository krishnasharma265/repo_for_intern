from contextlib import asynccontextmanager

import httpx

from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from config import settings


@asynccontextmanager
async def get_mcp_session(access_token: str):

    access_token = access_token.strip()

    if not access_token:
        raise ValueError("Access token is required")

    headers = {
        "Authorization": f"Bearer {access_token}"
    }

    async with httpx.AsyncClient(
        headers=headers,
        timeout=60.0
    ) as http_client:

        async with streamable_http_client(
            url=settings.MCP_SERVER_URL,
            http_client=http_client
        ) as (read_stream, write_stream):

            async with ClientSession(
                read_stream,
                write_stream
            ) as session:

                await session.initialize()

                yield session