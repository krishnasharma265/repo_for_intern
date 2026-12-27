from uuid import UUID
from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator

from datetime import datetime
from decimal import Decimal
from models.enums import UserDiet
from services.allergens import canonical_allergen


class UserResponse(BaseModel):

    id: UUID
    name: str
    email: EmailStr

    model_config = ConfigDict(from_attributes=True)




class UserProfileCreate(BaseModel):

    diet: UserDiet = UserDiet.VEG

    allergens: list[str] = Field(
        default_factory=list,
        max_length=30
    )

    budget: Decimal = Field(
        default=Decimal("500.00"),
        gt=0,
        max_digits=10,
        decimal_places=2
    )

    city: str = Field(
        min_length=1,
        max_length=50
    )

    address: str = Field(
        min_length=1,
        max_length=1000
    )

    latitude: float = Field(
        ge=-90,
        le=90
    )

    longitude: float = Field(
        ge=-180,
        le=180
    )

    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)


class UserProfileUpdate(BaseModel):

    diet: UserDiet | None = None

    allergens: list[str] | None = Field(default=None,max_length=30)

    budget: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=10,
        decimal_places=2
    )

    city: str | None = Field(
        default=None,
        min_length=1,
        max_length=50
    )

    address: str | None = Field(
        default=None,
        min_length=1,
        max_length=1000
    )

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

    model_config = ConfigDict(extra="forbid",str_strip_whitespace=True)


class UserProfileResponse(BaseModel):

    delivery_city_supported: bool = True

    user_id: UUID

    diet: UserDiet

    allergens: list[str]

    @field_validator("allergens")
    @classmethod
    def catalog_tags(cls, tags: list[str]) -> list[str]:
        # Project legacy spellings without rewriting saved rows on read.
        return sorted({canonical_allergen(tag) for tag in tags})

    budget: Decimal

    city: str

    address: str

    latitude: float

    longitude: float

    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)