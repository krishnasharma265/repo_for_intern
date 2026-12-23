from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class RestaurantSearch(BaseModel):

    query: str | None = Field(default=None, max_length=150)

    city: str | None = None

    cuisine: str | None = None

    min_rating: Decimal | None = Field(
        default=None,
        ge=0,
        le=5
    )

    price_band: int | None = Field(
        default=None,
        ge=1
    )

    is_open: bool | None = None

    latitude: float | None = Field(
        default=None,
        ge=-90,
        le=90
    )

    longitude: float | None = Field(
        default=None,
        ge=-180,
        le=180
    )

    radius_km: float | None = Field(
        default=None,
        gt=0,
        le=100
    )

    sort_by: Literal[
        "rating",
        "price",
        "distance"
    ] = "rating"

    limit: int = Field(default=20, ge=1, le=100)

    offset: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_location(self):

        if (self.latitude is None) != (self.longitude is None):
            raise ValueError(
                "Latitude and longitude must be provided together"
            )

        if self.radius_km is not None or self.sort_by == "distance":

            if self.latitude is None:
                raise ValueError(
                    "Coordinates are required for distance search"
                )

        return self


class RestaurantResponse(BaseModel):

    id: str
    name: str
    city: str
    cuisine: str
    description: str
    lat: float
    lng: float
    rating: Decimal
    open_hours: str
    is_open: bool
    price_band: int

    distance_km: float | None = None

    model_config = ConfigDict(from_attributes=True)


class RestaurantSearchResponse(BaseModel):

    total: int
    limit: int
    offset: int

    restaurants: list[RestaurantResponse]