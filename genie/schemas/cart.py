from uuid import UUID
from decimal import Decimal

from pydantic import BaseModel, Field


class CartItemResponse(BaseModel):

    id: UUID

    dish_id: str

    name: str

    quantity: int = Field(gt=0)

    unit_price: Decimal

    total_price: Decimal


class CartResponse(BaseModel):

    id: UUID

    user_id: UUID

    restaurant_id: str | None = None

    version: int = Field(ge=1)

    authorized_budget: Decimal | None = None

    items: list[CartItemResponse]

    total_items: int = Field(ge=0)

    subtotal: Decimal = Field(ge=0)

    budget_exceeded: bool