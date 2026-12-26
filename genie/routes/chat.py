from uuid import UUID

import httpx

from fastapi import APIRouter, Depends, HTTPException

from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)

from schemas.chat import (
    ChatRequest,
    ChatResponse
)

from agent.engine import run_agent

from services.conversation_service import ConversationService
import asyncio

from contextlib import suppress

from fastapi.responses import StreamingResponse

from agent.events import format_sse

router = APIRouter(
    prefix="/chat",
    tags=["Genie"]
)

security = HTTPBearer()


@router.post("/", response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    access_token = credentials.credentials

    conversation = ConversationService(
        access_token
    )

    try:

        session_id = request.session_id

        if session_id is None:

            session = await conversation.create_session()

            session_id = UUID(session["id"])

        history_data = await conversation.get_history(
            session_id
        )

    except httpx.HTTPStatusError as e:

        status_code = e.response.status_code

        raise HTTPException(
            status_code=(
                status_code
                if status_code in (401, 403, 404)
                else 502
            ),
            detail="Unable to access conversation"
        )

    except httpx.RequestError:

        raise HTTPException(
            status_code=503,
            detail="Conversation service unavailable"
        )

    history = history_data["messages"]

    state = await run_agent(
        user_message=request.message,
        access_token=access_token,
        history=history
    )

    memory_saved = False

    error = state.error

    if state.status == "completed":

        # Exclude system prompt and previous history.

        new_messages = state.messages[
            len(history) + 1:
        ]

        try:

            await conversation.save_messages(
                session_id=session_id,
                messages=new_messages,
                expected_last_message_id=(
                    history_data["last_message_id"]
                )
            )

            memory_saved = True

        except httpx.HTTPError:

            error = (
                "Agent executed but conversation "
                "could not be saved. Check your cart "
                "before retrying."
            )

    return ChatResponse(
        session_id=session_id,
        execution_id=state.execution_id,
        status=state.status,
        response=state.final_response,
        iterations=state.iteration,
        tools_used=[
            execution.tool_name
            for execution in state.tool_executions
        ],
        memory_saved=memory_saved,
        error=error
    )

@router.post("/stream")
async def stream_chat(
    request: ChatRequest,
    credentials: HTTPAuthorizationCredentials = Depends(
        security
    )
):

    access_token = credentials.credentials

    conversation = ConversationService(
        access_token
    )

    # Verify authentication and session ownership
    # before starting the HTTP stream.

    try:

        session_id = request.session_id

        if session_id is None:

            session = await conversation.create_session()

            session_id = UUID(session["id"])

        history_data = await conversation.get_history(
            session_id
        )

    except httpx.HTTPStatusError as e:

        status_code = e.response.status_code

        raise HTTPException(
            status_code=(
                status_code
                if status_code in (401, 403, 404)
                else 502
            ),
            detail="Unable to access conversation"
        )

    except httpx.RequestError:

        raise HTTPException(
            status_code=503,
            detail="Conversation service unavailable"
        )

    history = history_data["messages"]

    async def event_generator():

        queue = asyncio.Queue(maxsize=100)

        async def on_event(
            event: str,
            data: dict
        ):

            await queue.put(
                format_sse(event, data)
            )

        async def execute_agent():

            try:

                state = await run_agent(
                    user_message=request.message,
                    access_token=access_token,
                    history=history,
                    on_event=on_event
                )

                memory_saved = False

                if state.status == "completed":

                    new_messages = state.messages[
                        len(history) + 1:
                    ]

                    try:

                        await conversation.save_messages(
                            session_id=session_id,
                            messages=new_messages,
                            expected_last_message_id=(
                                history_data[
                                    "last_message_id"
                                ]
                            )
                        )

                        memory_saved = True

                        await on_event(
                            "memory.saved",
                            {
                                "session_id": str(
                                    session_id
                                )
                            }
                        )

                    except httpx.HTTPError:

                        await on_event(
                            "agent.error",
                            {
                                "message": (
                                    "Conversation could not "
                                    "be saved. Check your "
                                    "cart before retrying."
                                )
                            }
                        )

                await on_event(
                    "agent.completed",
                    {
                        "session_id": str(session_id),
                        "execution_id": (
                            state.execution_id
                        ),
                        "status": state.status,
                        **({"failure_kind": state.failure_kind} if getattr(state, "failure_kind", None) else {}),
                        "iterations": state.iteration,
                        "memory_saved": memory_saved
                    }
                )

            except Exception:

                await on_event(
                    "agent.error",
                    {
                        "message": "Streaming execution failed"
                    }
                )

            finally:

                # Avoid blocking cancellation if the
                # client disconnects with a full queue.

                task = asyncio.current_task()

                if task is not None and not task.cancelling():

                    await queue.put(None)

        yield format_sse(
            "session.ready",
            {
                "session_id": str(session_id)
            }
        )

        task = asyncio.create_task(
            execute_agent()
        )

        try:

            while True:

                try:

                    event = await asyncio.wait_for(
                        queue.get(),
                        timeout=15
                    )

                except asyncio.TimeoutError:

                    # SSE heartbeat

                    yield ": heartbeat\n\n"

                    continue

                if event is None:

                    break

                yield event

        finally:

            if not task.done():

                task.cancel()

            with suppress(asyncio.CancelledError):

                await task

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no"
        }
    )