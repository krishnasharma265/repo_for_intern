from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from database.database import get_db
from models.user import User
from services.auth_service import get_current_user

from services.user_service import create_user_profile,get_user_profile,update_user_profile


from schema.user import UserProfileCreate,UserProfileUpdate,UserProfileResponse


router = APIRouter(
    prefix="/users",
    tags=["User Profile"]
)


@router.post("/me/profile",response_model=UserProfileResponse,status_code=status.HTTP_201_CREATED)
async def create_profile(
    data: UserProfileCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):

    return await create_user_profile(
        user.id,
        data,
        db
    )


@router.get("/me/profile",response_model=UserProfileResponse)
async def get_profile(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):

    return await get_user_profile(
        user.id,
        db
    )


@router.patch("/me/profile",response_model=UserProfileResponse)
async def update_profile(
    data: UserProfileUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):

    return await update_user_profile(
        user.id,
        data,
        db
    )