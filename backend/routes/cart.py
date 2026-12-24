from fastapi import APIRouter, Depends

from sqlalchemy.ext.asyncio import AsyncSession

from database.database import get_db

from models.user import User

from services.auth_service import get_current_user

from schema.cart import (
    CartItemCreate,
    CartItemUpdate,
    CartResponse
)

from services.cart_service import (
    get_cart,
    add_cart_item,
    update_cart_item,
    remove_cart_item,
    clear_cart
)
from services.auth_service import require_commerce_scope
from core.permissions import Scope

router = APIRouter(
    prefix="/cart",
    tags=["Cart"]
)


@router.get("", response_model=CartResponse)
async def retrieve_cart(
    user: User = Depends(require_commerce_scope(Scope.CART_READ)),
    db: AsyncSession = Depends(get_db)
):

    return await get_cart(
        user.id,
        db
    )


@router.post("/items", response_model=CartResponse)
async def add_item(
    data: CartItemCreate,
    user: User = Depends(require_commerce_scope(Scope.CART_WRITE)),
    db: AsyncSession = Depends(get_db)
):

    return await add_cart_item(
        user.id,
        data,
        db
    )


@router.patch(
    "/items/{dish_id}",
    response_model=CartResponse
)
async def update_item(
    dish_id: str,
    data: CartItemUpdate,
    user: User = Depends(require_commerce_scope(Scope.CART_WRITE)),
    db: AsyncSession = Depends(get_db)
):

    return await update_cart_item(
        user.id,
        dish_id,
        data,
        db
    )


@router.delete(
    "/items/{dish_id}",
    response_model=CartResponse
)
async def remove_item(
    dish_id: str,
    user: User = Depends(require_commerce_scope(Scope.CART_WRITE)),
    db: AsyncSession = Depends(get_db)
):

    return await remove_cart_item(
        user.id,
        dish_id,
        db
    )


@router.delete("", response_model=CartResponse)
async def empty_cart(
    user: User = Depends(require_commerce_scope(Scope.CART_WRITE)),
    db: AsyncSession = Depends(get_db)
):

    return await clear_cart(
        user.id,
        db
    )