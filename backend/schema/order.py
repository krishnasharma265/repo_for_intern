from uuid import UUID
from decimal import Decimal
from datetime import datetime

from pydantic import BaseModel, Field, ConfigDict

from models.enums import OrderStatus


class OrderCreate(BaseModel):

    confirmation_id: UUID

    model_config = ConfigDict(extra="forbid")


class OrderItemResponse(BaseModel):

    id: UUID

    dish_id: str

    dish_name: str

    quantity: int

    unit_price: Decimal

    subtotal: Decimal

    model_config = ConfigDict(
        from_attributes=True
    )


class OrderStatusHistoryResponse(BaseModel):

    status: OrderStatus

    message: str | None = None

    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True
    )


class OrderResponse(BaseModel):

    id: UUID

    user_id: UUID

    restaurant_id: str

    confirmation_id: UUID

    status: OrderStatus

    total_amount: Decimal

    delivery_address: str

    delivery_city: str

    eta_minutes: int

    created_at: datetime

    items: list[OrderItemResponse]

    model_config = ConfigDict(
        from_attributes=True
    )


class OrderSummaryResponse(BaseModel):

    restaurant_name: str | None = None

    id: UUID

    restaurant_id: str

    status: OrderStatus

    total_amount: Decimal

    created_at: datetime

    model_config = ConfigDict(
        from_attributes=True
    )


class OrderSearch(BaseModel):

    status: OrderStatus | None = None

    limit: int = Field(
        default=20,
        ge=1,
        le=100
    )

    offset: int = Field(
        default=0,
        ge=0
    )


class OrderListResponse(BaseModel):

    total: int

    limit: int

    offset: int

    orders: list[OrderSummaryResponse]


class OrderStatusResponse(BaseModel):

    order_id: UUID

    status: OrderStatus

    eta_minutes: int

    history: list[OrderStatusHistoryResponse]