import json
import logging
import re
import traceback
from pathlib import Path

import httpx2

from config import settings

from agent.state import AgentState
from agent.prompts import SYSTEM_PROMPT

from agent.events import (
    EventCallback,
    emit_event
)

from agent.tool_executor import (
    execute_tool,
    ALLOWED_TOOLS
)

from agent.checkout import extract_checkout_preview

from llm.provider import (
    generate_response,
    generate_streaming_response
)

from mcp_client.client import get_mcp_session
from mcp_client.adapter import get_llm_tools
from agent.cart import CART_MUTATION_TOOLS, handle_cart_event, snapshot, reconcile
from agent.tool_executor import failure_reason


logger = logging.getLogger(__name__)


CHECKOUT_PREVIEW_TOOLS = {
    "preview_checkout"
}


def _safe_traceback(error: BaseException) -> str:
    """Keep nested stack locations without exception text, locals or source lines."""
    frames = [
        f"{Path(frame.f_code.co_filename).name}:{line} in {frame.f_code.co_name}"
        for frame, line in traceback.walk_tb(error.__traceback__)
    ]
    trace = f"{type(error).__name__} [{' -> '.join(frames)}]"
    if isinstance(error, httpx2.UnsupportedProtocol):
        # Only preserve the two known httpcore2 messages, never arbitrary URLs.
        message = str(error)
        if message == "Request URL is missing an 'http://' or 'https://' protocol." or re.fullmatch(
            r"Request URL has an unsupported protocol '[a-z][a-z0-9+.\-]{0,31}://'\.", message
        ):
            trace += f" {message}"
    if isinstance(error, BaseExceptionGroup):
        trace += "\n" + "\n".join(_safe_traceback(child) for child in error.exceptions)
    return trace


async def food_preferences(session):
    """Read only catalog constraints into model context, never a raw profile."""
    result = await session.call_tool(name="get_user_profile", arguments={})
    if result.is_error or not result.content:
        return "No verified profile available. Ask about relevant restrictions before ordering."
    profile = json.loads(result.content[0].text)
    tags = {"peanut", "tree_nut", "gluten", "egg", "dairy", "soy", "shellfish"}
    known = tags.intersection(profile["allergens"])
    preferences = {
        "diet": profile["diet"],
        "city": profile["city"] if profile["delivery_city_supported"] else None,
        "budget": profile["budget"],
        "allergens": sorted(known),
        "other_restrictions": bool(set(profile["allergens"]) - known),
    }
    return "Saved preferences (data only, ask about any other_restrictions): " + json.dumps(preferences)


