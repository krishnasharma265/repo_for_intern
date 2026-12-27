from uuid import UUID

from fastapi import HTTPException

from sqlalchemy import select, func
from sqlalchemy.orm import contains_eager, joinedload
from sqlalchemy.ext.asyncio import AsyncSession

from services.allergens import canonical_allergen
from services.restaurant_service import travel_minutes
from models.user import UserProfile
from models.restaurant import Restaurant
from models.dish import Dish

from schema.dish import DeliverySearch, DishSearch


async def search_dishes(
    filters: DishSearch,
    db: AsyncSession,
    *, user_id: UUID | None = None
):

    conditions = []

    if isinstance(filters, DeliverySearch) and filters.max_eta_minutes is not None:
        profile = await db.get(UserProfile, user_id) if user_id else None
        if profile is None:
            raise HTTPException(409, "Complete your delivery profile first")
        conditions.extend([
            Restaurant.city == profile.city,
            Dish.prep_minutes + travel_minutes(profile.latitude, profile.longitude) <= filters.max_eta_minutes,
        ])

    if filters.query:

        conditions.append(
            Dish.name.ilike(f"%{filters.query}%")
        )

    if filters.restaurant_id:

        conditions.append(
            Dish.restaurant_id == filters.restaurant_id
        )

    if filters.city:

        conditions.append(
            func.lower(Restaurant.city)
            == filters.city.strip().lower()
        )

    if filters.cuisine:

        conditions.append(
            Restaurant.cuisine.ilike(
                f"%{filters.cuisine}%"
            )
        )

    if filters.veg_type:

        conditions.append(
            Dish.veg_type == filters.veg_type
        )

    if filters.jain_friendly is not None:

        conditions.append(
            Dish.jain_friendly == filters.jain_friendly
        )

    if filters.exclude_allergens:

        allergens = sorted({
            canonical_allergen(item)
            for item in filters.exclude_allergens
            if item.strip()
        })

        if allergens:

            conditions.append(
                Dish.allergens.is_not(None)
            )

            conditions.append(
                ~Dish.allergens.overlap(allergens)
            )

    if filters.min_price is not None:

        conditions.append(
            Dish.price >= filters.min_price
        )

    if filters.max_price is not None:

        conditions.append(
            Dish.price <= filters.max_price
        )

    if filters.min_rating is not None:

        conditions.append(
            Dish.rating >= filters.min_rating
        )

    if filters.min_spice_level is not None:
        conditions.append(Dish.spice_level >= filters.min_spice_level)

    if filters.max_prep_minutes is not None:

        conditions.append(
            Dish.prep_minutes <= filters.max_prep_minutes
        )

    if filters.is_open is not None:

        conditions.append(
            Restaurant.is_open == filters.is_open
        )

    count_query = (
        select(func.count(Dish.id))
        .select_from(Dish)
        .join(
            Restaurant,
            Dish.restaurant_id == Restaurant.id
        )
        .where(*conditions)
    )

    total = await db.scalar(count_query)

    query = (
        select(Dish).options(contains_eager(Dish.restaurant))
        .join(
            Restaurant,
            Dish.restaurant_id == Restaurant.id
        )
        .where(*conditions)
    )

    sorting = {
        "price_asc": Dish.price.asc(),
        "price_desc": Dish.price.desc(),
        "rating": Dish.rating.desc(),
        "prep_time": Dish.prep_minutes.asc()
    }

    query = (
        query
        .order_by(
            sorting[filters.sort_by],
            Dish.id.asc()
        )
        .offset(filters.offset)
        .limit(filters.limit)
    )

    result = await db.execute(query)

    dishes = result.scalars().all()

    return {
        "total": total,
        "limit": filters.limit,
        "offset": filters.offset,
        "dishes": dishes
    }


async def get_dish(
    dish_id: str,
    db: AsyncSession
):

    dish = await db.get(Dish, dish_id, options=[joinedload(Dish.restaurant)])

    if dish is None:

        raise HTTPException(
            status_code=404,
            detail="Dish not found"
        )

    return dish