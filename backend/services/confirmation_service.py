import json
import hashlib
import hmac

from uuid import UUID, uuid4
from decimal import Decimal
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models.cart import CartItem
from models.dish import Dish
from models.restaurant import Restaurant
from models.user import UserProfile
from models.confirmation import OrderConfirmation

from services.cart_service import (
    get_or_create_cart,
    build_cart_response
)

from schema.confirmation import ConfirmationRequest
from models.enums import ConfirmationStatus

CONFIRMATION_EXPIRY_MINUTES = 5

HIGH_VALUE_THRESHOLD = Decimal("2000.00")



def generate_snapshot_hash(snapshot: dict) -> str:

    serialized = json.dumps(
        snapshot,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False
    )

    return hashlib.sha256(
        serialized.encode("utf-8")
    ).hexdigest()

async def build_checkout_snapshot(
    cart,
    db: AsyncSession
):

    # Revalidate the joined dishes and restaurant without per-item reads.
    cart_data = await build_cart_response(cart, db, checkout=True)

    if not cart_data["items"]:

        raise HTTPException(
            status_code=409,
            detail="Cart is empty"
        )

    profile = await db.get(
        UserProfile,
        cart.user_id
    )

    if profile is None:

        raise HTTPException(
            status_code=409,
            detail="Complete your delivery profile first"
        )

    items = []

    for item in cart_data["items"]:

        items.append({
            "dish_id": item["dish_id"],
            "name": item["name"],
            "quantity": item["quantity"],
            "unit_price": str(item["unit_price"]),
            "total_price": str(item["total_price"])
        })

    items.sort(
        key=lambda item: item["dish_id"]
    )

    subtotal = cart_data["subtotal"]

    total_amount = subtotal

    snapshot = {
        "cart_id": str(cart.id),
        "user_id": str(cart.user_id),
        "cart_version": cart.version,
        "restaurant_id": cart.restaurant_id,
        "items": items,
        "subtotal": str(subtotal),
        "total_amount": str(total_amount),
        "delivery": {
            "city": profile.city,
            "address": profile.address,
            "latitude": profile.latitude,
            "longitude": profile.longitude
        }
    }

    return snapshot, cart_data

async def preview_checkout(
    user_id: UUID,
    db: AsyncSession,
    *, pending: bool = False
):

    cart = await get_or_create_cart(
        user_id,
        db
    )

    snapshot, cart_data = await build_checkout_snapshot(
        cart,
        db
    )

    snapshot_hash = generate_snapshot_hash(
        snapshot
    )

    total_amount = Decimal(
        snapshot["total_amount"]
    )

    response = {
        "cart_id": cart.id,
        "cart_version": cart.version,
        "restaurant_id": cart.restaurant_id,
        "items": cart_data["items"],
        "subtotal": cart_data["subtotal"],
        "total_amount": total_amount,
        "snapshot_hash": snapshot_hash,
        "delivery_address": snapshot["delivery"]["address"],
        "budget_exceeded": cart_data["budget_exceeded"],
        "requires_extra_confirmation": (
            total_amount > HIGH_VALUE_THRESHOLD
        )
    }

    if pending:
        # This public link reference cannot be submitted to /orders. Keep it
        # outside the hashed checkout data and discard it on approval.
        approval_ref = str(uuid4())
        confirmation = OrderConfirmation(
            user_id=user_id, cart_id=cart.id, cart_version=cart.version,
            total_amount=total_amount, snapshot_hash=snapshot_hash,
            cart_snapshot={"approval_ref": approval_ref, "snapshot": snapshot},
            status=ConfirmationStatus.PENDING,
            requires_extra_confirmation=response["requires_extra_confirmation"],
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=CONFIRMATION_EXPIRY_MINUTES),
        )
        db.add(confirmation)
        await db.flush()
        response.update(
            confirmation_id=confirmation.id, approval_ref=approval_ref,
            status="pending", expires_at=confirmation.expires_at,
        )

    await db.commit()

    return response

