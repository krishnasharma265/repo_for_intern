import json
import logging

from config import settings

from agent.state import AgentState
from agent.prompts import SYSTEM_PROMPT

from agent.tool_executor import (
    execute_tool,
    ALLOWED_TOOLS
)

from llm.provider import generate_response

from mcp_client.client import get_mcp_session
from mcp_client.adapter import get_llm_tools


logger = logging.getLogger(__name__)


async def run_agent(
    user_message: str,
    access_token: str,
    history: list[dict] | None = None
) -> AgentState:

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

    try:

        async with get_mcp_session(
            access_token
        ) as session:

            
            state.available_tools = await get_llm_tools(
                session=session,
                allowed_tools=ALLOWED_TOOLS
            )

            

            available_tool_names = {
                tool["function"]["name"]
                for tool in state.available_tools
            }

            if not available_tool_names:

                state.status = "failed"

                state.error = (
                    "No permitted MCP tools are available"
                )

                return state

            for iteration in range(
                state.max_iterations
            ):

                state.iteration = iteration + 1
                try:
                    response = await generate_response(
                        messages=state.messages,
                        tools=state.available_tools
                    )
                except Exception as e:
                    return str(e)
            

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

                # No tools requested: final response

                if not response.tool_calls:

                    state.final_response = (
                        response.content
                        or "I couldn't generate a response."
                    )

                    state.status = "completed"

                    return state

                # Execute requested tools sequentially

                for tool_call in response.tool_calls:

                    execution = await execute_tool(
                        session=session,
                        tool_call=tool_call,
                        available_tools=available_tool_names
                    )

                    state.tool_executions.append(
                        execution
                    )

                    state.messages.append({
                        "role": "tool",
                        "tool_call_id": (
                            execution.tool_call_id
                        ),
                        "content": json.dumps(
                            execution.result,
                            ensure_ascii=False
                        )
                    })

            state.status = "iteration_limit"

            state.final_response = (
                "I couldn't complete your request "
                "within the execution limit. "
                "Please check your cart before retrying."
            )

            return state

    except Exception as e:

        logger.warning(
            "Agent execution failed: %s",
            type(e).__name__
        )

        state.status = "failed"

        state.error = "Agent execution failed"

        state.final_response = (
            "I encountered a problem while processing "
            "your request. Please try again."
        )

        return state