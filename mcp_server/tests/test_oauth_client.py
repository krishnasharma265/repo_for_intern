import asyncio
import os
from getpass import getpass

from app.clients.oauth_client import (
    OAuthClient,
    OAuthServiceError
)


async def main():

    client = OAuthClient()

    try:

        # Test 1: Unknown token.

        result = await client.verify_token(
            "invalid-test-token"
        )

        assert result is None

        print(
            "[PASS] Unknown OAuth token rejected"
        )


        # Test 2: Empty token.

        result = await client.verify_token("")

        assert result is None

        print(
            "[PASS] Empty OAuth token rejected"
        )


        # Test 3: Oversized token.

        result = await client.verify_token(
            "a" * 4097
        )

        assert result is None

        print(
            "[PASS] Oversized OAuth token rejected"
        )


        # Test 4: Valid access token.

        access_token = (
            os.getenv("ACCESS_TOKEN")
            or getpass("OAuth access token: ")
        )

        result = await client.verify_token(
            access_token
        )

        assert result is not None

        assert "mcp:tools" in result.scopes

        print(
            "[PASS] Valid OAuth access token verified"
        )

        print(
            "[PASS] User identity:",
            result.user_id
        )

        print(
            "[PASS] Client identity:",
            result.client_id
        )

        print(
            "[PASS] Grant identity:",
            result.grant_id
        )

        print(
            "[PASS] Resource:",
            result.aud
        )

        print(
            "[PASS] Scopes:",
            result.scopes
        )


        # Test 5: Refresh token rejection.

        refresh_token = (
            os.getenv("REFRESH_TOKEN")
            or getpass("OAuth refresh token: ")
        )

        result = await client.verify_token(
            refresh_token
        )

        assert result is None

        print(
            "[PASS] Refresh token rejected"
        )


        print(
            "\nAll OAuth client tests passed."
        )

    except OAuthServiceError as exc:

        print("[FAIL]", str(exc))

        raise SystemExit(1)

    finally:

        await client.close()


if __name__ == "__main__":

    asyncio.run(main())