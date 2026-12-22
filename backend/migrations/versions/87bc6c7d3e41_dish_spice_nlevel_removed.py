"""dish spice nlevel removed

Revision ID: 87bc6c7d3e41
Revises: 88905f5f6174
Create Date: 2026-12-22 21:54:45.753142

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '87bc6c7d3e41'
down_revision: Union[str, Sequence[str], None] = '88905f5f6174'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint(
        "ck_dish_spice_level",
        "dishes",
        type_="check"
    )


def downgrade() -> None:
    op.create_check_constraint(
        "ck_dish_spice_level",
        "dishes",
        "spice_level BETWEEN 1 AND 5"
    )