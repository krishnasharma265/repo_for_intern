import logging
from contextlib import asynccontextmanager

import httpx2
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from config import settings


logger = logging.getLogger(__name__)


def _log_endpoint(url: httpx2.URL) -> None:
    # Custom path segments and query strings may carry credentials.
    path = url.path if url.path in ("", "/", "/mcp", "/mcp/") else "/[redacted]"
    logger.info("MCP endpoint scheme=%s host=%s path=%s", url.scheme, url.host, path)


_log_endpoint(httpx2.URL(settings.MCP_SERVER_URL))


async def _log_http_failure(response: httpx2.Response) -> None:
    if response.is_error:
        request = response.request
        logger.warning(
            "MCP %s host=%s authorization_present=%s protocol=%s status=%d",
            request.method,
            request.url.host,
            "Authorization" in request.headers,
            request.headers.get("MCP-Protocol-Version", "unnegotiated"),
            response.status_code,
        )


@asynccontextmanager
async def get_mcp_session(access_token: str):

    access_token = access_token.strip()

    if not access_token:
        raise ValueError("Access token is required")

    headers = {
        "Authorization": f"Bearer {access_token}"
    }

    async with httpx2.AsyncClient(
        event_hooks={"response": [_log_http_failure]},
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
