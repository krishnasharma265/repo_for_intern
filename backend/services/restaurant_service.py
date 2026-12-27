from fastapi import HTTPException

from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from models.restaurant import Restaurant

from schema.restaurant import (
    RestaurantSearch,
    RestaurantResponse
)


async def delivery_cities(db: AsyncSession) -> list[str]:
    # A closed restaurant still belongs to the service area.
    cities = await db.scalars(select(Restaurant.city).distinct().order_by(Restaurant.city))
    return list(cities)


async def supported_city(db: AsyncSession, value: str) -> str:
    key = " ".join(value.split()).casefold()
    for city in await delivery_cities(db):
        if city.casefold() == key:
            return city
    raise HTTPException(status_code=422, detail="Unsupported delivery city")


def distance_expression(latitude: float, longitude: float):

    cosine = (
        func.cos(func.radians(latitude))
        * func.cos(func.radians(Restaurant.lat))
        * func.cos(
            func.radians(Restaurant.lng)
            - func.radians(longitude)
        )
        + func.sin(func.radians(latitude))
        * func.sin(func.radians(Restaurant.lat))
    )

    return 6371.0 * func.acos(
        func.least(
            1.0,
            func.greatest(-1.0, cosine)
        )
    )


def travel_minutes(latitude: float, longitude: float):
    # Round to metres before rounding travel up to whole minutes. The cosine
    # formula can return a fraction of a metre for identical coordinates.
    metres = func.round(distance_expression(latitude, longitude) * 1000)
    return func.ceil(metres * settings.ROAD_DISTANCE_FACTOR * 0.06 / settings.DELIVERY_SPEED_KMPH)


async def search_restaurants(
    filters: RestaurantSearch,
    db: AsyncSession
):

    conditions = []

    distance = None

    if filters.query:

        pattern = f"%{filters.query}%"

        conditions.append(
            or_(
                Restaurant.name.ilike(pattern),
                Restaurant.description.ilike(pattern)
            )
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

    if filters.min_rating is not None:

        conditions.append(
            Restaurant.rating >= filters.min_rating
        )

    if filters.price_band is not None:

        conditions.append(
            Restaurant.price_band == filters.price_band
        )

    if filters.is_open is not None:

        conditions.append(
            Restaurant.is_open == filters.is_open
        )

    if filters.latitude is not None:

        distance = distance_expression(
            filters.latitude,
            filters.longitude
        )

        if filters.radius_km is not None:

            conditions.append(
                distance <= filters.radius_km
            )

    count_query = (
        select(func.count(Restaurant.id))
        .where(*conditions)
    )

    total = await db.scalar(count_query)

    query = select(Restaurant).where(*conditions)

    if distance is not None:

        query = query.add_columns(
            distance.label("distance_km")
        )

    if filters.sort_by == "rating":

        query = query.order_by(
            Restaurant.rating.desc()
        )

    elif filters.sort_by == "price":

        query = query.order_by(
            Restaurant.price_band.asc()
        )

    elif filters.sort_by == "distance":

        query = query.order_by(distance.asc())

    query = (
        query
        .order_by(Restaurant.id.asc())
        .offset(filters.offset)
        .limit(filters.limit)
    )

    result = await db.execute(query)

    restaurants = []

    if distance is not None:

        for restaurant, distance_km in result.all():

            response = RestaurantResponse.model_validate(
                restaurant
            )

            response.distance_km = round(
                float(distance_km), 2
            )

            restaurants.append(response)

    else:

        restaurants = result.scalars().all()

    return {
        "total": total,
        "limit": filters.limit,
        "offset": filters.offset,
        "restaurants": restaurants
    }


async def get_restaurant(
    restaurant_id: str,
    db: AsyncSession
):

    restaurant = await db.get(
        Restaurant,
        restaurant_id
    )

    if restaurant is None:

        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    return restaurant