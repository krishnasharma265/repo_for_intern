from typing import Any, Literal
from uuid import uuid4

from pydantic import BaseModel, Field


class ToolExecution(BaseModel):

    tool_call_id: str

    tool_name: str

    arguments: dict[str, Any]

    result: dict[str, Any]

    success: bool

    duration_ms: float = 0
    failure: Literal["rejected", "auth", "transient", "uncertain"] | None = None


class AgentState(BaseModel):

    execution_id: str = Field(
        default_factory=lambda: str(uuid4())
    )

    user_message: str

    messages: list[dict[str, Any]] = Field(
        default_factory=list
    )

    available_tools: list[dict[str, Any]] = Field(
        default_factory=list
    )

    tool_executions: list[ToolExecution] = Field(
        default_factory=list
    )

    iteration: int = 0

    max_iterations: int = 10

    status: Literal[
        "initialized",
        "running",
        "completed",
        "failed",
        "iteration_limit"
    ] = "initialized"

    final_response: str | None = None

    error: str | None = None
    failure_kind: str | None = None