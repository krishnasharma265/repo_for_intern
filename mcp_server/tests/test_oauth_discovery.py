import asyncio
from urllib.parse import urljoin

import httpx

from app.config import settings


INITIALIZE_REQUEST = {

    "jsonrpc": "2.0",

    "id": 1,

    "method": "initialize",

    "params": {

        "protocolVersion": "2025-06-18",

        "capabilities": {},

        "clientInfo": {

            "name": "twiggy-discovery-test",

            "version": "1.0.0"

        }

    }

}


async def main():

    async with httpx.AsyncClient(

        timeout=10,

        follow_redirects=False,

        trust_env=False

    ) as client:

        # ========================================
        # Test 1: Unauthenticated request
        # ========================================

        response = await client.post(

            settings.OAUTH_RESOURCE_URL,

            headers={

                "Accept":
                    "application/json, text/event-stream"

            },

            json=INITIALIZE_REQUEST

        )

        assert response.status_code == 401

        print("[PASS] Authentication required")

        # ========================================
        # Test 2: Discovery challenge
        # ========================================

        challenge = response.headers.get(
            "WWW-Authenticate",
            ""
        )

        assert challenge.lower().startswith("bearer")

        metadata_url = urljoin(
            settings.OAUTH_RESOURCE_URL, "/.well-known/oauth-protected-resource/mcp"
        )

        assert f'resource_metadata="{metadata_url}"' in challenge

        print("[PASS] OAuth discovery challenge advertised")

        # ========================================
        # Test 3: Protected resource metadata
        # ========================================

        response = await client.get(metadata_url)

        assert response.status_code == 200

        metadata = response.json()

        assert metadata["resource"] == (
            settings.OAUTH_RESOURCE_URL
        )

        print("[PASS] Protected resource identity verified")

        # ========================================
        # Test 4: Authorization server identity
        # ========================================

        assert settings.OAUTH_ISSUER in (
            metadata["authorization_servers"]
        )

        print("[PASS] Authorization server advertised")

        # ========================================
        # Test 5: Authorization server metadata
        # ========================================

        issuer = settings.OAUTH_ISSUER.rstrip("/")

        response = await client.get(

            issuer +
            "/.well-known/oauth-authorization-server"

        )

        assert response.status_code == 200

        oauth_metadata = response.json()

        assert oauth_metadata["issuer"] == (
            settings.OAUTH_ISSUER
        )

        print("[PASS] Authorization server metadata verified")

        # ========================================
        # Test 6: Required OAuth endpoints
        # ========================================

        assert oauth_metadata["authorization_endpoint"] == (
            issuer + "/authorize"
        )

        assert oauth_metadata["token_endpoint"] == (
            issuer + "/token"
        )

        assert oauth_metadata["registration_endpoint"] == (
            issuer + "/register"
        )

        print("[PASS] OAuth endpoints advertised")

        # ========================================
        # Test 7: PKCE support
        # ========================================

        assert "S256" in oauth_metadata.get(

            "code_challenge_methods_supported",

            []

        )

        print("[PASS] PKCE S256 supported")

        # ========================================
        # Test 8: Grant types
        # ========================================

        grants = oauth_metadata.get(

            "grant_types_supported",

            []

        )

        assert "authorization_code" in grants

        assert "refresh_token" in grants

        print("[PASS] Required grant types supported")

        # ========================================
        # Test 9: OAuth scopes
        # ========================================

        assert "mcp:tools" in oauth_metadata.get(

            "scopes_supported",

            []

        )

        print("[PASS] OAuth scope advertised")

        # ========================================
        # Test 10: Invalid token
        # ========================================

        response = await client.post(

            settings.OAUTH_RESOURCE_URL,

            headers={

                "Authorization": "Bearer invalid-token",

                "Accept":
                    "application/json, text/event-stream"

            },

            json=INITIALIZE_REQUEST

        )

        assert response.status_code == 401

        print("[PASS] Invalid bearer token rejected")

        print("\nAll OAuth discovery tests passed.")


if __name__ == "__main__":

    asyncio.run(main())