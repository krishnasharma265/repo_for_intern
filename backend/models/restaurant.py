from decimal import Decimal

from sqlalchemy import (
    String,
    Text,
    Float,
    Numeric,
    Boolean,
    SmallInteger,
    CheckConstraint,
    Index
)

from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Restaurant(Base):

    __tablename__ = "restaurants"

    __table_args__ = (
        CheckConstraint(
            "rating BETWEEN 0 AND 5",
            name="ck_restaurant_rating"
        ),
        CheckConstraint(
            "price_band > 0",
            name="ck_restaurant_price_band"
        ),
        CheckConstraint(
            "lat BETWEEN -90 AND 90",
            name="ck_restaurant_latitude"
        ),
        CheckConstraint(
            "lng BETWEEN -180 AND 180",
            name="ck_restaurant_longitude"
        ),
        Index(
            "ix_restaurants_city_cuisine_open",
            "city",
            "cuisine",
            "is_open"
        ),
    )

    id: Mapped[str] = mapped_column(
        String(10),
        primary_key=True
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    city: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )

    cuisine: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    description: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    lat: Mapped[float] = mapped_column(
        Float,
        nullable=False
    )

    lng: Mapped[float] = mapped_column(
        Float,
        nullable=False
    )

    rating: Mapped[Decimal] = mapped_column(
        Numeric(2, 1),
        nullable=False
    )

    open_hours: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    is_open: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False
    )

    price_band: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False
    )

    dishes = relationship(
        "Dish",
        back_populates="restaurant"
    )