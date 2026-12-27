from typing import Callable, Awaitable

import os

from dotenv import load_dotenv
from openai import AsyncOpenAI
from groq import AsyncGroq

from config import settings

from llm.schemas import (
    LLMResponse,
    ToolCall,
    FunctionCall
)


load_dotenv()

def _value(name: str) -> str:
    value = getattr(settings, name, None) or os.getenv(name)
    if hasattr(value, "get_secret_value"):
        value = value.get_secret_value()
    return str(value or "").strip()


PROVIDER = (_value("LLM_PROVIDER") or "mantle").lower()

if PROVIDER == "mantle":
    api_key = _value("AWS_BEARER_TOKEN_BEDROCK")
    region = _value("AWS_REGION") or _value("REGION")
    base_url = _value("MANTLE_BASE_URL")
    MODEL = _value("ERGO_MODEL")
    if not api_key or not MODEL or not (base_url or region):
        raise RuntimeError("Mantle requires AWS_BEARER_TOKEN_BEDROCK, ERGO_MODEL and AWS_REGION or MANTLE_BASE_URL")
    base_url = (base_url or f"https://bedrock-mantle.{region}.api.aws/v1").rstrip("/")
    if base_url.endswith("/chat/completions"):
        base_url = base_url.removesuffix("/chat/completions")
    client = AsyncOpenAI(
        api_key=api_key,
        base_url=base_url,
        timeout=settings.LLM_TIMEOUT,
        max_retries=0,
    )
elif PROVIDER == "groq":

    api_key = _value("GROQ_API_KEY")

    if not api_key:
        raise RuntimeError(
            "Groq requires GROQ_API_KEY"
        )

    MODEL = settings.LLM_MODEL

    client = AsyncGroq(
        api_key=api_key,
        timeout=settings.LLM_TIMEOUT,
        max_retries=0,
    )
else:
    raise RuntimeError("LLM_PROVIDER must be mantle or groq")



TextCallback = Callable[
    [str],
    Awaitable[None]
]


async def generate_response(
    messages: list,
    tools: list | None = None
):

    payload = {
        "model": MODEL,
        "messages": messages,
        "temperature": settings.LLM_TEMPERATURE
    }

    if tools:

        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    response = await client.chat.completions.create(
        **payload
    )

    return response.choices[0].message


async def generate_streaming_response(
    messages: list,
    tools: list | None = None,
    on_text: TextCallback | None = None
) -> LLMResponse:

    payload = {
        "model": MODEL,
        "messages": messages,
        "temperature": settings.LLM_TEMPERATURE,
        "stream": True
    }

    if tools:

        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    content_parts = []

    tool_buffers = {}

    finish_reason = None

    stream = await client.chat.completions.create(
        **payload
    )

    try:

        async for chunk in stream:

            if not chunk.choices:
                continue

            choice = chunk.choices[0]

            delta = choice.delta

            if choice.finish_reason:

                finish_reason = choice.finish_reason

            # Accumulate assistant text

            if delta.content:

                content_parts.append(
                    delta.content
                )

                if on_text is not None:

                    await on_text(
                        delta.content
                    )

            # Accumulate streamed tool calls

            if delta.tool_calls:

                for tool_delta in delta.tool_calls:

                    index = tool_delta.index

                    if index not in tool_buffers:

                        tool_buffers[index] = {
                            "id": "",
                            "name": "",
                            "arguments": ""
                        }

                    buffer = tool_buffers[index]

                    if tool_delta.id:

                        buffer["id"] = tool_delta.id

                    if tool_delta.function:

                        function = tool_delta.function

                        if function.name:

                            buffer["name"] += function.name

                        if function.arguments:

                            buffer["arguments"] += (
                                function.arguments
                            )

    finally:

        await stream.close()

    if finish_reason not in ("stop", "tool_calls"):

        raise RuntimeError(
            f"Incomplete LLM response: {finish_reason}"
        )

    tool_calls = []

    for index in sorted(tool_buffers):

        buffer = tool_buffers[index]

        if not buffer["id"] or not buffer["name"]:

            raise ValueError(
                "Incomplete streamed tool call"
            )

        tool_calls.append(
            ToolCall(
                id=buffer["id"],
                function=FunctionCall(
                    name=buffer["name"],
                    arguments=buffer["arguments"]
                )
            )
        )

    if finish_reason == "tool_calls" and not tool_calls:

        raise RuntimeError(
            "LLM requested tools without valid tool calls"
        )

    return LLMResponse(
        content="".join(content_parts) or None,
        tool_calls=tool_calls,
        finish_reason=finish_reason
    )