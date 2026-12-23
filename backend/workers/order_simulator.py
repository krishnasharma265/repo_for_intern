import asyncio
import logging


from datetime import datetime, timezone, timedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database.database import SessionLocal

from models.order import (
    Order,
    OrderStatusHistory
)

from models.enums import OrderStatus


logger = logging.getLogger(__name__)

POLL_INTERVAL = 5

BATCH_SIZE = 100


STATUS_TIMELINE = [
    (10, OrderStatus.ACCEPTED),
    (25, OrderStatus.PREPARING),
    (60, OrderStatus.OUT_FOR_DELIVERY),
    (120, OrderStatus.DELIVERED)
]


STATUS_SEQUENCE = [
    OrderStatus.PLACED,
    OrderStatus.ACCEPTED,
    OrderStatus.PREPARING,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED
]


STATUS_MESSAGES = {
    OrderStatus.ACCEPTED:
        "Restaurant has accepted your order",

    OrderStatus.PREPARING:
        "Your food is being prepared",

    OrderStatus.OUT_FOR_DELIVERY:
        "Your order is out for delivery",

    OrderStatus.DELIVERED:
        "Your order has been delivered"
}


def get_pending_transitions(
    current_status: OrderStatus,
    elapsed_seconds: float
):

    if current_status not in STATUS_SEQUENCE:

        return []

    current_index = STATUS_SEQUENCE.index(
        current_status
    )

    pending = []

    for seconds, status in STATUS_TIMELINE:

        target_index = STATUS_SEQUENCE.index(
            status
        )

        if (
            elapsed_seconds >= seconds
            and target_index > current_index
        ):

            pending.append(status)

    return pending

async def update_order_status(
    order: Order,
    db: AsyncSession,
    now: datetime
):

    elapsed_seconds = (
        now - order.created_at
    ).total_seconds()

    pending_statuses = get_pending_transitions(
        order.status,
        elapsed_seconds
    )

    for new_status in pending_statuses:

        order.status = new_status

        history = OrderStatusHistory(
            order_id=order.id,
            status=new_status,
            message=STATUS_MESSAGES[new_status]
        )

        db.add(history)

        # Preserve sequential history insertion.
        await db.flush()

        logger.info(
            "Order %s transitioned to %s",
            order.id,
            new_status.value
        )

    return len(pending_statuses)

from datetime import timedelta

from sqlalchemy import or_, and_


async def process_orders(
    db: AsyncSession
):

    now = datetime.now(timezone.utc)

    conditions = []

    for index, (seconds, status) in enumerate(
        STATUS_TIMELINE
    ):

        previous_status = STATUS_SEQUENCE[index]

        conditions.append(
            and_(
                Order.status == previous_status,
                Order.created_at <= (
                    now - timedelta(seconds=seconds)
                )
            )
        )

    query = (
        select(Order)
        .where(or_(*conditions))
        .order_by(
            Order.created_at.asc(),
            Order.id.asc()
        )
        .limit(BATCH_SIZE)
        .with_for_update(skip_locked=True)
    )

    result = await db.execute(query)

    orders = result.scalars().all()

    total_transitions = 0

    for order in orders:

        transitions = await update_order_status(
            order,
            db,
            now
        )

        total_transitions += transitions

    await db.commit()

    return total_transitions

async def run_order_simulator():

    logger.info("Order simulator started")

    try:

        while True:

            try:

                async with SessionLocal() as db:

                    try:

                        transitions = await process_orders(
                            db
                        )

                        if transitions:

                            logger.info(
                                "Processed %s status transitions",
                                transitions
                            )

                    except Exception:

                        await db.rollback()

                        raise

            except Exception:

                logger.exception(
                    "Order simulator iteration failed"
                )

            await asyncio.sleep(
                POLL_INTERVAL
            )

    except asyncio.CancelledError:

        logger.info("Order simulator stopped")

        raise


async def update_order_status(
    order: Order,
    db: AsyncSession,
    now: datetime
):

    elapsed_seconds = (
        now - order.created_at
    ).total_seconds()

    pending_statuses = get_pending_transitions(
        order.status,
        elapsed_seconds
    )

    for index, new_status in enumerate(pending_statuses):

        order.status = new_status

        history = OrderStatusHistory(
            order_id=order.id,
            status=new_status,
            message=STATUS_MESSAGES[new_status],
            created_at=now + timedelta(
                microseconds=index
            )
        )

        db.add(history)

        logger.info(
            "Order %s transitioned to %s",
            order.id,
            new_status.value
        )

    return len(pending_statuses)