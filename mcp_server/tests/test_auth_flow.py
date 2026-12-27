"""Run from the repository root with the existing .venv."""
import secrets
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import httpx
import jwt
import pytest
from fastapi import FastAPI
from mcp.server.auth.middleware.bearer_auth import BearerAuthBackend
from starlette.requests import HTTPConnection

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / name) for name in ("backend", "mcp_server", "genie")]

from app.auth.token_verifier import TwiggyTokenVerifier
from app.config import settings as mcp_settings
from routes import auth
from services.auth_service import create_access_token, decode_access_token, hash_password

settings = auth.settings


async def authenticate(token):
    connection = HTTPConnection({
        "type": "http",
        "headers": [(b"authorization", f"Bearer {token}".encode())],
    })
    return await BearerAuthBackend(TwiggyTokenVerifier()).authenticate(connection)


@pytest.mark.asyncio
async def test_login_and_delegation_preserve_identity():
    password = secrets.token_urlsafe()
    db = AsyncMock()
    api = FastAPI()
    api.include_router(auth.router)
    api.dependency_overrides[auth.get_db] = lambda: db
    transport = httpx.ASGITransport(app=api)
    users = {}
    tokens = []
    hashed = hash_password(password)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as commerce:
        for _ in range(2):
            uid = uuid4()
            user = SimpleNamespace(id=uid, is_active=True, name="Test", email=f"{uid}@example.com", password_hash=hashed)
            users[uid] = user
            db.execute.return_value = Mock(scalar_one_or_none=lambda: user)
            response = await commerce.post("/auth/login", json={"email": user.email, "password": password})
            ordinary = response.json()["access_token"]
            assert decode_access_token(ordinary)["sub"] == str(uid)
            assert await authenticate(ordinary) is None
            login = await commerce.post(
                "/auth/login?target=mcp", json={"email": user.email, "password": password}
            )
            assert login.status_code == 200
            tokens.append((uid, login.json()["access_token"]))

        db.get.side_effect = lambda model, key: users.get(key)
        for uid, token in tokens:
            _, principal = await authenticate(token)
            assert principal.access_token.subject == str(uid)
            delegated = await commerce.post(
                "/auth/token/exchange",
                headers={"X-MCP-Service-Secret": mcp_settings.MCP_SERVICE_SECRET},
                json={"subject_token": token, "scopes": ["profile:read"]},
            )
            access = delegated.json()["access_token"]
            assert decode_access_token(access)["scope"] == "profile:read"
            profile = await commerce.get("/auth/me", headers={"Authorization": f"Bearer {access}"})
            assert profile.json()["id"] == str(uid)


@pytest.mark.asyncio
@pytest.mark.parametrize("change", [
    {"exp": 1}, {"iss": "wrong"}, {"type": "refresh"}, {"scope": "unknown"},
    {"sub": "bad"}, {"aud": "wrong"}, {"scope": None}, {},
])
async def test_invalid_mcp_token(change):
    audience = settings.MCP_TOKEN_AUDIENCE
    token = create_access_token(uuid4(), audience=audience)
    payload = decode_access_token(token, audience=audience)
    key = settings.JWT_SECRET_KEY if change else secrets.token_urlsafe(48)
    invalid = jwt.encode(payload | change, key, algorithm=settings.JWT_ALGORITHM)
    assert await authenticate(invalid) is None


@pytest.mark.asyncio
async def test_delegation_cannot_expand_scopes():
    uid = uuid4()
    token = create_access_token(uid, audience=settings.MCP_TOKEN_AUDIENCE, scopes={"cart:read"})
    db = AsyncMock()
    db.get.return_value = SimpleNamespace(id=uid, is_active=True)
    with pytest.raises(auth.HTTPException) as error:
        await auth.exchange_mcp_token(token, ["profile:read"], mcp_settings.MCP_SERVICE_SECRET, db)
    assert error.value.status_code == 403


