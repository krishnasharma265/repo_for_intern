import asyncio
import os

from getpass import getpass

from app.auth.token_verifier import (
    TwiggyTokenVerifier
)


async def main():

    verifier = TwiggyTokenVerifier()

    try:

        # ========================================
        # Test 1: Empty token
        # ========================================

        result = await verifier.verify_token("")

        assert result is None

        print("[PASS] Empty token rejected")


        # ========================================
        # Test 2: Invalid JWT
        # ========================================

        result = await verifier.verify_token(
            "invalid.jwt.signature"
        )

        assert result is None

        print("[PASS] Invalid JWT rejected")


        # ========================================
        # Test 3: Unknown opaque token
        # ========================================

        result = await verifier.verify_token(
            "unknown-oauth-token"
        )

        assert result is None

        print("[PASS] Unknown OAuth token rejected")


        # ========================================
        # Test 4: Valid MCP JWT
        # ========================================

        mcp_token = (
            os.getenv("MCP_ACCESS_TOKEN")
            or getpass("Twiggy MCP JWT: ")
        )

        result = await verifier.verify_token(
            mcp_token
        )

        assert result is not None

        assert result.claims is not None

        assert result.claims["auth_type"] == "jwt"

        assert result.subject is not None

        jwt_user_id = result.subject

        print("[PASS] Valid MCP JWT accepted")

        print("       User:", result.subject)

        print("       Scopes:", result.scopes)


        # ========================================
        # Test 5: Commerce JWT rejection
        # ========================================

        commerce_token = (
            os.getenv("COMMERCE_ACCESS_TOKEN")
            or getpass("Twiggy Commerce JWT: ")
        )

        result = await verifier.verify_token(
            commerce_token
        )

        assert result is None

        print("[PASS] Commerce JWT rejected")


        # ========================================
        # Test 6: Valid OAuth access token
        # ========================================

        oauth_token = (
            os.getenv("ACCESS_TOKEN")
            or getpass("OAuth access token: ")
        )

        result = await verifier.verify_token(
            oauth_token
        )

        assert result is not None

        assert result.claims is not None

        assert result.claims["auth_type"] == "oauth"

        assert result.subject is not None

        assert "mcp:tools" in result.scopes

        assert result.claims.get("grant_id")

        oauth_user_id = result.subject

        print("[PASS] Valid OAuth access token accepted")

        print("       User:", result.subject)

        print("       Client:", result.client_id)

        print("       Scopes:", result.scopes)


        # ========================================
        # Test 7: Identity consistency
        # ========================================

        assert jwt_user_id == oauth_user_id, (
            "JWT and OAuth tokens belong to "
            "different Twiggy users"
        )

        print("[PASS] JWT and OAuth user identity match")


        # ========================================
        # Test 8: OAuth refresh token rejection
        # ========================================

        refresh_token = (
            os.getenv("REFRESH_TOKEN")
            or getpass("OAuth refresh token: ")
        )

        result = await verifier.verify_token(
            refresh_token
        )

        assert result is None

        print("[PASS] OAuth refresh token rejected")


        # ========================================
        # Test 9: Oversized token rejection
        # ========================================

        result = await verifier.verify_token(
            "a" * 4097
        )

        assert result is None

        print("[PASS] Oversized token rejected")


        print("\nAll hybrid verifier tests passed.")

    finally:

        await verifier.close()


if __name__ == "__main__":

    asyncio.run(main())