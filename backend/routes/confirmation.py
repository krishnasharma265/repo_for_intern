from fastapi import APIRouter, Depends

from sqlalchemy.ext.asyncio import AsyncSession

from database.database import get_db

from models.user import User

from services.auth_service import get_current_user

from services.confirmation_service import (
    preview_checkout,
    confirm_checkout
)

from schema.confirmation import (
    CheckoutResponse,
    ConfirmationRequest,
    ConfirmationResponse
)


router = APIRouter(
    prefix="/cart",
    tags=["Order Confirmation"]
)


@router.get(
    "/checkout",
    response_model=CheckoutResponse
)
async def checkout(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):

    return await preview_checkout(
        user.id,
        db
    )


@router.post(
    "/confirm",
    response_model=ConfirmationResponse
)
async def confirm(
    data: ConfirmationRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):

    return await confirm_checkout(
        user.id,
        data,
        db
    )