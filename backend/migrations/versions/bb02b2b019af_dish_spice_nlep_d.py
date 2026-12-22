"""dish spice nlep;d

Revision ID: bb02b2b019af
Revises: 615c8fd79bd0
Create Date: 2026-12-22 22:10:19.769482

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'bb02b2b019af'
down_revision: Union[str, Sequence[str], None] = '615c8fd79bd0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
