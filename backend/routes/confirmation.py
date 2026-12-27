from fastapi import APIRouter, Depends

from sqlalchemy.ext.asyncio import AsyncSession

from database.database import get_db

from models.user import User

from services.auth_service import require_direct_checkout_user

from services.confirmation_service import (
    preview_checkout,
    confirm_checkout
)

from schema.confirmation import (
    CheckoutResponse,
    PendingPreview,
    ConfirmationRequest,
    ConfirmationResponse
)

from services.auth_service import require_commerce_scope
from core.permissions import Scope


router = APIRouter(
    prefix="/cart",
    tags=["Order Confirmation"]
)


@router.get(
    "/checkout",
    response_model=CheckoutResponse
)
async def checkout(
    user: User = Depends(require_commerce_scope(Scope.CHECKOUT_PREPARE)),
    db: AsyncSession = Depends(get_db)
):

    return await preview_checkout(
        user.id,
        db
    )


@router.post("/preview", response_model=PendingPreview)
async def prepare(
    user: User = Depends(require_commerce_scope(Scope.CHECKOUT_PREPARE)),
    db: AsyncSession = Depends(get_db)
):
    return await preview_checkout(user.id, db, pending=True)


@router.post(
    "/confirm",
    response_model=ConfirmationResponse
)
async def confirm(
    data: ConfirmationRequest,
    user: User = Depends(require_direct_checkout_user),
    db: AsyncSession = Depends(get_db)
):

    return await confirm_checkout(
        user.id,
        data,
        db
    )