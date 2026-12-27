from typing import Annotated
from fastapi import APIRouter, Depends, Query
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from database.database import get_db
from models.user import User
from services.auth_service import require_commerce_scope, bearer_scheme
from core.permissions import Scope
from services.dish_service import (
    search_dishes,
    get_dish
)

from schema.dish import (
    DeliverySearch,
    DishResponse,
    DishSearchResponse
)


router = APIRouter(
    prefix="/dishes",
    tags=["Dishes"]
)


@router.get(
    "/search",
    response_model=DishSearchResponse
)
async def search(
    filters: Annotated[DeliverySearch, Query()],
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_commerce_scope(Scope.MENUS_READ))
):

    if filters.max_eta_minutes is not None:
        await require_commerce_scope(Scope.PROFILE_READ)(user, credentials)

    return await search_dishes(filters, db, user_id=user.id)


@router.get(
    "/{dish_id}",
    response_model=DishResponse
)
async def dish_details(
    dish_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_commerce_scope(Scope.MENUS_READ))
):

    return await get_dish(dish_id, db)