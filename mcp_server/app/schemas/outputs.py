"""Wire types for structured MCP results. Commerce serializes money as strings."""
from typing import TypedDict, Literal


class Restaurant(TypedDict):
    id: str
    name: str
    city: str
    cuisine: str
    rating: str
    is_open: bool
    price_band: int
    distance_km: float | None
    lat: float
    lng: float
    open_hours: str


class Page(TypedDict):
    total: int
    offset: int
    limit: int


class Restaurants(Page):
    restaurants: list[Restaurant]


class Dish(TypedDict):
    id: str
    restaurant_id: str
    restaurant_name: str
    restaurant_city: str
    cuisine: str
    name: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]
    price: str
    prep_minutes: int
    spice_level: int
    rating: str


class Menu(Page):
    dishes: list[Dish]


class Line(TypedDict):
    id: str
    dish_id: str
    name: str
    quantity: int
    unit_price: str
    total_price: str
    conflicts: list[str]


class Cart(TypedDict):
    id: str
    user_id: str
    restaurant_id: str | None
    restaurant_name: str | None
    restaurant_city: str | None
    version: int
    authorized_budget: str | None
    items: list[Line]
    total_items: int
    subtotal: str
    budget_exceeded: bool


class PendingPreview(TypedDict):
    cart_id: str
    cart_version: int
    restaurant_id: str
    items: list[Line]
    subtotal: str
    total_amount: str
    budget_exceeded: bool
    requires_extra_confirmation: bool
    confirmation_id: str
    status: Literal["pending"]
    expires_at: str
    snapshot_hash: str
    delivery_address: str
    approval_url: str
    next_steps: str


class OrderLine(TypedDict):
    id: str
    dish_id: str
    dish_name: str
    quantity: int
    unit_price: str
    subtotal: str


class Order(TypedDict):
    id: str
    user_id: str
    restaurant_id: str
    confirmation_id: str
    status: str
    total_amount: str
    delivery_address: str
    delivery_city: str
    eta_minutes: int
    created_at: str
    items: list[OrderLine]


class Stage(TypedDict):
    status: str
    message: str | None
    created_at: str


class Tracking(TypedDict):
    order_id: str
    status: str
    eta_minutes: int
    history: list[Stage]
