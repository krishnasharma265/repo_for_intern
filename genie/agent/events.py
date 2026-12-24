import json

from datetime import datetime, timezone
from typing import Any, Callable, Awaitable


EventCallback = Callable[
    [str, dict[str, Any]],
    Awaitable[None]
]


async def emit_event(
    callback: EventCallback | None,
    event: str,
    data: dict
):

    if callback is not None:

        await callback(event, data)


def format_sse(
    event: str,
    data: dict
) -> str:

    payload = {
        **data,
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat()
    }

    return (
        f"event: {event}\n"
        f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"
    )