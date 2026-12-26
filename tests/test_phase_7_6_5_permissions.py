import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]

def load(path):
    spec = importlib.util.spec_from_file_location("permissions", ROOT / path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

class PermissionTests(unittest.TestCase):
    def test_boundaries(self):
        for path in ("backend/core/permissions.py", "mcp_server/app/auth/permissions.py"):
            with self.subTest(path=path):
                resolve = load(path).resolve_oauth_permissions
                self.assertEqual(resolve({"mcp:tools"}), {"restaurants:read", "menus:read", "cart:read"})
                self.assertIn("orders:create", resolve({"mcp:tools", "mcp:ordering"}))
                self.assertNotIn("orders:cancel", resolve({"mcp:tools", "mcp:ordering"}))
                self.assertIn("orders:cancel", resolve({"mcp:tools", "mcp:cancellation"}))
                self.assertFalse(resolve({"mcp:ordering"}))
                self.assertNotIn("profile:write", resolve({"mcp:tools", "mcp:ordering", "profile:write"}))

if __name__ == "__main__":
    unittest.main()