@pytest.mark.asyncio
async def test_discovery_uses_sdk_pagination():
    from mcp.types import ListToolsResult, Tool
    from mcp_client.adapter import get_llm_tools

    schema = {"type": "object"}
    session = AsyncMock()
    session.list_tools.side_effect = [
        ListToolsResult(tools=[], next_cursor="second"),
        ListToolsResult(tools=[Tool(name="whoami", input_schema=schema)]),
    ]
    tools = await get_llm_tools(session)
    assert session.list_tools.await_args.kwargs["params"].cursor == "second"
    assert tools[0]["function"]["parameters"] == schema


@pytest.mark.asyncio
async def test_genie_dispatches_cart_with_existing_token(monkeypatch):
    from contextlib import asynccontextmanager
    from agent import engine
    from mcp.types import CallToolResult, ListToolsResult, Tool

    session = AsyncMock()
    session.list_tools.return_value = ListToolsResult(
        tools=[Tool(name="get_cart", input_schema={"type": "object"})]
    )
    session.call_tool.return_value = CallToolResult(content=[], structured_content={
        "id": str(uuid4()), "user_id": str(uuid4()), "items": [], "version": 1,
        "total_items": 0, "subtotal": "0.00", "budget_exceeded": False,
    })
    bearer = secrets.token_urlsafe()

    @asynccontextmanager
    async def connect(token):
        assert secrets.compare_digest(token, bearer)
        yield session

    call = SimpleNamespace(id="cart", function=SimpleNamespace(name="get_cart", arguments="{}"))
    monkeypatch.setattr(engine, "get_mcp_session", connect)
    monkeypatch.setattr(engine, "generate_response", AsyncMock(side_effect=[
        SimpleNamespace(content=None, tool_calls=[call]),
        SimpleNamespace(content="Cart retrieved", tool_calls=[]),
    ]))
    state = await engine.run_agent("Show my current cart", bearer)
    assert state.status == "completed"
    assert state.tool_executions[0].success
    session.call_tool.assert_awaited_once_with(name="get_cart", arguments={})


@pytest.mark.asyncio
async def test_genie_mcp_transport(monkeypatch, caplog):
    from functools import partial

    import httpx2
    from agent import engine
    from app.server import app
    from app.tools import profile_tools, restaurant_tools
    from mcp_client import client

    # Exercise real MCP authentication and JSON-RPC, isolating Commerce and the LLM.
    key = secrets.token_hex(32)
    for config in (settings, mcp_settings):
        monkeypatch.setattr(config, "JWT_SECRET_KEY", key)
    monkeypatch.setattr(client.settings, "MCP_SERVER_URL", "http://localhost/mcp")
    factory = partial(httpx2.AsyncClient, transport=httpx2.ASGITransport(app=app))
    monkeypatch.setattr(client, "httpx2", SimpleNamespace(AsyncClient=factory))
    profile = AsyncMock(return_value={
        "city": "Mumbai", "delivery_city_supported": True, "diet": "veg",
        "budget": "200", "allergens": [],
    })
    monkeypatch.setattr(profile_tools, "commerce_get", profile)
    monkeypatch.setattr(restaurant_tools, "commerce_get", AsyncMock(return_value={
        "total": 0, "limit": 10, "offset": 0, "restaurants": [],
    }))
    uid = uuid4()
    token = create_access_token(uid, audience=settings.MCP_TOKEN_AUDIENCE)
    async with app.router.lifespan_context(app):
        async with client.get_mcp_session(token) as session:
            tools = await engine.get_llm_tools(session)
            assert "search_restaurants" in {tool["function"]["name"] for tool in tools}
            assert "Mumbai" in await engine.food_preferences(session)
            result = await session.call_tool("search_restaurants", arguments={"city": "Mumbai"})
            assert not result.is_error

        wrong = create_access_token(uid)
        state = await engine.run_agent("private test input", wrong)
        assert state.status == "failed" and state.error == "Agent execution failed"
        assert state.execution_id in caplog.text and "status=401" in caplog.text
        assert "MCPError" in caplog.text and "initialize" in caplog.text
        assert all(value not in caplog.text for value in (token, wrong, "private test input"))
