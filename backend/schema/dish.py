from decimal import Decimal
from typing import Literal

from pydantic import (
    AliasPath,
    BaseModel,
    Field,
    ConfigDict,
    model_validator
)


class DishSearch(BaseModel):

    query: str | None = Field(default=None, max_length=150)

    restaurant_id: str | None = None

    city: str | None = None

    cuisine: str | None = None

    veg_type: Literal[
        "veg",
        "egg",
        "nonveg"
    ] | None = None

    jain_friendly: bool | None = None

    exclude_allergens: list[str] = Field(
        default_factory=list,
        max_length=30
    )

    min_price: Decimal | None = Field(
        default=None,
        ge=0
    )

    max_price: Decimal | None = Field(
        default=None,
        gt=0
    )

    min_rating: Decimal | None = Field(
        default=None,
        ge=0,
        le=5
    )

    min_spice_level: int | None = Field(default=None, ge=0, le=5)

    max_prep_minutes: int | None = Field(
        default=None,
        gt=0
    )

    is_open: bool | None = True

    sort_by: Literal[
        "price_asc",
        "price_desc",
        "rating",
        "prep_time"
    ] = "rating"

    limit: int = Field(default=20, ge=1, le=100)

    offset: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_price(self):

        if (
            self.min_price is not None
            and self.max_price is not None
            and self.min_price > self.max_price
        ):
            raise ValueError(
                "Minimum price cannot exceed maximum price"
            )

        return self


class DeliverySearch(DishSearch):
    max_eta_minutes: int | None = Field(default=None, gt=0)


class DishResponse(BaseModel):

    id: str
    restaurant_id: str
    restaurant_name: str = Field(validation_alias=AliasPath("restaurant", "name"))
    restaurant_city: str = Field(validation_alias=AliasPath("restaurant", "city"))
    cuisine: str = Field(validation_alias=AliasPath("restaurant", "cuisine"))
    name: str

    veg_type: str
    jain_friendly: bool

    allergens: list[str]

    price: Decimal
    spice_level: int
    prep_minutes: int
    rating: Decimal

    model_config = ConfigDict(
        from_attributes=True
    )


class DishSearchResponse(BaseModel):

    total: int
    limit: int
    offset: int

    dishes: list[DishResponse]