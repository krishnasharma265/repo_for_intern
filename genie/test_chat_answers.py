from contextlib import asynccontextmanager
from types import SimpleNamespace as Obj
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from mcp.types import CallToolResult
from openai.types.chat import ChatCompletion

from agent import engine
from llm import provider
from routes import chat


def completion(content=None, finish="stop", calls=None):
    return ChatCompletion.model_validate({
        "id": "test", "created": 1, "model": "test", "object": "chat.completion",
        "choices": [{"index": 0, "finish_reason": finish, "message": {
            "role": "assistant", "content": content, "tool_calls": calls,
            "reasoning": "private reasoning", "reasoning_content": "private reasoning",
        }}],
    })


@pytest.mark.asyncio
@pytest.mark.parametrize("content,finish", [
    (None, "stop"), ("  ", "stop"), ("partial", "length"),
    ("blocked", "content_filter"), (None, "tool_calls"),
])
async def test_incomplete_answer(monkeypatch, content, finish):
    monkeypatch.setattr(provider, "_completion", AsyncMock(return_value=completion(content, finish)))
    with pytest.raises(RuntimeError):
        await provider.generate_response([{"role": "user", "content": "test"}])


class Stream:
    def __init__(self, text):
        self.text = text
        self.close = AsyncMock()

    async def __aiter__(self):
        for content, finish in [(None, None), (self.text, "stop")]:
            delta = Obj(content=content, reasoning="private reasoning", tool_calls=None)
            yield Obj(choices=[Obj(delta=delta, finish_reason=finish)])


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", ["Offers vegetarian options.", None, "  "])
async def test_chat_after_search(monkeypatch, answer):
    session = AsyncMock()
    session.call_tool.return_value = CallToolResult(content=[], structured_content={"dishes": []})

    @asynccontextmanager
    async def connect(token):
        yield session

    monkeypatch.setattr(engine, "get_mcp_session", connect)
    monkeypatch.setattr(engine, "food_preferences", AsyncMock(return_value=""))
    monkeypatch.setattr(engine, "get_llm_tools", AsyncMock(return_value=[
        {"type": "function", "function": {"name": "search_dishes", "parameters": {"type": "object"}}}
    ]))
    conversation = AsyncMock()
    conversation.get_history.return_value = {"messages": [], "last_message_id": 0}
    monkeypatch.setattr(chat, "ConversationService", lambda token: conversation)
    monkeypatch.setattr(provider, "PROVIDER", "mantle")
    stream = Stream(answer)
    call = {"id": "search", "type": "function", "function": {"name": "search_dishes", "arguments": "{}"}}
    create = AsyncMock(side_effect=[completion(None, "tool_calls", [call]), completion(), stream])
    monkeypatch.setattr(provider, "_completion", create)

    result = await chat.chat(chat.ChatRequest(session_id=uuid4(), message="Find vegetarian options"),
                             Obj(credentials="test"))
    assert result.tools_used == ["search_dishes"]
    session.call_tool.assert_awaited_once()
    assert create.await_count == 3
    payload = create.await_args.args[0]
    assert payload["stream"] and "tools" not in payload
    stream.close.assert_awaited_once()
    assert "private reasoning" not in str(result)
    if (answer or "").strip():
        assert result.status == "completed" and result.memory_saved
        assert result.response == answer
        saved = conversation.save_messages.await_args.kwargs["messages"]
        assert saved[-1]["content"] == answer and "private reasoning" not in str(saved)
    else:
        assert result.status == "failed" and result.error and not result.memory_saved
        conversation.save_messages.assert_not_awaited()


@pytest.mark.asyncio
async def test_visible_answer_and_stream_deltas(monkeypatch):
    stream = Stream("Visible")
    create = AsyncMock(side_effect=[completion("Visible"), stream])
    monkeypatch.setattr(provider, "_completion", create)
    callback = AsyncMock()
    normal = await provider.generate_response([])
    streamed = await provider.generate_streaming_response([], on_text=callback)
    assert normal == streamed and normal.content == "Visible" and normal.finish_reason == "stop"
    callback.assert_awaited_once_with("Visible")


@pytest.mark.asyncio
async def test_empty_stream_cannot_complete(monkeypatch):
    @asynccontextmanager
    async def connect(token):
        yield AsyncMock()

    monkeypatch.setattr(engine, "get_mcp_session", connect)
    monkeypatch.setattr(engine, "get_llm_tools", AsyncMock(return_value=[
        {"function": {"name": "search_restaurants", "parameters": {}}}
    ]))
    monkeypatch.setattr(provider, "_completion", AsyncMock(return_value=Stream(None)))
    events = AsyncMock()
    state = await engine.run_agent("Find restaurants", "test", on_event=events)
    assert state.status == "failed" and state.error
    names = [call.args[0] for call in events.await_args_list]
    assert "agent.error" in names and "response.completed" not in names
