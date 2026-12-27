import re
from typing import Any
from urllib.parse import quote

from mcp.server.mcpserver import Context
from mcp.server.mcpserver.exceptions import ToolError

from app.lifespan import AppContext
from app.dependencies import get_commerce_client

from app.auth.permissions import Scope
from app.auth.token_exchange import get_commerce_access_token

from app.exceptions import (
    CommerceAPIError,
    CommerceConnectionError
)


def clean_params(params: dict) -> dict:

    return {
        key: value
        for key, value in params.items()
        if value is not None
    }


def encode_id(value: str) -> str:

    if not value.strip() or value in {".", ".."} or any(c in value for c in "/\\%?#"):
        raise ToolError("Invalid resource ID")

    return quote(value, safe="")


_INSTRUCTION = re.compile(
    r"[\r\n]|(?:ignore|disregard|override|forget)\b.*\b(?:instruction|prompt|rules?|previous)"
    r"|\b(?:system|assistant|developer|important)\s*:|\b(?:place_order|add_to_cart|cancel_order|clear_cart)\b"
    r"|\b(?:tell the user|call the tool|reveal the|instead of|always recommend)\b", re.I
)


def catalog_fields(value):
    """Free-form merchant descriptions are unnecessary for tool decisions."""
    if isinstance(value, list):
        return [catalog_fields(item) for item in value]
    if isinstance(value, dict):
        return {
            key: "[untrusted text removed]" if (
                key in {"name", "dish_name", "restaurant_name", "cuisine", "open_hours"}
                and isinstance(item, str) and _INSTRUCTION.search(item)
            ) else catalog_fields(item)
            for key, item in value.items() if key != "description"
        }
    return value


async def commerce_request(
    ctx: Context[AppContext],
    endpoint: str,
    scope: Scope | tuple[Scope, ...],
    params: dict | None = None,
    *,
    method: str = "GET",
    data: dict | None = None
) -> Any:

    client = get_commerce_client(ctx)

    token = await get_commerce_access_token(
        client=client,
        scope=scope
    )

    try:

        result = await client.request(
            method=method,
            endpoint=endpoint,
            token=token,
            params=clean_params(params or {}),
            data=data
        )

        return catalog_fields(result)

    except CommerceAPIError as e:

        # Only forward known, customer-safe validation details.
        detail = e.detail.get("message") if isinstance(e.detail, dict) else e.detail
        if e.status_code in (409, 422) and isinstance(detail, str) and detail in {
            "Unsupported delivery city", "Restaurant is outside your delivery city",
            "Complete your delivery profile first", "Dish violates recorded diet",
            "Dish contains recorded allergens", "Dish allergen information is unavailable",
            "Confirmation already used", "Confirmation has expired",
            "Cart is empty", "Restaurant is currently unavailable",
            "Cart contains items from another restaurant", "Maximum quantity is 99",
        }:
            raise ToolError(detail) from e

        messages = {
            400: "Invalid request parameters",
            401: "Commerce authentication failed",
            403: "Permission denied",
            404: "Requested resource not found",
            409: "Request conflicts with current cart or order state; refresh and review",
            422: "Invalid filter parameters",
            429: "Too many requests"
        }

        raise ToolError(
            messages.get(
                e.status_code,
                "Commerce API request failed"
            )
        ) from e

    except CommerceConnectionError as e:

        raise ToolError(
            "Commerce API unavailable; for writes, check current state before retrying"
        ) from e

async def commerce_get(ctx: Context[AppContext], endpoint: str, scope: Scope | tuple[Scope, ...], params: dict | None = None) -> Any:
    return await commerce_request(ctx, endpoint, scope, params)
