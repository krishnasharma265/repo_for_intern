from sqlalchemy import (
    Column,
    BigInteger,
    String,
    Text,
    ForeignKey,
    DateTime,
    CheckConstraint,
    Index,
    func
)

from sqlalchemy.dialects.postgresql import (
    UUID,
    JSONB
)

from sqlalchemy.orm import relationship

from database.database import Base


class GenieMessage(Base):

    __tablename__ = "genie_messages"

    __table_args__ = (

        CheckConstraint(
            "role IN ('user', 'assistant', 'tool')",
            name="ck_genie_message_role"
        ),

        Index(
            "ix_genie_messages_session_id_id",
            "session_id",
            "id"
        ),
    )

    id = Column(
        BigInteger,
        primary_key=True,
        autoincrement=True
    )

    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "genie_sessions.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    role = Column(
        String(20),
        nullable=False
    )

    content = Column(
        Text,
        nullable=True
    )

    tool_calls = Column(
        JSONB,
        nullable=True
    )

    tool_call_id = Column(
        String(255),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    session = relationship(
        "GenieSession",
        back_populates="messages"
    )