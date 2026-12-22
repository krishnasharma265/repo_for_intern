"""remove spice level constraint

Revision ID: d8838e4353e1
Revises: bb02b2b019af
Create Date: 2026-12-22 22:18:46.309825

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd8838e4353e1'
down_revision: Union[str, Sequence[str], None] = 'bb02b2b019af'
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