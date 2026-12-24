from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field
import json

class CheckoutItem(BaseModel):

    dish_id: str

    name: str

    quantity: int = Field(gt=0)

    unit_price: Decimal

    total_price: Decimal


class CheckoutPreview(BaseModel):

    cart_id: UUID

    cart_version: int = Field(ge=1)

    restaurant_id: str

    items: list[CheckoutItem]

    subtotal: Decimal

    total_amount: Decimal = Field(gt=0)

    snapshot_hash: str = Field(
        pattern=r"^[a-f0-9]{64}$"
    )

    delivery_address: str

    budget_exceeded: bool

    requires_extra_confirmation: bool




def extract_checkout_preview(
    result: dict
) -> CheckoutPreview:

    structured = (
        result.get("structuredContent")
        or result.get("structured_content")
    )

    if isinstance(structured, dict):

        return CheckoutPreview.model_validate(
            structured
        )

    for block in result.get("content", []):

        if block.get("type") != "text":

            continue

        try:

            data = json.loads(
                block["text"]
            )

            return CheckoutPreview.model_validate(
                data
            )

        except (ValueError, KeyError):

            continue

    raise ValueError(
        "Invalid checkout preview response"
    )