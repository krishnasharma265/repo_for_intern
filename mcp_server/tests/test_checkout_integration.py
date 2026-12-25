"""Opt-in PostgreSQL workflow with real loopback Commerce and MCP, mocked Groq."""

import asyncio
import json
import os
import secrets
import socket
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest
import uvicorn
from sqlalchemy import update

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / name) for name in ("backend", "mcp_server", "genie")]

pytestmark = pytest.mark.skipif(
    os.getenv("TWIGGY_TEST_DB") != "1", reason="requires isolated migrated twiggy_test"
)


@asynccontextmanager
async def serve(app):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(app, access_log=False, log_level="error"))
        task = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            async with asyncio.timeout(10):
                while not server.started:
                    if task.done():
                        await task
                        pytest.fail("Test server failed to start")
                    await asyncio.sleep(0.01)
            yield f"http://127.0.0.1:{listener.getsockname()[1]}"
        finally:
            server.should_exit = True
            await task


@pytest.mark.asyncio
async def test_checkout_workflow(monkeypatch):
    from database.database import engine, SessionLocal
    from models import Restaurant, Dish, OrderConfirmation, ConfirmationStatus
    from main import app
    from fastapi import FastAPI
    from routes.chat import router
    from app.server import mcp, settings
    from agent import engine as agent
    from config import settings as genie
    from mcp_client.client import get_mcp_session

    assert os.environ.get("PYTHON_DOTENV_DISABLED") == "1"
    assert engine.url.database == "twiggy_test"
    assert engine.url.query.get("host", "").startswith("/tmp/twiggy-test.")
    rid, did = (uuid4().hex[:9] for _ in range(2))
    async with SessionLocal() as db:
        db.add(Restaurant(id=rid, name=rid, city="Pune", cuisine="Indian",
                          description="Test", lat=18, lng=73, rating=4,
                          open_hours="Always", is_open=True, price_band=1))
        await db.flush()
        db.add(Dish(id=did, restaurant_id=rid, name="Test dish", veg_type="veg",
                    spice_level=1, price=1100, prep_minutes=10, rating=4))
        await db.commit()

    try:
        async with serve(app) as url, httpx.AsyncClient(base_url=url, trust_env=False) as client:
            monkeypatch.setattr(settings, "COMMERCE_API_URL", url)
            monkeypatch.setattr(genie, "COMMERCE_API_URL", url)

            async def request(method, path, token=None, body=None, expected=200):
                headers = {"Authorization": f"Bearer {token}"} if token else {}
                response = await client.request(method, path, headers=headers, json=body)
                assert response.status_code == expected, (method, path, response.status_code)
                return response.json()

            async def login():
                data = dict(email=f"{uuid4()}@example.com", password=secrets.token_urlsafe())
                await request("POST", "/auth/register", body=dict(data, name="Test"), expected=201)
                return [(await request("POST", f"/auth/login?target={target}",
                                       body=data))["access_token"] for target in ("commerce", "mcp")]

            user, bearer = await login()
            other, other_mcp = await login()
            for bad in ("invalid", bearer):
                await request("GET", "/cart", bad, expected=401)
            await request("GET", "/genie/sessions/", user, expected=401)
            session = await request("POST", "/genie/sessions/", bearer, {})
            await request("GET", f"/genie/sessions/{session['id']}/history", other_mcp, expected=404)
            await request("POST", "/users/me/profile", user,
                          dict(city="Pune", address="Test", latitude=18, longitude=73), 201)

            async with serve(mcp.streamable_http_app()) as server:
                monkeypatch.setattr(genie, "MCP_SERVER_URL", server + "/mcp")
                async with get_mcp_session(bearer) as connection:
                    async def tool(name, **args):
                        result = await connection.call_tool(name=name, arguments=args)
                        assert not result.is_error, name
                        return json.loads(result.content[0].text)

                    assert (await tool("search_restaurants", query=rid))["restaurants"][0]["id"] == rid
                    assert (await tool("get_restaurant_menu", restaurant_id=rid))["dishes"][0]["id"] == did
                    assert (await tool("add_cart_item", dish_id=did))["total_items"] == 1
                    assert (await tool("update_cart_item", dish_id=did, quantity=2))["total_items"] == 2
                    assert (await tool("get_cart"))["total_items"] == 2
                    assert (await tool("remove_cart_item", dish_id=did))["total_items"] == 0
                    await tool("add_cart_item", dish_id=did)
                    assert (await tool("clear_cart"))["items"] == []

                # Exercise the real SDK result envelope through Genie's event extractors.
                events = []
                calls = iter([("add_cart_item", {"dish_id": did, "quantity": 2}),
                              ("preview_checkout", {}), None])

                async def model(messages, tools, on_text):
                    call = next(calls)
                    if call is None:
                        await on_text("Review")
                        return SimpleNamespace(content="Review", tool_calls=[])
                    fn = SimpleNamespace(name=call[0], arguments=json.dumps(call[1]))
                    return SimpleNamespace(content=None, tool_calls=[SimpleNamespace(id=call[0], function=fn)])

                monkeypatch.setattr(agent, "generate_streaming_response", model)
                genie_app = FastAPI()
                genie_app.include_router(router)
                async with serve(genie_app) as genie_url:
                    body = {"message": "Prepare checkout", "session_id": session["id"]}
                    stream_url = genie_url + "/chat/stream"
                    await request("POST", stream_url, user, body, 401)
                    await request("POST", stream_url, other_mcp, body, 404)
                    response = await client.post(stream_url, json=body,
                                                 headers={"Authorization": f"Bearer {bearer}"})
                    assert response.status_code == 200
                    for frame in response.text.strip().split("\n\n"):
                        if frame.startswith(":"):
                            continue
                        event, payload = frame.splitlines()
                        events.append((event[7:], json.loads(payload[6:])))
                assert dict(events)["cart.updated"]["cart"]["total_items"] == 2
                assert dict(events)["checkout.prepared"]["requires_confirmation"] is True
                assert dict(events)["agent.completed"]["memory_saved"] is True
                assert [name for name, _ in events] == [
                    "session.ready", "agent.started", "agent.thinking", "response.intermediate",
                    "tool.started", "checkout.invalidated", "tool.completed", "cart.updated",
                    "agent.thinking", "response.intermediate", "tool.started", "tool.completed",
                    "checkout.prepared", "agent.thinking", "response.delta", "response.completed",
                    "memory.saved", "agent.completed",
                ]
                history = await request("GET", f"/genie/sessions/{session['id']}/history", bearer)
                assert history["messages"][-1]["content"] == "Review"

            async def approval():
                preview = await request("GET", "/cart/checkout", user)
                return dict(cart_version=preview["cart_version"], snapshot_hash=preview["snapshot_hash"],
                            approved_amount=preview["total_amount"], confirmed=True, extra_confirmation=True)

            data = await approval()
            for changes, code in [({"confirmed": False}, 400), ({"extra_confirmation": False}, 409),
                                  ({"approved_amount": "1"}, 409), ({"snapshot_hash": "0"*64}, 409)]:
                await request("POST", "/cart/confirm", user, data | changes, code)
            await request("POST", "/orders", user, {}, 422)
            await request("POST", "/orders", user, {"confirmation_id": str(uuid4())}, 404)

            async def confirm():
                result = await request("POST", "/cart/confirm", user, await approval())
                return {"confirmation_id": result["confirmation_id"]}

            stale = await confirm()
            await request("PATCH", f"/cart/items/{did}", user, {"quantity": 1})
            await request("POST", "/cart/confirm", user, data, 409)
            await request("POST", "/orders", user, stale, 409)
            expired = await confirm()
            async with SessionLocal() as db:
                await db.execute(update(OrderConfirmation).where(
                    OrderConfirmation.id == expired["confirmation_id"]
                ).values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
                await db.commit()
            await request("POST", "/orders", user, expired, 409)
            pending = await confirm()
            async with SessionLocal() as db:
                row = await db.get(OrderConfirmation, pending["confirmation_id"])
                row.status = ConfirmationStatus.PENDING
                await db.commit()
            await request("POST", "/orders", user, pending, 409)
            second = await confirm()
            valid = await confirm()
            await request("POST", "/orders", other, valid, 404)
            first, replay = await asyncio.gather(*(request("POST", "/orders", user, valid) for _ in range(2)))
            await request("POST", "/orders", user, second, 409)
            assert first == replay and first["eta_minutes"] == 30
            assert (await request("GET", "/orders", user))["total"] == 1
            assert (await request("GET", "/cart", user))["items"] == []
            path = "/orders/" + first["id"]
            assert await request("GET", path, user) == first
            status = await request("GET", path + "/status", user)
            assert status["eta_minutes"] == 30 and status["history"][0]["status"] == "PLACED"
            for suffix in ("", "/status"):
                await request("GET", path + suffix, other, expected=404)
            async with SessionLocal() as db:
                row = await db.get(OrderConfirmation, valid["confirmation_id"])
                assert row.status == ConfirmationStatus.CONSUMED and row.consumed_at
    finally:
        await engine.dispose()