async def confirm_checkout(
    user_id: UUID,
    data: ConfirmationRequest,
    db: AsyncSession
):

    if not data.confirmed:

        raise HTTPException(
            status_code=400,
            detail="Explicit user confirmation is required"
        )

    cart = await get_or_create_cart(
        user_id,
        db
    )

    # Validate cart version.

    if cart.version != data.cart_version:

        raise HTTPException(
            status_code=409,
            detail="Cart has changed. Review checkout again"
        )

    snapshot, _ = await build_checkout_snapshot(
        cart,
        db
    )

    current_hash = generate_snapshot_hash(
        snapshot
    )

    # Validate snapshot.

    if not hmac.compare_digest(
        current_hash,
        data.snapshot_hash
    ):

        raise HTTPException(
            status_code=409,
            detail="Checkout details have changed"
        )

    total_amount = Decimal(
        snapshot["total_amount"]
    )

    # Validate approved amount.

    if total_amount != data.approved_amount:

        raise HTTPException(
            status_code=409,
            detail="Approved amount does not match order total"
        )

    # High-value order protection.

    if (
        total_amount > HIGH_VALUE_THRESHOLD
        and not data.extra_confirmation
    ):

        raise HTTPException(
            status_code=409,
            detail="Additional confirmation required for high-value order"
        )

    now = datetime.now(timezone.utc)

    requires_extra = total_amount > HIGH_VALUE_THRESHOLD

    if data.approval_ref is None:
        confirmation = OrderConfirmation(
            user_id=user_id, cart_id=cart.id, cart_version=cart.version,
            total_amount=total_amount, cart_snapshot=snapshot, snapshot_hash=current_hash,
            requires_extra_confirmation=requires_extra,
            expires_at=now + timedelta(minutes=CONFIRMATION_EXPIRY_MINUTES),
        )
    else:
        confirmation = await db.scalar(select(OrderConfirmation).where(
            OrderConfirmation.cart_snapshot["approval_ref"].astext == str(data.approval_ref),
            OrderConfirmation.user_id == user_id,
        ).with_for_update())
        if confirmation is None:
            raise HTTPException(404, "Confirmation not found")
        now = datetime.now(timezone.utc)
        if (confirmation.status != ConfirmationStatus.PENDING
                or confirmation.consumed_at is not None
                or confirmation.expires_at <= now
                or confirmation.cart_id != cart.id
                or confirmation.cart_version != cart.version
                or confirmation.snapshot_hash != current_hash
                or confirmation.total_amount != total_amount):
            raise HTTPException(409, "Preview is no longer valid")
        confirmation.cart_snapshot = snapshot

    confirmation.status = ConfirmationStatus.CONFIRMED
    confirmation.extra_confirmed_at = now if requires_extra else None

    cart.authorized_budget = total_amount

    db.add(confirmation)

    await db.flush()

    response = {
        "confirmation_id": confirmation.id,
        "cart_id": cart.id,
        "cart_version": cart.version,
        "total_amount": total_amount,
        "expires_at": confirmation.expires_at,
        "status": "confirmed"
    }

    await db.commit()

    return response

async def lock_checkout_data(
    user_id: UUID,
    cart,
    db: AsyncSession
):

    await db.execute(
        select(UserProfile)
        .where(UserProfile.user_id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )

    if cart.restaurant_id is not None:

        await db.execute(
            select(Restaurant)
            .where(
                Restaurant.id == cart.restaurant_id
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )

    dish_ids = (
        select(CartItem.dish_id)
        .where(CartItem.cart_id == cart.id)
    )

    await db.execute(
        select(Dish)
        .where(Dish.id.in_(dish_ids))
        .order_by(Dish.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )

async def validate_order_confirmation(
    user_id: UUID,
    confirmation_id: UUID,
    db: AsyncSession
):

    # Maintain the same locking order as cart operations.

    cart = await get_or_create_cart(
        user_id,
        db
    )

    result = await db.execute(
        select(OrderConfirmation)
        .where(
            OrderConfirmation.id == confirmation_id,
            OrderConfirmation.user_id == user_id
        )
        .with_for_update()
    )

    confirmation = result.scalar_one_or_none()

    if confirmation is None:

        raise HTTPException(
            status_code=404,
            detail="Confirmation not found"
        )

    if (
        confirmation.status != ConfirmationStatus.CONFIRMED
        or confirmation.consumed_at is not None
    ):

        raise HTTPException(
            status_code=409,
            detail="Confirmation is no longer valid"
        )

    if confirmation.cart_id != cart.id:

        raise HTTPException(
            status_code=409,
            detail="Confirmation belongs to another cart"
        )

    if confirmation.cart_version != cart.version:

        raise HTTPException(
            status_code=409,
            detail="Cart has changed since confirmation"
        )

    await lock_checkout_data(
        user_id=user_id,
        cart=cart,
        db=db
    )
    
    snapshot, _ = await build_checkout_snapshot(
        cart,
        db
    )

    current_hash = generate_snapshot_hash(
        snapshot
    )

    if not hmac.compare_digest(
        current_hash,
        confirmation.snapshot_hash
    ):

        raise HTTPException(
            status_code=409,
            detail="Order details have changed"
        )

    current_total = Decimal(
        snapshot["total_amount"]
    )

    if (
        current_total != confirmation.total_amount
        or cart.authorized_budget is None
        or current_total > cart.authorized_budget
    ):

        raise HTTPException(
            status_code=409,
            detail="Order amount is not authorized"
        )

    if (
        (
            confirmation.requires_extra_confirmation
            or current_total > HIGH_VALUE_THRESHOLD
        )
        and confirmation.extra_confirmed_at is None
    ):

        raise HTTPException(
            status_code=409,
            detail="Additional confirmation is required"
        )

    # A lock wait may outlast the approval window. Check after revalidation.
    now = datetime.now(timezone.utc)

    if confirmation.expires_at <= now:

        raise HTTPException(
            status_code=409,
            detail="Confirmation has expired"
        )

    return confirmation, cart, snapshot