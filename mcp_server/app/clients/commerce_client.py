import httpx
from typing import Any
from app.config import settings
from app.exceptions import CommerceAPIError,CommerceConnectionError

class CommerceClient:
    def __init__(self):
        self.client=httpx.AsyncClient(
            base_url=settings.COMMERCE_API_URL,
            timeout=settings.HTTP_TIMEOUT,
            limits=httpx.Limits(
                max_connections=100,
                max_keepalive_connections=20
            ),
            follow_redirects=False
        )

    async def request(
        self,
        method: str,
        endpoint: str,
        token: str | None = None,
        params: dict | None = None,
        data: dict | None = None,
        extra_headers: dict[str, str] | None = None
    ) -> Any:

        if not endpoint.startswith("/") or endpoint.startswith("//"):
            raise ValueError("Invalid Commerce API endpoint")

        headers = {
            "Accept": "application/json"
        }

        if extra_headers:

            headers.update(extra_headers)

        if token:

            headers["Authorization"] = f"Bearer {token}"

        try:

            response = await self.client.request(
                method=method,
                url=endpoint,
                headers=headers,
                params=params,
                json=data
            )

            response.raise_for_status()

            if not response.content:
                return None

            try:
                return response.json()

            except ValueError as e:

                raise CommerceAPIError(
                    status_code=response.status_code,
                    detail="Invalid JSON response from Commerce API"
                ) from e

        except httpx.HTTPStatusError as e:

            try:

                body = e.response.json()

                detail = (
                    body.get("detail", body)
                    if isinstance(body, dict)
                    else body
                )

            except ValueError:

                detail = "Unexpected Commerce API response"

            raise CommerceAPIError(
                status_code=e.response.status_code,
                detail=detail
            ) from e

        except httpx.TimeoutException as e:

            raise CommerceConnectionError(
                "Commerce API request timed out"
            ) from e

        except httpx.RequestError as e:

            raise CommerceConnectionError(
                "Unable to connect to Commerce API"
            ) from e

    async def close(self):

        await self.client.aclose()


    async def get(
        self,
        endpoint:str,
        token:str | None=None,
        params:dict |None=None
    ):

        return await self.request(
            method="GET",
            endpoint=endpoint,
            token=token,
            params=params
        )
    
    async def post(
        self,
        endpoint: str,
        token: str | None = None,
        data: dict | None = None,
        extra_headers: dict[str, str] | None = None
    ):

        return await self.request(
            method="POST",
            endpoint=endpoint,
            token=token,
            data=data,
            extra_headers=extra_headers
        )

    async def patch(
        self,
        endpoint: str,
        token: str | None = None,
        data: dict | None = None
    ):

        return await self.request(
            method="PATCH",
            endpoint=endpoint,
            token=token,
            data=data
        )

    async def put(
        self,
        endpoint: str,
        token: str | None = None,
        data: dict | None = None
    ):

        return await self.request(
            method="PUT",
            endpoint=endpoint,
            token=token,
            data=data
        )

    async def delete(
        self,
        endpoint: str,
        token: str | None = None,
        params: dict | None = None
    ):

        return await self.request(
            method="DELETE",
            endpoint=endpoint,
            token=token,
            params=params
        )
