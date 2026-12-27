"""Check real MCP registrations without starting servers or contacting Groq."""

import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from fastapi import FastAPI
from mcp.types import CallToolResult, ListToolsResult

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / name) for name in ("backend", "mcp_server", "genie")]

from agent import engine
from agent.cart import CART_MUTATION_TOOLS
from agent.tool_executor import ALLOWED_TOOLS, RESTRICTED_TOOLS, execute_tool
from app.server import mcp
from mcp_client.adapter import get_llm_tools
from routes import chat


def call(name, args):
    return SimpleNamespace(id="test", function=SimpleNamespace(name=name, arguments=json.dumps(args)))


@pytest.mark.asyncio
async def test_discovered_contracts():
    tools = await mcp.list_tools()
    session = AsyncMock()
    session.list_tools.return_value = ListToolsResult(tools=tools)
    functions = await get_llm_tools(session, ALLOWED_TOOLS)
    schemas = {f["function"]["name"]: f["function"]["parameters"] for f in functions}
    mutations = {"add_cart_item", "update_cart_item", "remove_cart_item", "clear_cart"}
    assert CART_MUTATION_TOOLS == mutations
    assert engine.CHECKOUT_PREVIEW_TOOLS == {"preview_checkout"}
    required = {
        "get_restaurant": ["restaurant_id"], "get_restaurant_menu": ["restaurant_id"],
        "get_dish": ["dish_id"], "add_cart_item": ["dish_id"],
        "update_cart_item": ["dish_id", "quantity"], "remove_cart_item": ["dish_id"],
        "get_order": ["order_id"], "get_order_status": ["order_id"],
        "get_cart": [], "clear_cart": [], "preview_checkout": [],
        "search_restaurants": [], "search_dishes": [], "get_orders": [],
    }
    assert set(schemas) == ALLOWED_TOOLS == set(required)
    for name, fields in required.items():
        assert set(schemas[name].get("required", [])) == set(fields)
    assert not RESTRICTED_TOOLS.intersection(schemas)
    for name in RESTRICTED_TOOLS | {"get_user_profile", "unknown"}:
        result = await execute_tool(session, call(name, {}), {**schemas, name: {}})
        assert result.result["error"]["code"] == "TOOL_PERMISSION_DENIED"
    for name, args in [
        ("add_cart_item", {"dish_id": "D", "quantity": 0}),
        ("update_cart_item", {"dish_id": "D", "quantity": 100}),
        ("remove_cart_item", {"dish_id": 1}),
        ("get_restaurant_menu", {}),
        ("clear_cart", {"user_id": "other"}),
        ("get_cart", []),
    ]:
        result = await execute_tool(session, call(name, args), schemas)
        assert result.result["error"]["code"] == "INVALID_TOOL_ARGUMENTS"
    session.call_tool.assert_not_awaited()
    session.call_tool.return_value = CallToolResult(content=[])
    for name in mutations:
        args = {"dish_id": "D", "quantity": 1}
        result = await execute_tool(session, call(name, {k: args[k] for k in required[name]}), schemas)
        assert result.success


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", ["none", "save", "agent"])
async def test_stream_frames(monkeypatch, failure):
    app = FastAPI()
    app.include_router(chat.router)
    conversation = AsyncMock()
    conversation.get_history.return_value = {"messages": [], "last_message_id": 0}
    if failure == "save":
        conversation.save_messages.side_effect = httpx.RequestError("offline")
    monkeypatch.setattr(chat, "ConversationService", lambda token: conversation)

    async def run(on_event, **kwargs):
        if failure == "agent":
            raise RuntimeError("private error")
        for fragment in ("₹", "10"):
            await on_event("response.delta", {"content": fragment, "iteration": 1})
        await on_event("response.completed", {"content": "₹10"})
        return SimpleNamespace(status="completed", messages=[{}, {}], execution_id="test", iteration=1)

    monkeypatch.setattr(chat, "run_agent", run)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        body = {"session_id": str(uuid4()), "message": "test"}
        assert (await client.post("/chat/stream", json=body)).status_code == 401
        response = await client.post("/chat/stream", json=body, headers={"Authorization": "Bearer mock"})
        assert response.headers["content-type"].startswith("text/event-stream")
        assert response.headers["x-accel-buffering"] == "no"
        assert response.text.endswith("\n\n")
        frames = []
        for frame in response.text[:-2].split("\n\n"):
            event, data = frame.splitlines()
            assert event.startswith("event: ") and data.startswith("data: ")
            payload = json.loads(data[6:])
            assert payload["timestamp"].endswith("+00:00")
            frames.append((event[7:], payload))
        assert frames[0][0] == "session.ready"
        if failure == "agent":
            assert frames[-1][0] == "agent.error" and "private error" not in response.text
            return
        assert "".join(v["content"] for k, v in frames if k == "response.delta") == "₹10"
        assert frames[-2][0] == ("agent.error" if failure == "save" else "memory.saved")
        assert frames[-1][0] == "agent.completed"
        assert frames[-1][1]["memory_saved"] == (failure == "none")


@pytest.mark.asyncio
async def test_heartbeat_and_disconnect(monkeypatch):
    conversation = AsyncMock()
    conversation.get_history.return_value = {"messages": []}
    monkeypatch.setattr(chat, "ConversationService", lambda token: conversation)
    cancelled = asyncio.Event()

    async def run(**kwargs):
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.set()

    async def timeout(coro, timeout):
        assert timeout == 15
        coro.close()
        await asyncio.sleep(0)
        raise asyncio.TimeoutError

    monkeypatch.setattr(chat, "run_agent", run)
    monkeypatch.setattr(chat.asyncio, "wait_for", timeout)
    stream = await chat.stream_chat(chat.ChatRequest(session_id=uuid4(), message="test"),
                                    SimpleNamespace(credentials="mock"))
    frames = stream.body_iterator
    assert (await anext(frames)).startswith("event: session.ready")
    assert await anext(frames) == ": heartbeat\n\n"
    await frames.aclose()
    assert cancelled.is_set()
    conversation.save_messages.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("name", ["search_dishes", "get_restaurant_menu"])
