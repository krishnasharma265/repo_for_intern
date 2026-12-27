from uuid import UUID

from fastapi import HTTPException, status

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from models.user import UserProfile
from services.allergens import canonical_allergen
from services.restaurant_service import supported_city, delivery_cities

from schema.user import UserProfileCreate,UserProfileUpdate



def normalize_allergens(allergens: list[str]):

    normalized = set()

    for allergen in allergens:

        allergen = canonical_allergen(allergen)

        if not allergen or len(allergen) > 50:

            raise HTTPException(
                status_code=422,
                detail="Invalid allergen name"
            )

        normalized.add(allergen)

    return sorted(normalized)


async def create_user_profile(
    user_id: UUID,
    data: UserProfileCreate,
    db: AsyncSession
):

    existing_profile = await db.get(
        UserProfile,
        user_id
    )

    if existing_profile is not None:

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User profile already exists"
        )

    profile_data = data.model_dump()
    profile_data["city"] = await supported_city(db, data.city)

    profile_data["allergens"] = normalize_allergens(data.allergens)

    profile = UserProfile(
        user_id=user_id,
        **profile_data
    )

    try:

        db.add(profile)
        await db.commit()

    except IntegrityError:

        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unable to create user profile"
        )

    await db.refresh(profile)

    return profile


async def get_user_profile(
    user_id: UUID,
    db: AsyncSession
):

    profile = await db.get(UserProfile,user_id)

    if profile is None:

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found"
        )

    profile.delivery_city_supported = any(
        city.casefold() == " ".join(profile.city.split()).casefold()
        for city in await delivery_cities(db)
    )
    return profile


async def update_user_profile(
    user_id: UUID,
    data: UserProfileUpdate,
    db: AsyncSession
):

    profile = await get_user_profile(
        user_id,
        db
    )

    update_data = data.model_dump(
        exclude_unset=True
    )

    if not update_data:
        return profile

    for field, value in update_data.items():

        if value is None:

            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be null"
            )

    if "allergens" in update_data:

        update_data["allergens"] = normalize_allergens(update_data["allergens"])

    location_fields = {
        "city",
        "address",
        "latitude",
        "longitude"
    }

    provided_fields = location_fields.intersection(update_data)

    if provided_fields and provided_fields != location_fields:

        raise HTTPException(
            status_code=422,
            detail=(
                "Provide city, address, latitude and "
                "longitude together when updating location"
            )
        )

    if provided_fields:
        update_data["city"] = await supported_city(db, update_data["city"])
        profile.delivery_city_supported = True

    for field, value in update_data.items():

        setattr(profile, field, value)

    try:

        await db.commit()

    except IntegrityError:

        await db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Unable to update user profile"
        )

    await db.refresh(profile)

    return profile