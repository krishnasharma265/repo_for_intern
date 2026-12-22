from decimal import Decimal

from sqlalchemy import (
    String,
    ForeignKey,
    Boolean,
    SmallInteger,
    Integer,
    Numeric,
    CheckConstraint,
    Index,
    Enum as SQLEnum
)

from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import DishDiet


class Dish(Base):

    __tablename__ = "dishes"

    __table_args__ = (
        CheckConstraint(
            "price > 0",
            name="ck_dish_positive_price"
        ),
        CheckConstraint(
            "spice_level BETWEEN 1 AND 5",
            name="ck_dish_spice_level"
        ),
        CheckConstraint(
            "rating BETWEEN 0 AND 5",
            name="ck_dish_rating"
        ),
        CheckConstraint(
            "prep_minutes > 0",
            name="ck_dish_prep_minutes"
        ),
        CheckConstraint(
            "NOT jain_friendly OR veg_type = 'veg'",
            name="ck_dish_jain_vegetarian"
        ),
        Index(
            "ix_dishes_restaurant_diet_price",
            "restaurant_id",
            "veg_type",
            "price"
        ),
        Index(
            "ix_dishes_allergens",
            "allergens",
            postgresql_using="gin"
        ),
    )

    id: Mapped[str] = mapped_column(
        String(10),
        primary_key=True
    )

    restaurant_id: Mapped[str] = mapped_column(
        String(10),
        ForeignKey("restaurants.id"),
        nullable=False
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    veg_type: Mapped[DishDiet] = mapped_column(
        SQLEnum(
            DishDiet,
            name="dish_diet_enum",
            values_callable=lambda enum: [
                item.value for item in enum
            ]
        ),
        nullable=False
    )

    jain_friendly: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )

    spice_level: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False
    )

    allergens: Mapped[list[str]] = mapped_column(
        ARRAY(String(50)),
        default=list,
        nullable=False
    )

    price: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False
    )

    prep_minutes: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    rating: Mapped[Decimal] = mapped_column(
        Numeric(2, 1),
        nullable=False
    )

    restaurant = relationship(
        "Restaurant",
        back_populates="dishes"
    )