async def test_diet_schema_and_forwarding(name, monkeypatch):
    from app.tools import dish_tools
    from app.tools.common import clean_params

    session = AsyncMock()
    session.list_tools.return_value = ListToolsResult(tools=await mcp.list_tools())
    tools = await get_llm_tools(session, {name})
    schema = tools[0]["function"]["parameters"]
    props = schema["properties"]
    assert props["veg_type"]["anyOf"][0]["enum"] == ["veg", "egg", "nonveg"]
    assert "vegetarian" in props["veg_type"]["description"]
    assert "Dish name" in props["query"]["description"]
    required = {} if name == "search_dishes" else {"restaurant_id": "R1"}
    for bad in [{"veg_type": "vegetarian"}, {"veg_type": "VEG"}, {"max_price": 0},
                {"query": "x" * 151}, {"exclude_allergens": ["x"] * 31}]:
        result = await execute_tool(session, call(name, required | bad), {name: schema})
        assert result.result["error"]["code"] == "INVALID_TOOL_ARGUMENTS"
    session.call_tool.assert_not_awaited()
    registered = {}
    def register(fn):
        registered[fn.__name__] = fn
        return fn
    dish_tools.register_dish_tools(SimpleNamespace(tool=lambda **kwargs: register))
    upstream = AsyncMock(return_value={})
    monkeypatch.setattr(dish_tools, "commerce_get", upstream)
    for diet in ["veg", "egg", "nonveg", None]:
        args = required | dict(veg_type=diet, max_price=180, min_price=0, jain_friendly=False)
        session.call_tool.return_value = CallToolResult(content=[])
        assert (await execute_tool(session, call(name, args), {name: schema})).success
        await registered[name](None, **args)
        params = clean_params(upstream.await_args.kwargs["params"])
        assert params.get("veg_type") == diet and ("veg_type" in params) == (diet is not None)
        assert params["max_price"] == 180 and params["min_price"] == 0
        assert params["jain_friendly"] is False and "query" not in params


@pytest.mark.asyncio
@pytest.mark.parametrize("failure,kind", [
    ("Unsupported delivery city", "rejected"),
    ("Commerce authentication failed", "auth"),
    ("Too many requests", "transient"),
    (TimeoutError(), "uncertain"),
    (CallToolResult(content=[]), "uncertain"),
    (None, None),
    ("limit", "iteration_limit"),
])
async def test_cart_execution_barrier(monkeypatch, failure, kind):
    from contextlib import asynccontextmanager
    from mcp.types import TextContent

    session = AsyncMock()
    session.list_tools.return_value = ListToolsResult(tools=await mcp.list_tools())

    @asynccontextmanager
    async def connect(*args, **kwargs):
        yield session

    cart = CallToolResult(content=[], structured_content={
        "id": str(uuid4()), "user_id": str(uuid4()), "items": [], "version": 1,
        "total_items": 0, "subtotal": "0.00", "budget_exceeded": False,
    })
    monkeypatch.setattr(engine, "food_preferences", AsyncMock(return_value=""))
    if kind == "iteration_limit":
        calls = [call("get_cart", {})]
        session.call_tool.return_value = cart
    elif kind is None:
        calls = [call("clear_cart", {}), call("get_cart", {})]
        session.call_tool.return_value = cart
    else:
        calls = [call("add_cart_item", {"dish_id": "D"}) for _ in range(2)]
        calls += [call("search_restaurants", {}), call("preview_checkout", {})]
        if isinstance(failure, str):
            failure = CallToolResult(is_error=True, content=[
                TextContent(type="text", text="Error executing tool add_cart_item: " + failure)
            ])
        session.call_tool.side_effect = [failure, cart]
    for index, item in enumerate(calls):
        item.id = str(index)
    model = AsyncMock(return_value=SimpleNamespace(content=None, tool_calls=calls))
    if kind is None:
        model.side_effect = [model.return_value, SimpleNamespace(content="Done", tool_calls=[])]
    monkeypatch.setattr(engine, "get_mcp_session", connect)
    monkeypatch.setattr(engine, "generate_streaming_response", model)
    events = AsyncMock()
    state = await engine.run_agent("Test", "test", on_event=events)
    updates = [c.args[1] for c in events.await_args_list if c.args[0] == "cart.updated"]
    names = [c.kwargs["name"] for c in session.call_tool.await_args_list]
    if kind == "iteration_limit":
        assert state.status == kind and len(names) == state.max_iterations
    elif kind is None:
        assert state.status == "completed" and names == ["clear_cart", "get_cart"]
        assert all(u["success"] and u["cart"]["total_items"] == 0 for u in updates)
    else:
        assert state.status == "failed" and state.failure_kind == kind
        assert state.final_response and model.await_count == 1
        assert not updates[0]["success"] and updates[0]["refresh_required"]
        if kind == "uncertain":
            assert names == ["add_cart_item", "get_cart"]
            assert updates[0]["outcome"] == kind and updates[1]["cart"]["total_items"] == 0
        else:
            assert names == ["add_cart_item"] and updates[0]["outcome"] == "rejected"