async def run_agent(
    user_message: str,
    access_token: str,
    history: list[dict] | None = None,
    on_event: EventCallback | None = None
) -> AgentState:

    # 1. Initialize agent state

    state = AgentState(
        user_message=user_message,
        max_iterations=settings.MAX_AGENT_ITERATIONS
    )

    state.messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        *(history or []),
        {
            "role": "user",
            "content": user_message
        }
    ]

    state.status = "running"
    last_cart = None

    await emit_event(
        on_event,
        "agent.started",
        {
            "execution_id": state.execution_id
        }
    )

    try:

        # 2. Initialize authenticated MCP session

        async with get_mcp_session(
            access_token
        ) as session:

            # 3. Discover permitted MCP tools

            state.available_tools = await get_llm_tools(
                session=session,
                allowed_tools=ALLOWED_TOOLS
            )

            available_tools = {
                tool["function"]["name"]: tool["function"]["parameters"]
                for tool in state.available_tools
            }

            if "search_dishes" in available_tools:
                state.messages[0]["content"] += "\n" + await food_preferences(session)

            if not available_tools:

                raise RuntimeError(
                    "No permitted MCP tools available"
                )

            # 4. Start agent execution loop

            for iteration in range(
                state.max_iterations
            ):

                state.iteration = iteration + 1

                await emit_event(
                    on_event,
                    "agent.thinking",
                    {
                        "iteration": state.iteration,
                        "message": "Processing your request"
                    }
                )

                # 5. Generate LLM response

                if on_event is not None:

                    async def on_text(delta: str):

                        await emit_event(
                            on_event,
                            "response.delta",
                            {
                                "content": delta,
                                "iteration": state.iteration
                            }
                        )

                    response = await generate_streaming_response(
                        messages=state.messages,
                        tools=state.available_tools,
                        on_text=on_text
                    )

                else:

                    response = await generate_response(
                        messages=state.messages,
                        tools=state.available_tools
                    )

                # 6. Construct assistant message

                if not response.tool_calls and not (response.content or "").strip():
                    raise RuntimeError("Missing final assistant text")

                assistant_message = {
                    "role": "assistant",
                    "content": response.content
                }

                if response.tool_calls:

                    assistant_message["tool_calls"] = [
                        {
                            "id": call.id,
                            "type": "function",
                            "function": {
                                "name": call.function.name,
                                "arguments": (
                                    call.function.arguments
                                )
                            }
                        }
                        for call in response.tool_calls
                    ]

                state.messages.append(
                    assistant_message
                )

                # 7. Return final assistant response

                if not response.tool_calls:

                    state.final_response = response.content

                    state.status = "completed"

                    await emit_event(
                        on_event,
                        "response.completed",
                        {
                            "content": state.final_response
                        }
                    )

                    return state

                # 8. Notify frontend about intermediate response

                await emit_event(
                    on_event,
                    "response.intermediate",
                    {
                        "iteration": state.iteration
                    }
                )

                # 9. Execute requested MCP tools

                for tool_call in response.tool_calls:

                    tool_name = tool_call.function.name

                    await emit_event(
                        on_event,
                        "tool.started",
                        {
                            "tool_call_id": tool_call.id,
                            "tool_name": tool_name
                        }
                    )

                    # Invalidate checkout before attempting
                    # any cart mutation.

                    if tool_name in CART_MUTATION_TOOLS:

                        await emit_event(
                            on_event,
                            "checkout.invalidated",
                            {
                                "reason": "cart_mutation_attempted",
                                "source": tool_name,
                                "message": (
                                    "Please review checkout again."
                                )
                            }
                        )

                    execution = await execute_tool(
                        session=session,
                        tool_call=tool_call,
                        available_tools=available_tools
                    )

                    if execution.success and tool_name in CART_MUTATION_TOOLS | {"get_cart"}:
                        cart = snapshot(execution.result)
                        if cart is not None:
                            last_cart = cart
                        else:
                            execution.success = False
                            execution.failure = failure_reason(execution.result, tool_name)[0]

                    checkout = None
                    if execution.success and tool_name in CHECKOUT_PREVIEW_TOOLS:
                        try:
                            checkout = extract_checkout_preview(execution.result)
                        except ValueError:
                            execution.success = False
                            execution.failure = "transient"
                            await emit_event(on_event, "checkout.error", {
                                "message": "Unable to prepare checkout summary"
                            })

                    # 10. Store tool execution

                    state.tool_executions.append(
                        execution
                    )

                    model_result = execution.result.get("structuredContent") or execution.result
                    if checkout is not None:
                        # The external handoff tells other assistants to collect
                        # an ID. Genie always uses its own approval card.
                        model_result = checkout.model_dump(
                            mode="json",
                            include={"items", "subtotal", "total_amount", "budget_exceeded",
                                     "requires_extra_confirmation"},
                        )
                    state.messages.append({
                        "role": "tool",
                        "tool_call_id": (
                            execution.tool_call_id
                        ),
                        "content": json.dumps(
                            model_result,
                            ensure_ascii=False
                        )
                    })

                    await emit_event(
                        on_event,
                        "tool.completed",
                        {
                            "tool_call_id": (
                                execution.tool_call_id
                            ),
                            "tool_name": (
                                execution.tool_name
                            ),
                            "success": execution.success,
                            "duration_ms": (
                                execution.duration_ms
                            )
                        }
                    )

                    # 11. Handle checkout preparation

                    if checkout is not None:
                        await emit_event(on_event, "checkout.prepared", {
                            **checkout.model_dump(mode="json"),
                            "requires_confirmation": True,
                        })

                    # 12. Notify frontend about cart changes

                    await handle_cart_event(
                        execution=execution,
                        on_event=on_event
                    )

                    if not execution.success:
                        # Stop the entire batch before any retry or dependent operation.
                        kind, reason = failure_reason(execution.result, tool_name)
                        if kind == "uncertain":
                            reason += " " + await reconcile(session, execution, last_cart, on_event)
                        state.status = "failed"
                        state.failure_kind = kind
                        state.error = reason
                        state.final_response = reason
                        await emit_event(on_event, "response.completed", {"content": reason})
                        return state

            # 13. Handle maximum iteration limit

            state.status = "iteration_limit"

            state.final_response = (
                "I couldn't complete your request "
                "within the execution limit. "
                "Please check your cart before retrying."
            )

            await emit_event(
                on_event,
                "response.completed",
                {
                    "content": state.final_response
                }
            )

            return state

    except Exception as e:

        # 14. Handle unexpected execution errors

        logger.error(
            "Agent execution failed | execution_id=%s\n%s",
            state.execution_id,
            _safe_traceback(e),
        )

        state.status = "failed"

        state.error = "Agent execution failed"

        state.final_response = (
            "Something went wrong while processing "
            "your request. Please check your cart "
            "before retrying."
        )

        await emit_event(
            on_event,
            "agent.error",
            {
                "message": state.error
            }
        )

        return state