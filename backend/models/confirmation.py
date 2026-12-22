
import uuid

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    String,
    ForeignKey,
    Integer,
    Numeric,
    DateTime,
    Boolean,
    CheckConstraint,
    Enum as SQLEnum,
    func
)

from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import ConfirmationStatus


class OrderConfirmation(Base):

    __tablename__ = "order_confirmations"

    __table_args__ = (
        CheckConstraint(
            "total_amount > 0",
            name="ck_confirmation_total"
        ),
        CheckConstraint(
            "cart_version >= 1",
            name="ck_confirmation_cart_version"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    cart_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("carts.id"),
        nullable=False,
        index=True
    )

    cart_version: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    total_amount: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False
    )

    cart_snapshot: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False
    )

    snapshot_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False
    )

    status: Mapped[ConfirmationStatus] = mapped_column(
        SQLEnum(
            ConfirmationStatus,
            name="confirmation_status_enum"
        ),
        default=ConfirmationStatus.PENDING,
        nullable=False
    )

    requires_extra_confirmation: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )

    extra_confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False
    )

    consumed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    cart = relationship(
        "Cart",
        back_populates="confirmations"
    )

    user = relationship("User")