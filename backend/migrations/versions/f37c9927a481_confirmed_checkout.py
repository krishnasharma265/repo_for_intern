"""Distinguish explicit checkout approval from pending requests."""

from alembic import op

revision = "f37c9927a481"
down_revision = "a74e04e68840"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TYPE confirmation_status_enum ADD VALUE 'CONFIRMED' AFTER 'PENDING'")


def downgrade() -> None:
    # The cast rejects CONFIRMED rows. PostgreSQL rolls back the entire
    # migration rather than silently changing or deleting approvals.
    op.execute("ALTER TYPE confirmation_status_enum RENAME TO confirmation_status_old")
    op.execute("""
        CREATE TYPE confirmation_status_enum AS ENUM
        ('PENDING', 'CONSUMED', 'EXPIRED', 'INVALIDATED')
    """)
    op.execute("""
        ALTER TABLE order_confirmations
        ALTER COLUMN status TYPE confirmation_status_enum
        USING status::text::confirmation_status_enum
    """)
    op.execute("DROP TYPE confirmation_status_old")
