import uuid

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    String,
    Text,
    ForeignKey,
    Integer,
    Numeric,
    DateTime,
    CheckConstraint,
    Index,
    Enum as SQLEnum,
    func
)

from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database.database import Base
from models.enums import OrderStatus


class Order(Base):

    __tablename__ = "orders"

    __table_args__ = (
        CheckConstraint(
            "total_amount > 0",
            name="ck_order_total"
        ),
        CheckConstraint(
            "estimated_delivery_minutes > 0",
            name="ck_order_eta"
        ),
        Index(
            "ix_orders_user_created",
            "user_id",
            "created_at"
        ),
        Index(
            "ix_orders_status_next_update",
            "status",
            "next_status_at"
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
        nullable=False
    )

    restaurant_id: Mapped[str] = mapped_column(
        String(10),
        ForeignKey("restaurants.id"),
        nullable=False
    )

    confirmation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("order_confirmations.id"),
        unique=True,
        nullable=False
    )

    status: Mapped[OrderStatus] = mapped_column(
        SQLEnum(
            OrderStatus,
            name="order_status_enum"
        ),
        default=OrderStatus.PLACED,
        nullable=False
    )

    total_amount: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False
    )

    delivery_address: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    delivery_city: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    estimated_delivery_minutes: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    @property
    def eta_minutes(self) -> int:
        return self.estimated_delivery_minutes

    constraints_snapshot: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False
    )

    next_status_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now()
    )

    delivered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    cancellation_reason: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    user = relationship(
        "User",
        back_populates="orders"
    )

    restaurant = relationship("Restaurant")

    confirmation = relationship("OrderConfirmation")

    items = relationship(
        "OrderItem",
        back_populates="order",
        cascade="all, delete-orphan"
    )

    status_history = relationship(
        "OrderStatusHistory",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderStatusHistory.created_at"
    )


class OrderItem(Base):

    __tablename__ = "order_items"

    __table_args__ = (
        CheckConstraint(
            "quantity > 0",
            name="ck_order_item_quantity"
        ),
        CheckConstraint(
            "unit_price > 0",
            name="ck_order_item_price"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    dish_id: Mapped[str] = mapped_column(
        String(10),
        ForeignKey("dishes.id"),
        nullable=False
    )

    dish_name: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    quantity: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    unit_price: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False
    )

    dish_snapshot: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False
    )

    order = relationship(
        "Order",
        back_populates="items"
    )

    dish = relationship("Dish")

    @property
    def subtotal(self) -> Decimal:
        return self.unit_price * self.quantity


class OrderStatusHistory(Base):

    __tablename__ = "order_status_history"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    status: Mapped[OrderStatus] = mapped_column(
        SQLEnum(
            OrderStatus,
            name="order_status_enum"
        ),
        nullable=False
    )

    message: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    order = relationship(
        "Order",
        back_populates="status_history"
    )