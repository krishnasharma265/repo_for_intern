from uuid import UUID
from typing import Annotated
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from database.database import get_db
from models.user import User
from services.auth_service import require_commerce_scope, get_current_user, is_delegated_checkout
from core.permissions import Scope
from services.order_service import (
    place_order,
    get_order,
    get_orders,
    get_order_status,
    cancel_order
)

from schema.order import (
    OrderCreate,
    OrderResponse,
    OrderSearch,
    OrderListResponse,
    OrderStatusResponse
)


router = APIRouter(
    prefix="/orders",
    tags=["Orders"]
)


@router.post(
    "",
    response_model=OrderResponse
)
async def create_order(
    data: OrderCreate,
    user: User = Depends(require_commerce_scope(Scope.ORDERS_CREATE)),
    db: AsyncSession = Depends(get_db),
    delegated: bool = Depends(is_delegated_checkout)
):

    return await place_order(
        user.id,
        data,
        db,
        delegated=delegated
    )


@router.get(
    "",
    response_model=OrderListResponse
)
async def order_history(
    filters: Annotated[OrderSearch, Query()],
    user: User = Depends(require_commerce_scope(Scope.ORDERS_READ)),
    db: AsyncSession = Depends(get_db)
):

    return await get_orders(
        user.id,
        filters,
        db
    )


@router.get(
    "/{order_id}",
    response_model=OrderResponse
)
async def order_details(
    order_id: UUID,
    user: User = Depends(require_commerce_scope(Scope.ORDERS_READ)),
    db: AsyncSession = Depends(get_db)
):

    return await get_order(
        user.id,
        order_id,
        db
    )


@router.get(
    "/{order_id}/status",
    response_model=OrderStatusResponse
)
async def order_status(
    order_id: UUID,
    user: User = Depends(require_commerce_scope(Scope.ORDERS_READ)),
    db: AsyncSession = Depends(get_db)
):

    return await get_order_status(
        user.id,
        order_id,
        db
    )

@router.post("/{order_id}/cancel", response_model=OrderResponse)
async def cancel(order_id: UUID,
                 user: User = Depends(require_commerce_scope(Scope.ORDERS_CANCEL)),
                 db: AsyncSession = Depends(get_db)):
    return await cancel_order(user.id, order_id, db)