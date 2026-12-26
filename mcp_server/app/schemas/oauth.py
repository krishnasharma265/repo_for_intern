from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class InactiveOAuthToken(BaseModel):

    model_config = ConfigDict(extra="forbid")

    active: Literal[False]


class ActiveOAuthToken(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True
    )

    active: Literal[True]

    sub: str

    client_id: str = Field(min_length=1)

    scope: str

    aud: str

    iss: str

    exp: int

    grant_id: str = Field(min_length=1)

    token_type: Literal["Bearer"]

    @property
    def user_id(self) -> UUID:

        return UUID(self.sub)

    @property
    def scopes(self) -> frozenset[str]:

        return frozenset(
            self.scope.split()
        )