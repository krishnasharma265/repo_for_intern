from uuid import UUID
from datetime import datetime, timezone

from fastapi import HTTPException

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models.genie_session import GenieSession
from models.genie_message import GenieMessage

from schema.genie import ConversationMessage

async def create_session(
    user_id: UUID,
    title: str,
    db: AsyncSession
):

    session = GenieSession(
        user_id=user_id,
        title=title
    )

    db.add(session)

    await db.commit()

    await db.refresh(session)

    return session

async def get_session(
    user_id: UUID,
    session_id: UUID,
    db: AsyncSession,
    lock: bool = False
):

    query = select(GenieSession).where(
        GenieSession.id == session_id,
        GenieSession.user_id == user_id
    )

    if lock:
        query = query.with_for_update()

    result = await db.execute(query)

    session = result.scalar_one_or_none()

    if session is None:

        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    return session

async def list_sessions(
    user_id: UUID,
    db: AsyncSession,
    limit: int = 20,
    offset: int = 0
):

    result = await db.execute(
        select(GenieSession)
        .where(
            GenieSession.user_id == user_id
        )
        .order_by(
            GenieSession.updated_at.desc(),
            GenieSession.id.desc()
        )
        .limit(limit)
        .offset(offset)
    )

    return result.scalars().all()

async def rename_session(
    user_id: UUID,
    session_id: UUID,
    title: str,
    db: AsyncSession
):

    session = await get_session(
        user_id=user_id,
        session_id=session_id,
        db=db,
        lock=True
    )

    session.title = title

    await db.commit()

    await db.refresh(session)

    return session

async def delete_session(
    user_id: UUID,
    session_id: UUID,
    db: AsyncSession
):

    session = await get_session(
        user_id=user_id,
        session_id=session_id,
        db=db,
        lock=True
    )

    await db.delete(session)

    await db.commit()

    return {
        "success": True,
        "message": "Conversation deleted"
    }

async def get_conversation_history(
    user_id: UUID,
    session_id: UUID,
    db: AsyncSession,
    max_turns: int = 10
):

    await get_session(
        user_id=user_id,
        session_id=session_id,
        db=db
    )

    recent_turns = await db.execute(
        select(GenieMessage.id)
        .where(
            GenieMessage.session_id == session_id,
            GenieMessage.role == "user"
        )
        .order_by(GenieMessage.id.desc())
        .limit(max_turns)
    )

    turn_ids = recent_turns.scalars().all()

    if not turn_ids:

        return {
            "messages": [],
            "last_message_id": 0
        }

    oldest_message_id = min(turn_ids)

    result = await db.execute(
        select(GenieMessage)
        .where(
            GenieMessage.session_id == session_id,
            GenieMessage.id >= oldest_message_id
        )
        .order_by(GenieMessage.id.asc())
    )

    records = result.scalars().all()

    messages = []

    for record in records:

        message = {
            "role": record.role,
            "content": record.content
        }

        if record.tool_calls:

            message["tool_calls"] = record.tool_calls

        if record.tool_call_id:

            message["tool_call_id"] = record.tool_call_id

        messages.append(message)

    return {
        "messages": messages,
        "last_message_id": records[-1].id if records else 0
    }

def validate_turn(
    messages: list[ConversationMessage]
):

    if not messages or messages[0].role != "user":

        raise HTTPException(
            status_code=422,
            detail="Conversation turn must begin with a user message"
        )

    pending_calls = set()

    for index, message in enumerate(messages):

        if index > 0 and message.role == "user":

            raise HTTPException(
                status_code=422,
                detail="Only one user message is allowed per turn"
            )

        if message.role == "tool":

            if message.tool_call_id not in pending_calls:

                raise HTTPException(
                    status_code=422,
                    detail="Unexpected tool response"
                )

            pending_calls.remove(message.tool_call_id)

        else:

            if pending_calls:

                raise HTTPException(
                    status_code=422,
                    detail="Missing tool responses"
                )

            if message.role == "assistant" and message.tool_calls:

                for call in message.tool_calls:

                    call_id = call.get("id")

                    if not call_id or call_id in pending_calls:

                        raise HTTPException(
                            status_code=422,
                            detail="Invalid tool call identifier"
                        )

                    pending_calls.add(call_id)

    if (
        pending_calls
        or messages[-1].role != "assistant"
        or messages[-1].tool_calls
    ):

        raise HTTPException(
            status_code=422,
            detail="Incomplete conversation turn"
        )

async def save_conversation(
    user_id: UUID,
    session_id: UUID,
    messages: list[ConversationMessage],
    expected_last_message_id: int,
    db: AsyncSession
):

    validate_turn(messages)

    session = await get_session(
        user_id=user_id,
        session_id=session_id,
        db=db,
        lock=True
    )

    result = await db.execute(
        select(GenieMessage.id)
        .where(
            GenieMessage.session_id == session_id
        )
        .order_by(GenieMessage.id.desc())
        .limit(1)
    )

    current_last_id = result.scalar_one_or_none() or 0

    if current_last_id != expected_last_message_id:

        raise HTTPException(
            status_code=409,
            detail="Conversation has been updated by another request"
        )

    for message in messages:

        record = GenieMessage(
            session_id=session_id,
            role=message.role,
            content=message.content,
            tool_calls=message.tool_calls,
            tool_call_id=message.tool_call_id
        )

        db.add(record)

    if session.title == "New Conversation":

        session.title = (
            messages[0].content or "New Conversation"
        )[:80]

    session.updated_at = datetime.now(timezone.utc)

    await db.commit()

    return {
        "success": True,
        "messages_saved": len(messages)
    }