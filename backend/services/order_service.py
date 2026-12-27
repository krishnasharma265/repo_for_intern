from core.config import settings
from workers.order_simulator import update_order_status
from uuid import UUID
from decimal import Decimal
from datetime import datetime, timezone

from fastapi import HTTPException

from sqlalchemy import select, delete, func
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from models.order import (
    Order,
    OrderItem,
    OrderStatusHistory
)

from models.cart import CartItem

from models.user import User, UserProfile

from models.dish import Dish
from models.restaurant import Restaurant


from models.enums import (
    OrderStatus,
    ConfirmationStatus
)

from schema.order import (
    OrderCreate,
    OrderSearch,
    OrderResponse
)

from services.restaurant_service import travel_minutes
from services.confirmation_service import (
    validate_order_confirmation
)


async def get_order_by_confirmation(
    user_id: UUID,
    confirmation_id: UUID,
    db: AsyncSession
):

    result = await db.execute(
        select(Order)
        .options(
            selectinload(Order.items)
        )
        .where(
            Order.user_id == user_id,
            Order.confirmation_id == confirmation_id
        )
    )

    return result.scalar_one_or_none()


async def calculate_eta(
    snapshot: dict,
    db: AsyncSession
):

    dish_ids = [
        item["dish_id"]
        for item in snapshot["items"]
    ]

    max_prep_time = await db.scalar(
        select(func.max(Dish.prep_minutes))
        .where(Dish.id.in_(dish_ids))
    )

    location = snapshot["delivery"]
    delivery_time = await db.scalar(select(travel_minutes(
        location["latitude"], location["longitude"]
    )).where(Restaurant.id == snapshot["restaurant_id"]))

    return int(max_prep_time or 0) + int(delivery_time)


async def place_order(
    user_id: UUID,
    data: OrderCreate,
    db: AsyncSession,
    *,
    delegated: bool = False
):

    try:

        # 1. Lock user to serialize order and cart operations.

        await db.execute(
            select(User.id)
            .where(User.id == user_id)
            .with_for_update()
        )

        # 2. Check idempotency.

        existing_order = await get_order_by_confirmation(
            user_id,
            data.confirmation_id,
            db
        )

        if existing_order is not None:
            # Only the direct browser can recover a lost placement response.
            if delegated:
                raise HTTPException(status_code=409, detail="Confirmation already used")


            response = OrderResponse.model_validate(
                existing_order
            )

            await db.commit()

            return response

        # 3. Validate confirmation.

        confirmation, cart, snapshot = (
            await validate_order_confirmation(
                user_id,
                data.confirmation_id,
                db
            )
        )

        # 4. Retrieve user preferences.

        profile = await db.get(
            UserProfile,
            user_id
        )

        if profile is None:

            raise HTTPException(
                status_code=409,
                detail="Delivery profile is missing"
            )

        constraints_snapshot = {
            "diet": profile.diet.value,
            "allergens": list(profile.allergens),
            "budget": str(profile.budget),
            "latitude": profile.latitude,
            "longitude": profile.longitude
        }

        # 5. Calculate ETA.

        eta_minutes = await calculate_eta(
            snapshot,
            db
        )

        # 6. Create order.

        order = Order(
            user_id=user_id,
            restaurant_id=cart.restaurant_id,
            confirmation_id=confirmation.id,
            status=OrderStatus.PLACED,
            total_amount=Decimal(
                snapshot["total_amount"]
            ),
            delivery_address=(
                snapshot["delivery"]["address"]
            ),
            delivery_city=(
                snapshot["delivery"]["city"]
            ),
            estimated_delivery_minutes=eta_minutes,
            constraints_snapshot=constraints_snapshot
        )

        db.add(order)

        await db.flush()

        # 7. Create order items.

        for item in snapshot["items"]:

            order_item = OrderItem(
                order_id=order.id,
                dish_id=item["dish_id"],
                dish_name=item["name"],
                quantity=item["quantity"],
                unit_price=Decimal(
                    item["unit_price"]
                ),
                dish_snapshot=item
            )

            db.add(order_item)

        # 8. Create initial status history.

        history = OrderStatusHistory(
            order_id=order.id,
            status=OrderStatus.PLACED,
            message="Order placed successfully"
        )

        db.add(history)

        # 9. Consume confirmation.

        confirmation.status = ConfirmationStatus.CONSUMED

        confirmation.consumed_at = datetime.now(
            timezone.utc
        )

        # 10. Clear cart items.

        await db.execute(
            delete(CartItem)
            .where(
                CartItem.cart_id == cart.id
            )
        )

        # 11. Reset cart.

        cart.restaurant_id = None

        cart.authorized_budget = None

        cart.version += 1

        await db.flush()

        # 12. Load complete order response.

        result = await db.execute(
            select(Order)
            .options(
                selectinload(Order.items)
            )
            .where(Order.id == order.id)
            .execution_options(
                populate_existing=True
            )
        )

        created_order = result.scalar_one()

        response = OrderResponse.model_validate(
            created_order
        )

        # 13. Commit all operations together.

        await db.commit()

        return response

    except Exception:

        await db.rollback()

        raise

