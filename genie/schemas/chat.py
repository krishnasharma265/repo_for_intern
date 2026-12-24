from pydantic import BaseModel, Field


class ChatRequest(BaseModel):

    message: str = Field(
        min_length=1,
        max_length=4000
    )


class ChatResponse(BaseModel):

    execution_id: str

    status: str

    response: str | None = None

    iterations: int

    tools_used: list[str] = Field(
        default_factory=list
    )

    error: str | None = None