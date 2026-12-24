from typing import Callable, Awaitable

from groq import AsyncGroq

from config import settings

from llm.schemas import (
    LLMResponse,
    ToolCall,
    FunctionCall
)


client = AsyncGroq(
    api_key=settings.GROQ_API_KEY.strip(),
    timeout=settings.LLM_TIMEOUT
)


TextCallback = Callable[
    [str],
    Awaitable[None]
]


async def generate_response(
    messages: list,
    tools: list | None = None
):

    payload = {
        "model": settings.LLM_MODEL,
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
        "model": settings.LLM_MODEL,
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