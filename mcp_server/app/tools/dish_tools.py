from app.schemas.outputs import Menu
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


DishSort = Literal[
    "price_asc",
    "price_desc",
    "rating",
    "prep_time"
]


def register_dish_tools(mcp: MCPServer):

    @mcp.tool()
    async def search_dishes(
        ctx: Context[AppContext],

        query: Annotated[
            str | None,
            Field(max_length=150, description="Dish name substring only. For dietary requests use veg_type.")
        ] = None,

        restaurant_id: str | None = None,

        city: str | None = None,

        cuisine: str | None = None,

        veg_type: Annotated[
            Literal["veg", "egg", "nonveg"] | None,
            Field(description="Dietary filter. Use veg for vegetarian, egg for egg dishes, nonveg for non-vegetarian.")
        ] = None,

        jain_friendly: bool | None = None,

        exclude_allergens: Annotated[list[str] | None, Field(max_length=30)] = None,

        min_price: Annotated[
            float | None,
            Field(ge=0)
        ] = None,

        max_price: Annotated[
            float | None,
            Field(gt=0, description="Inclusive maximum price in INR")
        ] = None,

        min_rating: Annotated[
            float | None,
            Field(ge=0, le=5)
        ] = None,

        min_spice_level: Annotated[int | None, Field(ge=0, le=5, description="Use 3 for spicy")] = None,

        max_prep_minutes: Annotated[
            int | None,
            Field(gt=0)
        ] = None,

        max_eta_minutes: Annotated[
            int | None, Field(gt=0, description="Delivery time limit including travel to saved address")
        ] = None,

        is_open: bool | None = None,

        sort_by: DishSort = "rating",

        limit: Annotated[
            int,
            Field(ge=1, le=100)
        ] = 10,

        offset: Annotated[
            int,
            Field(ge=0)
        ] = 0
    ):
        """
        Search food dishes across restaurants.

        Supports dish name, city, cuisine, dietary preferences,
        allergen exclusion, budget, rating and preparation time.

        Prices are in INR.

        Use this tool when the user is looking for specific food
        or dishes within a budget.

        Allergen filtering uses recorded restaurant data and
        does not guarantee that food is safe from allergens
        or cross-contamination.
        """

        if min_price is not None and max_price is not None:

            if min_price > max_price:

                raise ToolError(
                    "Minimum price cannot exceed maximum price"
                )

        return await commerce_get(
            ctx=ctx,

            endpoint="/dishes/search",

            scope=(Scope.MENUS_READ, Scope.PROFILE_READ) if max_eta_minutes else Scope.MENUS_READ,

            params={
                "query": query,
                "restaurant_id": restaurant_id,
                "city": city,
                "cuisine": cuisine,
                "veg_type": veg_type,
                "jain_friendly": jain_friendly,
                "exclude_allergens": exclude_allergens,
                "min_price": min_price,
                "max_price": max_price,
                "min_rating": min_rating,
                "min_spice_level": min_spice_level,
                "max_prep_minutes": max_prep_minutes,
                "max_eta_minutes": max_eta_minutes,
                "is_open": is_open,
                "sort_by": sort_by,
                "limit": limit,
                "offset": offset
            }
        )


    @mcp.tool()
    async def get_dish(
        ctx: Context[AppContext],
        dish_id: str
    ):
        """
        Retrieve detailed information about a specific dish.

        Use a dish ID returned by dish search or restaurant
        menu tools. Never invent dish IDs.
        """

        return await commerce_get(
            ctx=ctx,

            endpoint=f"/dishes/{encode_id(dish_id)}",

            scope=Scope.MENUS_READ
        )


    @mcp.tool()
    @mcp.tool(name="get_menu")
    async def get_restaurant_menu(
        ctx: Context[AppContext],

        restaurant_id: str,

        query: Annotated[
            str | None,
            Field(max_length=150, description="Dish name substring only. For dietary requests use veg_type.")
        ] = None,

        veg_type: Annotated[
            Literal["veg", "egg", "nonveg"] | None,
            Field(description="Dietary filter. Use veg for vegetarian, egg for egg dishes, nonveg for non-vegetarian.")
        ] = None,

        jain_friendly: bool | None = None,

        exclude_allergens: Annotated[list[str] | None, Field(max_length=30)] = None,

        min_price: Annotated[
            float | None,
            Field(ge=0)
        ] = None,

        max_price: Annotated[
            float | None,
            Field(gt=0, description="Inclusive maximum price in INR")
        ] = None,

        min_rating: Annotated[
            float | None,
            Field(ge=0, le=5)
        ] = None,

        min_spice_level: Annotated[int | None, Field(ge=0, le=5, description="Use 3 for spicy")] = None,

        max_prep_minutes: Annotated[
            int | None,
            Field(gt=0)
        ] = None,

        sort_by: DishSort = "rating",

        limit: Annotated[
            int,
            Field(ge=1, le=100)
        ] = 20,

        offset: Annotated[
            int,
            Field(ge=0)
        ] = 0
    ) -> Menu:
        """
        Retrieve the menu of a specific restaurant.

        Supports filtering menu items by dish name,
        dietary preferences, allergens, price, rating
        and preparation time.

        Use a restaurant ID returned by restaurant search.
        Menu availability does not guarantee the restaurant
        is currently accepting orders.
        """

        if min_price is not None and max_price is not None:

            if min_price > max_price:

                raise ToolError(
                    "Minimum price cannot exceed maximum price"
                )

        return await commerce_get(
            ctx=ctx,

            endpoint=(
                f"/restaurants/{encode_id(restaurant_id)}/menu"
            ),

            scope=Scope.MENUS_READ,

            params={
                "query": query,
                "veg_type": veg_type,
                "jain_friendly": jain_friendly,
                "exclude_allergens": exclude_allergens,
                "min_price": min_price,
                "max_price": max_price,
                "min_rating": min_rating,
                "min_spice_level": min_spice_level,
                "max_prep_minutes": max_prep_minutes,
                "sort_by": sort_by,
                "limit": limit,
                "offset": offset
            }
        )
