import asyncio
import os
import time

from getpass import getpass

import httpx
import jwt

from app.config import settings


async def exchange(

    client: httpx.AsyncClient,

    token: str,

    scopes: list[str],

    service_secret: str | None = None

) -> httpx.Response:

    return await client.post(

        "/auth/token/exchange",

        headers={

            "X-MCP-Service-Secret": (

                service_secret

                if service_secret is not None

                else settings.MCP_SERVICE_SECRET

            )

        },

        json={

            "subject_token": token,

            "scopes": scopes

        }

    )


def decode_delegated_token(
    token: str
) -> dict:

    return jwt.decode(

        token,

        settings.JWT_SECRET_KEY,

        algorithms=[
            settings.JWT_ALGORITHM
        ],

        issuer=settings.JWT_ISSUER,

        audience="twiggy-commerce",

        options={

            "require": [

                "sub",

                "iss",

                "aud",

                "exp",

                "iat",

                "scope",

                "type"

            ],

            "strict_aud": True

        }

    )


async def main():

    mcp_token = (

        os.getenv("MCP_ACCESS_TOKEN")

        or getpass("Twiggy MCP JWT: ")

    )

    commerce_token = (

        os.getenv("COMMERCE_ACCESS_TOKEN")

        or getpass("Twiggy Commerce JWT: ")

    )

    oauth_token = (

        os.getenv("ACCESS_TOKEN")

        or getpass("OAuth access token: ")

    )

    refresh_token = (

        os.getenv("REFRESH_TOKEN")

        or getpass("OAuth refresh token: ")

    )

    async with httpx.AsyncClient(

        base_url="http://127.0.0.1:8000",

        timeout=10,

        follow_redirects=False,

        trust_env=False

    ) as client:

        # ========================================
        # Test 1: Invalid service credentials
        # ========================================

        response = await exchange(

            client,

            oauth_token,

            ["cart:read"],

            service_secret="invalid-secret"

        )

        assert response.status_code == 401

        print("[PASS] Invalid service secret rejected")

        # ========================================
        # Test 2: JWT token exchange
        # ========================================

        response = await exchange(

            client,

            mcp_token,

            ["cart:read"]

        )

        assert response.status_code == 200, (
            f"JWT exchange returned {response.status_code}"
        )

        jwt_payload = decode_delegated_token(

            response.json()["access_token"]

        )

        assert jwt_payload["scope"] == "cart:read"

        assert jwt_payload["auth_type"] == "jwt"

        print("[PASS] Existing JWT exchange works")

        # ========================================
        # Test 3: Commerce JWT rejection
        # ========================================

        response = await exchange(

            client,

            commerce_token,

            ["cart:read"]

        )

        assert response.status_code == 401

        print("[PASS] Commerce JWT rejected")

        # ========================================
        # Test 4: OAuth token exchange
        # ========================================

        response = await exchange(

            client,

            oauth_token,

            ["cart:read"]

        )

        assert response.status_code == 200, (
            f"OAuth exchange returned {response.status_code}"
        )

        delegated_token = response.json()["access_token"]

        oauth_payload = decode_delegated_token(

            delegated_token

        )

        assert oauth_payload["scope"] == "cart:read"

        assert oauth_payload["auth_type"] == "oauth"

        assert oauth_payload["type"] == "access"

        assert oauth_payload["act"]["sub"] == "twiggy-mcp"

        assert oauth_payload["act"]["client_id"]

        assert oauth_payload["act"]["grant_id"]

        print("[PASS] OAuth token exchange works")

        # ========================================
        # Test 5: User identity consistency
        # ========================================

        assert jwt_payload["sub"] == oauth_payload["sub"]

        print("[PASS] User identity preserved")

        # ========================================
        # Test 6: Short delegated lifetime
        # ========================================

        assert oauth_payload["exp"] > int(time.time())

        assert (

            oauth_payload["exp"] - oauth_payload["iat"]

        ) <= 60

        print("[PASS] Delegated lifetime restricted")

        # ========================================
        # Test 7: Scope escalation rejection
        # ========================================

        response = await exchange(

            client,

            oauth_token,

            ["orders:create"]

        )

        assert response.status_code == 403

        print("[PASS] Unauthorized order permission rejected")

        # ========================================
        # Test 8: Mixed scope rejection
        # ========================================

        response = await exchange(

            client,

            oauth_token,

            ["cart:read", "orders:create"]

        )

        assert response.status_code == 403

        print("[PASS] Mixed unauthorized scopes rejected")

        # ========================================
        # Test 9: Refresh token rejection
        # ========================================

        response = await exchange(

            client,

            refresh_token,

            ["cart:read"]

        )

        assert response.status_code == 401

        print("[PASS] Refresh token rejected")

        # ========================================
        # Test 10: Unknown token rejection
        # ========================================

        response = await exchange(

            client,

            "unknown-oauth-token",

            ["cart:read"]

        )

        assert response.status_code == 401

        print("[PASS] Unknown OAuth token rejected")

        # ========================================
        # Test 11: Unknown permission rejection
        # ========================================

        response = await exchange(

            client,

            oauth_token,

            ["admin:all"]

        )

        assert response.status_code == 403

        print("[PASS] Unknown permission rejected")

        # ========================================
        # Test 12: Empty scopes rejection
        # ========================================

        response = await exchange(

            client,

            oauth_token,

            []

        )

        assert response.status_code in (403, 422)

        print("[PASS] Empty scopes rejected")

        # ========================================
        # Test 13: Delegated token cannot be exchanged
        # ========================================

        response = await exchange(

            client,

            delegated_token,

            ["cart:read"]

        )

        assert response.status_code == 401

        print("[PASS] Recursive token exchange rejected")

        print(
            "\nAll delegated authentication tests passed."
        )


if __name__ == "__main__":

    asyncio.run(main())