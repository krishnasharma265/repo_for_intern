"""Verify synthetic identities, literal MCP contracts and scoped reads."""
import asyncio
import json
import os
from decimal import Decimal
from pathlib import Path

import httpx
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

MANDATORY = {
    "search_restaurants", "get_menu", "add_to_cart", "view_cart",
    "preview_order", "place_order", "track_order", "cancel_order",
}
COMPATIBILITY = {
    "get_restaurant_menu", "search_dishes", "add_cart_item", "get_cart",
    "preview_checkout", "order_preview", "get_order_status",
}


async def probe(url, token, diet):
    async with httpx.AsyncClient(headers={"Authorization": "Bearer " + token}, timeout=60) as client:
        async with streamable_http_client(url=url, http_client=client) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                tools = {tool.name: tool for tool in (await session.list_tools()).tools}
                missing = (MANDATORY | COMPATIBILITY) - tools.keys()
                untyped = {name for name in MANDATORY & tools.keys() if not tools[name].output_schema}
                if missing or untyped:
                    raise RuntimeError(f"Missing tools {sorted(missing)}, missing schemas {sorted(untyped)}")

                async def call(name):
                    result = await session.call_tool(name, {})
                    if result.is_error:
                        raise RuntimeError(f"Evaluation user failed {name}")
                    return result.structured_content or json.loads(result.content[0].text)

                await call("whoami")
                profile = await call("get_user_profile")
                if (profile["city"], profile["diet"], profile["allergens"], Decimal(profile["budget"])) != (
                    "Delhi", diet, ["peanut"], Decimal("500")
                ):
                    raise RuntimeError("Evaluation profile mismatch")
                cart = await call("view_cart")
                if cart["user_id"] != profile["user_id"] or cart["items"] or cart != await call("get_cart"):
                    raise RuntimeError("Expected a fresh, empty cart owned by the evaluation user")
                return profile["user_id"], len(tools)


async def main():
    load_dotenv(Path(__file__).with_name(".env"))
    base = os.environ["EVAL_COMMERCE_URL"].rstrip("/")
    subjects = set()
    async with httpx.AsyncClient(timeout=60) as client:
        for diet in ("veg", "jain", "eggetarian", "nonveg", "veg"):
            response = await client.post(
                base + "/api/eval/token",
                json={"diet": diet, "allergens": ["peanuts"], "city": "Delhi", "budget": 500},
            )
            response.raise_for_status()
            body = response.json()
            if set(body) != {"token"} or not isinstance(body["token"], str) or not body["token"]:
                raise RuntimeError("Invalid evaluation token response")
            subject, count = await probe(os.environ["EVAL_MCP_URL"], body["token"], diet)
            if subject in subjects:
                raise RuntimeError("Evaluation account was reused")
            subjects.add(subject)
    print(f"Contract passed ({count} tools, {len(subjects)} distinct subjects, profiles and carts)")


if __name__ == "__main__":
    asyncio.run(main())
