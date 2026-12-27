import logging

import httpx2
import pytest
from pydantic import ValidationError

from config import GenieSettings
from mcp_client.client import _log_endpoint


@pytest.mark.parametrize("value", [
    "", "  ", "/mcp", "example.org/mcp", "//example.org/mcp", "ftp://example.org",
    "https://", "https:///mcp", "https://bad host/mcp", "http://example.org/m cp",
    "https://bad..host", "https://_", "https://example.org/mcp%zz", "http://-bad.org", "https://example.org:65536",
    "http://example.org:wrong", "https://https://example.org/mcp",
    "https://user:private@example.org/mcp", "https://example.org/mcp#private",
    '"https://example.org/mcp', "https://example.org/mcp'", "https://bad\\host/mcp",
    "https://999.1.1.1/mcp", "https://[broken/mcp", "https://example.org/m\ncp",
])
def test_invalid_endpoint(monkeypatch, value):
    monkeypatch.setenv("MCP_SERVER_URL", value)
    with pytest.raises(ValidationError) as raised:
        GenieSettings()
    assert "MCP_SERVER_URL" in str(raised.value)
    assert "private" not in str(raised.value)


@pytest.mark.parametrize("url", [
    "http://mcp_server:8001/mcp", "http://localhost:8001/mcp",
    "http://127.0.0.1:8001/mcp", "http://[::1]:8001/mcp",
    "https://repo-for-intern-ulv5.vercel.app/mcp",
])
def test_valid_endpoint(monkeypatch, url):
    for value in (url, f' "{url}"\n', f"'{url}'", f" {url} "):
        monkeypatch.setenv("MCP_SERVER_URL", value)
        assert GenieSettings().MCP_SERVER_URL == url


def test_endpoint_diagnostics(caplog):
    with caplog.at_level(logging.INFO):
        _log_endpoint(httpx2.URL("https://example.org/mcp?key=private"))
        _log_endpoint(httpx2.URL("https://example.org/private"))
    assert "scheme=https host=example.org path=/mcp" in caplog.text
    assert "private" not in caplog.text


@pytest.mark.asyncio
@pytest.mark.parametrize("url,expected", [
    ("example.org/mcp", "missing an 'http://' or 'https://' protocol"),
    ("ftp://example.org/mcp", "unsupported protocol 'ftp://'"),
])
async def test_nested_transport_error(url, expected):
    from agent.engine import _safe_traceback

    async with httpx2.AsyncClient(trust_env=False) as client:
        with pytest.raises(httpx2.UnsupportedProtocol) as raised:
            await client.post(url)
    group = ExceptionGroup("private", [
        raised.value, httpx2.UnsupportedProtocol("private"),
    ])
    trace = _safe_traceback(group)
    assert expected in trace
    assert "private" not in trace
