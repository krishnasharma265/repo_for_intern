
import asyncio

from app.clients.commerce_client import CommerceClient

from app.exceptions import (
    CommerceAPIError,
    CommerceConnectionError
)


async def main():

    client = CommerceClient()

    try:

        result = await client.get("/health")

        print("Commerce API connected successfully")

        print(result)

    except CommerceAPIError as e:

        print("API Error:", e.status_code)
        print("Detail:", e.detail)

    except CommerceConnectionError as e:

        print("Connection Error:", str(e))

    finally:

        await client.close()


if __name__ == "__main__":

    asyncio.run(main())