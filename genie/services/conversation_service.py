from uuid import UUID

import httpx

from config import settings


class ConversationService:

    def __init__(self, access_token: str):

        self.headers = {
            "Authorization": f"Bearer {access_token}"
        }

        self.base_url = (
            settings.COMMERCE_API_URL.rstrip("/")
            + "/genie/sessions"
        )

    async def create_session(self):

        async with httpx.AsyncClient(
            headers=self.headers,
            timeout=15.0
        ) as client:

            response = await client.post(
                f"{self.base_url}/",
                json={
                    "title": "New Conversation"
                }
            )

            response.raise_for_status()

            return response.json()

    async def get_history(
        self,
        session_id: UUID
    ):

        async with httpx.AsyncClient(
            headers=self.headers,
            timeout=15.0
        ) as client:

            response = await client.get(
                f"{self.base_url}/{session_id}/history"
            )

            response.raise_for_status()

            data = response.json()

            for message in data["messages"]:

                for key in ("tool_calls", "tool_call_id"):

                    if message.get(key) is None:

                        message.pop(key, None)

            return data

    async def save_messages(
        self,
        session_id: UUID,
        messages: list[dict],
        expected_last_message_id: int
    ):

        async with httpx.AsyncClient(
            headers=self.headers,
            timeout=15.0
        ) as client:

            response = await client.post(
                f"{self.base_url}/{session_id}/messages",
                json={
                    "messages": messages,
                    "expected_last_message_id": expected_last_message_id
                }
            )

            response.raise_for_status()

            return response.json()