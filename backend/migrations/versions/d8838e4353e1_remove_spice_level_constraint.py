"""remove spice level constraint

Revision ID: d8838e4353e1
Revises: bb02b2b019af
Create Date: 2026-12-22 22:18:46.309825

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'd8838e4353e1'
down_revision: Union[str, Sequence[str], None] = 'bb02b2b019af'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 87bc6c7d3e41 already removed this check on the normal upgrade path.
    op.execute("ALTER TABLE dishes DROP CONSTRAINT IF EXISTS ck_dish_spice_level")


def downgrade() -> None:
    # The parent has no spice check. Only 87bc6c7d3e41 should restore it.
    pass
