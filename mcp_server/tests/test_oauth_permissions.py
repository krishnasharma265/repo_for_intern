import unittest

from app.auth.permissions import (
    Scope,
    resolve_oauth_permissions
)


class OAuthPermissionTests(unittest.TestCase):

    def test_read_only_permissions(self):

        permissions = resolve_oauth_permissions(
            {"mcp:tools"}
        )

        self.assertEqual(
            permissions,
            {
                Scope.RESTAURANTS_READ,
                Scope.MENUS_READ,
                Scope.CART_READ
            }
        )

    def test_ordering_permissions(self):

        permissions = resolve_oauth_permissions(
            {"mcp:tools", "mcp:ordering"}
        )

        expected = {
            Scope.RESTAURANTS_READ,
            Scope.MENUS_READ,
            Scope.CART_READ,
            Scope.CART_WRITE,
            Scope.CHECKOUT_PREPARE,
            Scope.ORDERS_CREATE,
            Scope.ORDERS_READ,
            Scope.PROFILE_READ
        }

        self.assertEqual(
            permissions,
            expected
        )

    def test_read_only_cannot_place_order(self):

        permissions = resolve_oauth_permissions(
            {"mcp:tools"}
        )

        self.assertNotIn(
            Scope.ORDERS_CREATE,
            permissions
        )

    def test_ordering_without_base_scope(self):

        permissions = resolve_oauth_permissions(
            {"mcp:ordering"}
        )

        self.assertFalse(permissions)

    def test_unknown_scope(self):

        permissions = resolve_oauth_permissions(
            {"unknown:scope"}
        )

        self.assertFalse(permissions)

    def test_no_unauthorized_permissions(self):

        permissions = resolve_oauth_permissions(
            {
                "mcp:tools",
                "mcp:ordering",
                "orders:cancel",
                "profile:write"
            }
        )

        self.assertNotIn(
            Scope.ORDERS_CANCEL,
            permissions
        )

        self.assertNotIn(
            Scope.PROFILE_WRITE,
            permissions
        )


if __name__ == "__main__":

    unittest.main()