from uuid import UUID
from datetime import datetime
from typing import Literal, Any

from pydantic import BaseModel, Field, ConfigDict


class SessionCreate(BaseModel):

    title: str = Field(
        default="New Conversation",
        min_length=1,
        max_length=255
    )


class SessionUpdate(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=255
    )


class SessionResponse(BaseModel):

    id: UUID

    title: str

    created_at: datetime

    updated_at: datetime

    model_config = ConfigDict(
        from_attributes=True
    )


class ConversationMessage(BaseModel):

    role: Literal["user", "assistant", "tool"]

    content: str | None = None

    tool_calls: list[dict[str, Any]] | None = None

    tool_call_id: str | None = None


class SaveConversationRequest(BaseModel):

    messages: list[ConversationMessage] = Field(
        min_length=2,
        max_length=100
    )

    expected_last_message_id: int = 0


class ConversationHistoryResponse(BaseModel):

    messages: list[ConversationMessage]

    last_message_id: int