async def get_order(
    user_id: UUID,
    order_id: UUID,
    db: AsyncSession
):

    query = (
        select(Order)
        .options(
            selectinload(Order.items)
        )
        .where(
            Order.id == order_id,
            Order.user_id == user_id
        )
    )

    if settings.APP_ENV.lower() == "production":
        query = query.with_for_update().execution_options(populate_existing=True)
    result = await db.execute(query)
    order = result.scalar_one_or_none()

    if order is None:

        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    if settings.APP_ENV.lower() == "production":
        await update_order_status(order, db, datetime.now(timezone.utc))
        await db.commit()

    return order

async def get_orders(
    user_id: UUID,
    filters: OrderSearch,
    db: AsyncSession
):

    if settings.APP_ENV.lower() == "production":
        result = await db.execute(
            select(Order).where(
                Order.user_id == user_id,
                Order.status.in_([OrderStatus.PLACED, OrderStatus.ACCEPTED,
                                  OrderStatus.PREPARING, OrderStatus.OUT_FOR_DELIVERY])
            ).order_by(Order.id).with_for_update().execution_options(populate_existing=True)
        )
        now = datetime.now(timezone.utc)
        for order in result.scalars().all():
            await update_order_status(order, db, now)
        await db.commit()

    conditions = [
        Order.user_id == user_id
    ]

    if filters.status is not None:

        conditions.append(
            Order.status == filters.status
        )

    count_query = (
        select(func.count(Order.id))
        .where(*conditions)
    )

    total = await db.scalar(
        count_query
    )

    query = (
        select(
            Order.id, Order.restaurant_id, Order.status,
            Order.total_amount, Order.created_at,
            Restaurant.name.label("restaurant_name"),
        )
        .outerjoin(Restaurant, Restaurant.id == Order.restaurant_id)
        .where(*conditions)
        .order_by(
            Order.created_at.desc(),
            Order.id.desc()
        )
        .offset(filters.offset)
        .limit(filters.limit)
    )

    result = await db.execute(query)

    orders = result.mappings().all()

    return {
        "total": total,
        "limit": filters.limit,
        "offset": filters.offset,
        "orders": orders
    }


async def get_order_status(
    user_id: UUID,
    order_id: UUID,
    db: AsyncSession
):

    query = (
        select(Order)
        .where(
            Order.id == order_id,
            Order.user_id == user_id
        )
    )

    if settings.APP_ENV.lower() == "production":
        query = query.with_for_update().execution_options(populate_existing=True)
    result = await db.execute(query)
    order = result.scalar_one_or_none()

    if order is None:
        raise HTTPException(
            status_code=404,
            detail="Order not found"
        )

    if settings.APP_ENV.lower() == "production":
        await update_order_status(order, db, datetime.now(timezone.utc))
        await db.commit()

    result = await db.execute(
        select(OrderStatusHistory)
        .where(
            OrderStatusHistory.order_id == order.id
        )
        .order_by(
            OrderStatusHistory.created_at.asc(),
            OrderStatusHistory.id.asc()
        )
    )

    history = result.scalars().all()

    return {
        "order_id": order.id,
        "status": order.status,
        "eta_minutes": order.eta_minutes,
        "history": history
    }


async def cancel_order(user_id: UUID, order_id: UUID, db: AsyncSession):
    try:
        result = await db.execute(
            select(Order).options(selectinload(Order.items))
            .where(Order.id == order_id, Order.user_id == user_id)
            .with_for_update().execution_options(populate_existing=True)
        )
        order = result.scalar_one_or_none()
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found")
        if settings.APP_ENV.lower() == "production":
            await update_order_status(order, db, datetime.now(timezone.utc))
            if order.status not in {OrderStatus.PLACED, OrderStatus.ACCEPTED, OrderStatus.CANCELLED}:
                await db.commit()
                raise HTTPException(status_code=409, detail="Order can no longer be cancelled")
        if order.status == OrderStatus.CANCELLED:
            response = OrderResponse.model_validate(order)
            await db.commit()
            return response
        if order.status not in {OrderStatus.PLACED, OrderStatus.ACCEPTED}:
            raise HTTPException(status_code=409, detail="Order can no longer be cancelled")
        order.status = OrderStatus.CANCELLED
        db.add(OrderStatusHistory(order_id=order.id, status=OrderStatus.CANCELLED,
                                  message="Order cancelled by user"))
        await db.flush()
        response = OrderResponse.model_validate(order)
        await db.commit()
        return response
    except Exception:
        await db.rollback()
        raise