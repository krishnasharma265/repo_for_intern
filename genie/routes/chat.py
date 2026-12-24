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