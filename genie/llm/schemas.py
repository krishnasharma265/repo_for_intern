from typing import Literal

from pydantic import BaseModel, Field


class FunctionCall(BaseModel):

    name: str

    arguments: str = ""


class ToolCall(BaseModel):

    id: str

    type: Literal["function"] = "function"

    function: FunctionCall


class LLMResponse(BaseModel):

    content: str | None = None

    tool_calls: list[ToolCall] = Field(
        default_factory=list
    )

    finish_reason: str | None = None