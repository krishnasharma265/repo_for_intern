"""dish spice nlevd

Revision ID: 615c8fd79bd0
Revises: 87bc6c7d3e41
Create Date: 2026-12-22 21:56:28.357738

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '615c8fd79bd0'
down_revision: Union[str, Sequence[str], None] = '87bc6c7d3e41'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
