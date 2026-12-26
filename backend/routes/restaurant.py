from typing import Annotated

from fastapi import APIRouter, Depends, Query

from sqlalchemy.ext.asyncio import AsyncSession

from database.database import get_db

from models.user import User

from services.auth_service import get_current_user

from services.restaurant_service import (
    delivery_cities,
    search_restaurants,
    get_restaurant
)

from schema.restaurant import (
    RestaurantSearch,
    RestaurantResponse,
    RestaurantSearchResponse
)
from schema.dish import (
    DishSearch,
    DishSearchResponse
)

from services.dish_service import search_dishes
from services.auth_service import require_commerce_scope
from core.permissions import Scope



router = APIRouter(
    prefix="/restaurants",
    tags=["Restaurants"]
)


@router.get(
    "",
    response_model=RestaurantSearchResponse
)
async def search(
    filters: Annotated[RestaurantSearch, Query()],
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_commerce_scope(Scope.RESTAURANTS_READ))
):

    return await search_restaurants(filters, db)


@router.get("/locations/cities", response_model=list[str])
async def cities(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_commerce_scope(Scope.RESTAURANTS_READ))
):
    return await delivery_cities(db)


@router.get(
    "/{restaurant_id}",
    response_model=RestaurantResponse
)
async def restaurant_details(
    restaurant_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_commerce_scope(Scope.RESTAURANTS_READ))
):

    return await get_restaurant(
        restaurant_id,
        db
    )



@router.get(
    "/{restaurant_id}/menu",
    response_model=DishSearchResponse
)
async def restaurant_menu(
    restaurant_id: str,
    filters: Annotated[DishSearch, Query()],
    db: AsyncSession = Depends(get_db),
    user: User = Depends(require_commerce_scope(Scope.MENUS_READ))
):

    await get_restaurant(restaurant_id, db)

    filters = filters.model_copy(
        update={
            "restaurant_id": restaurant_id,
            "is_open": None
        }
    )

    return await search_dishes(filters, db)