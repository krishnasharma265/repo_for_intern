from app.schemas.outputs import Restaurants
from typing import Annotated, Literal

from pydantic import Field

from mcp.server.mcpserver import MCPServer, Context
from mcp.server.mcpserver.exceptions import ToolError

from app.lifespan import AppContext
from app.auth.permissions import Scope

from app.tools.common import (
    commerce_get,
    encode_id
)


def register_restaurant_tools(mcp: MCPServer):

    @mcp.tool()
    async def search_restaurants(
        ctx: Context[AppContext],

        query: Annotated[
            str | None,
            Field(max_length=150)
        ] = None,

        city: str | None = None,

        cuisine: str | None = None,

        min_rating: Annotated[
            float | None,
            Field(ge=0, le=5)
        ] = None,

        price_band: Annotated[
            int | None,
            Field(ge=1)
        ] = None,

        is_open: bool | None = None,

        latitude: Annotated[
            float | None,
            Field(ge=-90, le=90)
        ] = None,

        longitude: Annotated[
            float | None,
            Field(ge=-180, le=180)
        ] = None,

        radius_km: Annotated[
            float | None,
            Field(gt=0, le=100)
        ] = None,

        sort_by: Literal[
            "rating",
            "price",
            "distance"
        ] = "rating",

        limit: Annotated[
            int,
            Field(ge=1, le=100)
        ] = 10,

        offset: Annotated[
            int,
            Field(ge=0)
        ] = 0
    ) -> Restaurants:
        """
        Search restaurants by name, city, cuisine, rating,
        price category, availability and geographical distance.

        Use this tool to discover restaurants.

        For nearby searches, provide both latitude and longitude.
        Never invent user coordinates.

        Price band represents a restaurant price category,
        not an individual dish price.
        """

        if (latitude is None) != (longitude is None):

            raise ToolError(
                "Latitude and longitude must be provided together"
            )

        if radius_km is not None or sort_by == "distance":

            if latitude is None:

                raise ToolError(
                    "Coordinates are required for distance search"
                )

        return await commerce_get(
            ctx=ctx,

            endpoint="/restaurants",

            scope=Scope.RESTAURANTS_READ,

            params={
                "query": query,
                "city": city,
                "cuisine": cuisine,
                "min_rating": min_rating,
                "price_band": price_band,
                "is_open": is_open,
                "latitude": latitude,
                "longitude": longitude,
                "radius_km": radius_km,
                "sort_by": sort_by,
                "limit": limit,
                "offset": offset
            }
        )


    @mcp.tool()
    async def get_restaurant(
        ctx: Context[AppContext],
        restaurant_id: str
    ):
        """
        Retrieve detailed information about a restaurant.

        Use a restaurant ID obtained from restaurant search
        results. Do not invent restaurant IDs.
        """

        return await commerce_get(
            ctx=ctx,

            endpoint=f"/restaurants/{encode_id(restaurant_id)}",

            scope=Scope.RESTAURANTS_READ
        )
