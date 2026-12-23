from uuid import UUID
from decimal import Decimal

from pydantic import BaseModel, Field, ConfigDict


class CartItemCreate(BaseModel):

    dish_id: str

    quantity: int = Field(
        default=1,
        ge=1,
        le=99
    )

    model_config = ConfigDict(extra="forbid")


class CartItemUpdate(BaseModel):

    quantity: int = Field(
        ge=1,
        le=99
    )

    model_config = ConfigDict(extra="forbid")


class CartItemResponse(BaseModel):

    id: UUID
    dish_id: str
    name: str
    quantity: int
    unit_price: Decimal
    total_price: Decimal


class CartResponse(BaseModel):

    id: UUID
    user_id: UUID

    restaurant_id: str | None

    version: int

    authorized_budget: Decimal | None

    items: list[CartItemResponse]

    total_items: int

    subtotal: Decimal

    budget_exceeded: bool