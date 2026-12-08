"""Project folders and workspace documents."""
from alembic import op
import sqlalchemy as sa

revision = "b76aa245ef21"
down_revision = "a317c8d90e21"

def upgrade():
    op.add_column("projects", sa.Column("category", sa.String(12), nullable=False, server_default="internal"))
    op.create_table("project_documents",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("project_id", sa.String(36), sa.ForeignKey("projects.id"), nullable=False, index=True),
        sa.Column("uploader_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(240), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False))

def downgrade():
    op.drop_table("project_documents")
    op.drop_column("projects", "category")
