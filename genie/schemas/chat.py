from uuid import UUID

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):

    session_id: UUID | None = None

    message: str = Field(
        min_length=1,
        max_length=4000
    )


class ChatResponse(BaseModel):

    session_id: UUID

    execution_id: str

    status: str

    response: str | None = None

    iterations: int

    tools_used: list[str] = Field(
        default_factory=list
    )

    memory_saved: bool = False

    error: str | None = None