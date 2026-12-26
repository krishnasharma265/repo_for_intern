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


SUPPORTED_SCOPES = frozenset(Scope)


OAUTH_SCOPE_PERMISSIONS: dict[str, frozenset[str]] = {

    "mcp:tools": frozenset({

        Scope.RESTAURANTS_READ,
        Scope.MENUS_READ,
        Scope.CART_READ

    }),

    "mcp:ordering": frozenset({

        Scope.CART_WRITE,
        Scope.CHECKOUT_PREPARE,
        Scope.ORDERS_CREATE,
        Scope.ORDERS_READ,
        Scope.PROFILE_READ

    }),

    "mcp:cancellation": frozenset({

        Scope.ORDERS_CANCEL

    })

}


def resolve_oauth_permissions(
    oauth_scopes: set[str] | frozenset[str]
) -> frozenset[str]:

    if "mcp:tools" not in oauth_scopes:
        return frozenset()

    permissions: set[str] = set()

    for scope in oauth_scopes:

        permissions.update(
            OAUTH_SCOPE_PERMISSIONS.get(
                scope,
                frozenset()
            )
        )

    return frozenset(
        permissions & SUPPORTED_SCOPES
    )