from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from database.database import get_db
from models.user import User

from services.genie_auth import get_genie_user

from services.genie_service import (
    create_session,
    get_session,
    list_sessions,
    rename_session,
    delete_session,
    get_conversation_history,
    save_conversation
)

from schema.genie import (
    SessionCreate,
    SessionUpdate,
    SessionResponse,
    SaveConversationRequest,
    ConversationHistoryResponse
)


router = APIRouter(
    prefix="/genie/sessions",
    tags=["Genie Conversations"]
)


@router.post("/", response_model=SessionResponse)
async def create(
    data: SessionCreate,
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await create_session(
        user.id,
        data.title,
        db
    )


@router.get("/", response_model=list[SessionResponse])
async def get_all(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await list_sessions(
        user.id,
        db,
        limit,
        offset
    )


@router.get(
    "/{session_id}",
    response_model=SessionResponse
)
async def get_one(
    session_id: UUID,
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await get_session(
        user.id,
        session_id,
        db
    )


@router.patch(
    "/{session_id}",
    response_model=SessionResponse
)
async def update(
    session_id: UUID,
    data: SessionUpdate,
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await rename_session(
        user.id,
        session_id,
        data.title,
        db
    )


@router.delete("/{session_id}")
async def delete(
    session_id: UUID,
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await delete_session(
        user.id,
        session_id,
        db
    )


@router.get(
    "/{session_id}/history",
    response_model=ConversationHistoryResponse
)
async def history(
    session_id: UUID,
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await get_conversation_history(
        user.id,
        session_id,
        db
    )


@router.post("/{session_id}/messages")
async def save_messages(
    session_id: UUID,
    data: SaveConversationRequest,
    user: User = Depends(get_genie_user),
    db: AsyncSession = Depends(get_db)
):

    return await save_conversation(
        user_id=user.id,
        session_id=session_id,
        messages=data.messages,
        expected_last_message_id=data.expected_last_message_id,
        db=db
    )