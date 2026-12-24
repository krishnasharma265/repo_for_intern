from enum import StrEnum


class Scope(StrEnum):

    RESTAURANTS_READ = "restaurants:read"

    MENUS_READ = "menus:read"

    CART_READ = "cart:read"

    CART_WRITE = "cart:write"

    CHECKOUT_PREPARE = "checkout:prepare"

    ORDERS_CREATE = "orders:create"

    ORDERS_READ = "orders:read"

    ORDERS_CANCEL = "orders:cancel"

    PROFILE_READ = "profile:read"

    PROFILE_WRITE = "profile:write"


SUPPORTED_SCOPES = frozenset(
    scope.value for scope in Scope
)