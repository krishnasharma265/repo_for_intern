from uuid import UUID
from decimal import Decimal

from fastapi import HTTPException

from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from models.cart import Cart, CartItem
from models.dish import Dish
from models.restaurant import Restaurant
from models.user import User, UserProfile

from schema.cart import (
    CartItemCreate,
    CartItemUpdate
)

async def get_or_create_cart(
    user_id: UUID,
    db: AsyncSession
):

    # Lock the user row to serialize cart operations.
    await db.execute(
        select(User.id)
        .where(User.id == user_id)
        .with_for_update()
    )

    result = await db.execute(
        select(Cart)
        .where(Cart.user_id == user_id)
        .with_for_update()
    )

    cart = result.scalar_one_or_none()

    if cart is None:

        cart = Cart(
            user_id=user_id,
            version=1
        )

        db.add(cart)

        await db.flush()

    return cart

async def build_cart_response(
    cart: Cart,
    db: AsyncSession
):

    result = await db.execute(
        select(CartItem, Dish)
        .join(
            Dish,
            CartItem.dish_id == Dish.id
        )
        .where(
            CartItem.cart_id == cart.id
        )
        .order_by(CartItem.id)
    )

    rows = result.all()

    items = []

    subtotal = Decimal("0.00")

    total_items = 0

    for item, dish in rows:

        total_price = dish.price * item.quantity

        subtotal += total_price

        total_items += item.quantity

        items.append({
            "id": item.id,
            "dish_id": dish.id,
            "name": dish.name,
            "quantity": item.quantity,
            "unit_price": dish.price,
            "total_price": total_price
        })

    profile = await db.get(
        UserProfile,
        cart.user_id
    )

    budget_exceeded = (
        profile is not None
        and subtotal > profile.budget
    )

    return {
        "id": cart.id,
        "user_id": cart.user_id,
        "restaurant_id": cart.restaurant_id,
        "version": cart.version,
        "authorized_budget": cart.authorized_budget,
        "items": items,
        "total_items": total_items,
        "subtotal": subtotal,
        "budget_exceeded": budget_exceeded
    }

async def validate_dish(
    user_id: UUID,
    dish_id: str,
    db: AsyncSession
):

    dish = await db.get(Dish, dish_id)

    if dish is None:

        raise HTTPException(
            status_code=404,
            detail="Dish not found"
        )

    restaurant = await db.get(
        Restaurant,
        dish.restaurant_id
    )

    if restaurant is None or not restaurant.is_open:

        raise HTTPException(
            status_code=409,
            detail="Restaurant is currently unavailable"
        )

    profile = await db.get(
        UserProfile,
        user_id
    )

    if profile is not None:

        if profile.city.lower() != restaurant.city.lower():

            raise HTTPException(
                status_code=409,
                detail="Restaurant is outside your delivery city"
            )

        user_allergens = {
            allergen.strip().lower()
            for allergen in profile.allergens
        }

        if user_allergens and dish.allergens is None:

            raise HTTPException(
                status_code=409,
                detail="Dish allergen information is unavailable"
            )

        dish_allergens = {
            allergen.strip().lower()
            for allergen in (dish.allergens or [])
        }

        conflicts = user_allergens.intersection(
            dish_allergens
        )

        if conflicts:

            raise HTTPException(
                status_code=409,
                detail={
                    "message": "Dish contains recorded allergens",
                    "allergens": sorted(conflicts)
                }
            )

    return dish


async def get_cart(
    user_id: UUID,
    db: AsyncSession
):

    cart = await get_or_create_cart(
        user_id,
        db
    )

    response = await build_cart_response(
        cart,
        db
    )

    await db.commit()

    return response


async def add_cart_item(
    user_id: UUID,
    data: CartItemCreate,
    db: AsyncSession
):

    cart = await get_or_create_cart(
        user_id,
        db
    )

    dish = await validate_dish(
        user_id,
        data.dish_id,
        db
    )

    # Validate restaurant restriction

    if (
        cart.restaurant_id is not None
        and cart.restaurant_id != dish.restaurant_id
    ):

        raise HTTPException(
            status_code=409,
            detail={
                "message": "Cart contains items from another restaurant",
                "current_restaurant_id": cart.restaurant_id,
                "requested_restaurant_id": dish.restaurant_id
            }
        )

    # Assign restaurant to an empty cart

    if cart.restaurant_id is None:

        cart.restaurant_id = dish.restaurant_id

    # Check whether dish already exists

    result = await db.execute(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.dish_id == dish.id
        )
    )

    item = result.scalar_one_or_none()

    if item is not None:

        new_quantity = item.quantity + data.quantity

        if new_quantity > 99:

            raise HTTPException(
                status_code=422,
                detail="Maximum quantity is 99"
            )

        item.quantity = new_quantity

    else:

        item = CartItem(
            cart_id=cart.id,
            dish_id=dish.id,
            quantity=data.quantity
        )

        db.add(item)

    cart.version += 1

    cart.authorized_budget = None

    await db.flush()

    response = await build_cart_response(
        cart,
        db
    )

    await db.commit()

    return response


async def update_cart_item(
    user_id: UUID,
    dish_id: str,
    data: CartItemUpdate,
    db: AsyncSession
):

    cart = await get_or_create_cart(
        user_id,
        db
    )

    result = await db.execute(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.dish_id == dish_id
        )
    )

    item = result.scalar_one_or_none()

    if item is None:

        raise HTTPException(
            status_code=404,
            detail="Cart item not found"
        )

    if data.quantity > item.quantity:

        await validate_dish(
            user_id,
            dish_id,
            db
        )

    if item.quantity != data.quantity:

        item.quantity = data.quantity

        cart.version += 1

        cart.authorized_budget = None

    await db.flush()

    response = await build_cart_response(
        cart,
        db
    )

    await db.commit()

    return response

async def remove_cart_item(
    user_id: UUID,
    dish_id: str,
    db: AsyncSession
):

    cart = await get_or_create_cart(
        user_id,
        db
    )

    result = await db.execute(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.dish_id == dish_id
        )
    )

    item = result.scalar_one_or_none()

    if item is None:

        raise HTTPException(
            status_code=404,
            detail="Cart item not found"
        )

    await db.delete(item)

    await db.flush()

    remaining_item = await db.scalar(
        select(CartItem.id)
        .where(CartItem.cart_id == cart.id)
        .limit(1)
    )

    if remaining_item is None:

        cart.restaurant_id = None

    cart.version += 1

    cart.authorized_budget = None

    await db.flush()

    response = await build_cart_response(
        cart,
        db
    )

    await db.commit()

    return response

async def clear_cart(
    user_id: UUID,
    db: AsyncSession
):

    cart = await get_or_create_cart(
        user_id,
        db
    )

    await db.execute(
        delete(CartItem).where(
            CartItem.cart_id == cart.id
        )
    )

    cart.restaurant_id = None

    cart.authorized_budget = None

    cart.version += 1

    await db.flush()

    response = await build_cart_response(
        cart,
        db
    )

    await db.commit()

    return response