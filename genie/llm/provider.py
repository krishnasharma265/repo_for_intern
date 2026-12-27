from typing import Callable, Awaitable

import logging
import os
import re

from dotenv import load_dotenv
from openai import APIStatusError, AsyncOpenAI
from groq import AsyncGroq

from config import settings

from llm.schemas import (
    LLMResponse,
    ToolCall,
    FunctionCall
)


load_dotenv()
logger = logging.getLogger(__name__)


def _mantle_model(value: str) -> str:
    model = value.strip()
    if len(model) >= 2 and model[0] in ("'", '"') and model[-1] == model[0]:
        model = model[1:-1].strip()
        logger.warning("Removed surrounding quotes from ERGO_MODEL")
    if not model or re.search(r"""[\s"']""", model):
        raise RuntimeError("ERGO_MODEL must contain a single Mantle model identifier")
    return model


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
    MODEL = _mantle_model(_value("ERGO_MODEL"))
    if not api_key or not (base_url or region):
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


def _diagnostics() -> str:
    url = client.base_url
    match = re.fullmatch(r"bedrock-mantle\.([a-z0-9-]+)\.api\.aws", url.host)
    effective_region = match[1] if match else "unspecified"
    endpoint = (
        f"{url.scheme}://{url.host}/v1/chat/completions"
        if (match or url.host == "api.groq.com") and url.path.rstrip("/") == "/v1"
        else "[custom endpoint]"
    )
    model = MODEL if MODEL != api_key and re.fullmatch(
        r"[a-zA-Z0-9_-]+[./][a-zA-Z0-9._:/-]{1,100}", MODEL
    ) else "[redacted]"
    return f"provider={PROVIDER} region={effective_region} model={model} endpoint={endpoint}"


logger.info("LLM %s", _diagnostics())


async def _completion(payload):
    try:
        return await client.chat.completions.create(**payload)
    except APIStatusError as error:
        # Provider messages may echo prompts, credentials or request parameters.
        code = error.code if error.code in (
            "not_found_error", "invalid_request_error", "authentication_error",
            "permission_denied_error", "rate_limit_error", "server_error", "model_not_found",
        ) else "unknown"
        reason = {
            400: "Invalid request", 401: "Authentication failed", 403: "Access denied",
            404: "Resource not found", 429: "Rate limited",
        }.get(error.status_code, "Provider request failed")
        message = error.message.lower()
        if error.status_code == 404 and "model" in message and "does not exist" in message:
            reason = "Model does not exist or is unavailable to this account"
        logger.error("LLM %s status=%d code=%s message=%s",
                     _diagnostics(), error.status_code, code, reason)
        raise


TextCallback = Callable[
    [str],
    Awaitable[None]
]


async def generate_response(
    messages: list,
    tools: list | None = None
) -> LLMResponse:

    payload = {
        "model": MODEL,
        "messages": messages,
        "temperature": settings.LLM_TEMPERATURE
    }

    if tools:

        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    response = await _completion(payload)

    if not response.choices:
        raise RuntimeError("Missing LLM choice")

    choice = response.choices[0]
    message = choice.message
    if choice.finish_reason not in ("stop", "tool_calls") or getattr(message, "refusal", None):
        raise RuntimeError("Incomplete LLM response")

    # Only visible content belongs in chat. Reasoning is never a substitute.
    calls = [ToolCall.model_validate(call, from_attributes=True) for call in message.tool_calls or []]
    if choice.finish_reason == "tool_calls" and not calls:
        raise RuntimeError("Missing LLM tool calls")

    if not calls and not (message.content or "").strip():
        if PROVIDER == "mantle" and messages and messages[-1]["role"] == "tool":
            # Recover only the answer. Never replay a tool or restart the turn.
            answer = await generate_streaming_response(messages=messages)
            if not answer.tool_calls and (answer.content or "").strip():
                return answer
        raise RuntimeError("Empty LLM answer")

    return LLMResponse(content=message.content, tool_calls=calls, finish_reason=choice.finish_reason)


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

    stream = await _completion(payload)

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