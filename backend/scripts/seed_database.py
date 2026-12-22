import asyncio
import json
import logging

from pathlib import Path
from decimal import Decimal

from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import SessionLocal, engine
from models.restaurant import Restaurant
from models.dish import Dish
from models.enums import DishDiet


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s"
)

logger = logging.getLogger(__name__)


BASE_DIR = Path(__file__).resolve().parents[2]

DATASET_DIR = BASE_DIR / "dataset"

BATCH_SIZE = 500


def load_json(filename: str) -> list[dict]:

    file_path = DATASET_DIR / filename

    if not file_path.is_file():
        raise FileNotFoundError(f"Dataset file not found: {file_path}")

    with open(file_path, "r", encoding="utf-8") as file:
        data = json.load(file, parse_float=Decimal)

    if not isinstance(data, list):
        raise ValueError(
            f"{filename} must contain a JSON array"
        )

    if not all(isinstance(row, dict) for row in data):
        raise ValueError(
            f"{filename} must contain JSON objects"
        )

    logger.info(
        "Loaded %s records from %s",
        len(data),
        filename
    )

    return data


def prepare_restaurants(data: list[dict]) -> list[dict]:

    restaurants = []

    for row in data:

        restaurants.append({
            "id": row["id"],
            "name": row["name"],
            "city": row["city"],
            "cuisine": row["cuisine"],
            "description": row["description"],
            "lat": float(row["lat"]),
            "lng": float(row["lng"]),
            "rating": Decimal(str(row["rating"])),
            "open_hours": row["open_hours"],
            "is_open": row["is_open"],
            "price_band": row["price_band"]
        })

    return restaurants


def prepare_dishes(data: list[dict]) -> list[dict]:

    dishes = []

    for row in data:

        dishes.append({
            "id": row["id"],
            "restaurant_id": row["restaurant_id"],
            "name": row["name"],
            "veg_type": DishDiet(row["veg_type"]),
            "jain_friendly": row["jain_friendly"],
            "spice_level": row["spice_level"],
            "allergens": row["allergens"],
            "price": Decimal(str(row["price"])),
            "prep_minutes": row["prep_minutes"],
            "rating": Decimal(str(row["rating"]))
        })

    return dishes


def validate_dataset(
    restaurants: list[dict],
    dishes: list[dict]
) -> None:

    if not restaurants or not dishes:
        raise ValueError("Dataset cannot be empty")

    restaurant_ids = {
        row["id"] for row in restaurants
    }

    dish_ids = {
        row["id"] for row in dishes
    }

    if len(restaurant_ids) != len(restaurants):
        raise ValueError("Duplicate restaurant IDs found")

    if len(dish_ids) != len(dishes):
        raise ValueError("Duplicate dish IDs found")

    for dish in dishes:

        if dish["restaurant_id"] not in restaurant_ids:

            raise ValueError(
                f"Dish {dish['id']} references an "
                f"unknown restaurant: "
                f"{dish['restaurant_id']}"
            )

        if dish["price"] <= 0:
            raise ValueError(
                f"Invalid price for dish {dish['id']}"
            )

        if not isinstance(dish["allergens"], list):
            raise ValueError(
                f"Invalid allergens for dish {dish['id']}"
            )

        if not all(
            isinstance(item, str)
            for item in dish["allergens"]
        ):
            raise ValueError(
                f"Invalid allergen value for {dish['id']}"
            )

        if (
            dish["jain_friendly"]
            and dish["veg_type"] != DishDiet.VEG
        ):
            raise ValueError(
                f"Invalid Jain classification: {dish['id']}"
            )

    logger.info("Dataset validation successful")


async def bulk_upsert(
    db: AsyncSession,
    model,
    records: list[dict]
) -> None:

    for start in range(0, len(records), BATCH_SIZE):

        batch = records[start:start + BATCH_SIZE]

        stmt = insert(model).values(batch)

        update_columns = {
            column.name: stmt.excluded[column.name]

            for column in model.__table__.columns

            if column.name != "id"
        }

        stmt = stmt.on_conflict_do_update(
            index_elements=["id"],
            set_=update_columns
        )

        await db.execute(stmt)

        logger.info(
            "%s: processed %s/%s records",
            model.__tablename__,
            min(start + BATCH_SIZE, len(records)),
            len(records)
        )


async def verify_database(db: AsyncSession) -> None:

    restaurant_count = await db.scalar(
        select(func.count()).select_from(Restaurant)
    )

    dish_count = await db.scalar(
        select(func.count()).select_from(Dish)
    )

    logger.info("Database verification")
    logger.info("Total restaurants: %s", restaurant_count)
    logger.info("Total dishes: %s", dish_count)

    stmt = (
        select(
            Restaurant.city,
            func.count(Restaurant.id)
        )
        .group_by(Restaurant.city)
        .order_by(Restaurant.city)
    )

    result = await db.execute(stmt)

    for city, count in result.all():
        logger.info("%s: %s restaurants", city, count)


async def seed_database() -> None:

    try:

        raw_restaurants = load_json("restaurants.json")
        raw_dishes = load_json("dishes.json")

        restaurants = prepare_restaurants(raw_restaurants)
        dishes = prepare_dishes(raw_dishes)

        validate_dataset(restaurants, dishes)

        async with SessionLocal() as db:

            async with db.begin():

                await bulk_upsert(
                    db,
                    Restaurant,
                    restaurants
                )

                await bulk_upsert(
                    db,
                    Dish,
                    dishes
                )

            logger.info("Database transaction committed")

            await verify_database(db)

        logger.info("Database seeding completed successfully")

    except Exception:

        logger.exception("Database seeding failed")

        raise

    finally:

        await engine.dispose()


if __name__ == "__main__":

    asyncio.run(seed_database())