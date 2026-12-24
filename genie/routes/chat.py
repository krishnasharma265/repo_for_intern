from fastapi import APIRouter, Depends
from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)

from schemas.chat import (
    ChatRequest,
    ChatResponse
)

from agent.engine import run_agent


router = APIRouter(
    prefix="/chat",
    tags=["Genie"]
)


security = HTTPBearer()


@router.post("/",response_model=ChatResponse)
async def chat(
    request: ChatRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    state = await run_agent(
        user_message=request.message,
        access_token=credentials.credentials
    )

    return ChatResponse(
        execution_id=state.execution_id,
        status=state.status,
        response=state.final_response,
        iterations=state.iteration,
        tools_used=[
            execution.tool_name
            for execution in state.tool_executions
        ],
        error=state.error
    )