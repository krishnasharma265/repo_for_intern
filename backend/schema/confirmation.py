from uuid import UUID
from decimal import Decimal
from datetime import datetime

from pydantic import BaseModel, Field, ConfigDict

from schema.cart import CartItemResponse


class CheckoutResponse(BaseModel):

    cart_id: UUID

    cart_version: int

    restaurant_id: str

    items: list[CartItemResponse]

    subtotal: Decimal

    total_amount: Decimal

    snapshot_hash: str

    delivery_address: str

    budget_exceeded: bool

    requires_extra_confirmation: bool


class PendingPreview(CheckoutResponse):
    confirmation_id: UUID
    approval_ref: UUID
    status: str
    expires_at: datetime


class ConfirmationRequest(BaseModel):
    approval_ref: UUID | None = None

    cart_version: int = Field(ge=1)

    snapshot_hash: str = Field(
        min_length=64,
        max_length=64
    )

    approved_amount: Decimal = Field(
        gt=0,
        max_digits=10,
        decimal_places=2
    )

    confirmed: bool

    extra_confirmation: bool = False

    model_config = ConfigDict(extra="forbid")


class ConfirmationResponse(BaseModel):

    confirmation_id: UUID

    cart_id: UUID

    cart_version: int

    total_amount: Decimal

    expires_at: datetime

    status: str