import uuid

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    String,
    Text,
    Numeric,
    Float,
    ForeignKey,
    DateTime,
    Boolean,
    CheckConstraint,
    Enum as SQLEnum,
    func
)

from sqlalchemy.dialects.postgresql import UUID, ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import UserDiet


class User(Base):

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    is_eval_user: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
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

    # Relationships

    profile = relationship(
        "UserProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan"
    )

    cart = relationship(
        "Cart",
        back_populates="user",
        uselist=False
    )

    orders = relationship(
        "Order",
        back_populates="user"
    )


class UserProfile(Base):

    __tablename__ = "user_profiles"

    __table_args__ = (
        CheckConstraint(
            "budget > 0",
            name="ck_profile_positive_budget"
        ),
        CheckConstraint(
            "latitude BETWEEN -90 AND 90",
            name="ck_profile_latitude"
        ),
        CheckConstraint(
            "longitude BETWEEN -180 AND 180",
            name="ck_profile_longitude"
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True
    )

    diet: Mapped[UserDiet] = mapped_column(
        SQLEnum(
            UserDiet,
            name="user_diet_enum",
            values_callable=lambda enum: [
                item.value for item in enum
            ]
        ),
        default=UserDiet.VEG,
        nullable=False
    )

    allergens: Mapped[list[str]] = mapped_column(
        ARRAY(String(50)),
        default=list,
        nullable=False
    )

    budget: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        default=Decimal("500.00"),
        nullable=False
    )

    city: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        index=True
    )

    address: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    latitude: Mapped[float] = mapped_column(
        Float,
        nullable=False
    )

    longitude: Mapped[float] = mapped_column(
        Float,
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now()
    )

    user = relationship(
        "User",
        back_populates="profile"
    )