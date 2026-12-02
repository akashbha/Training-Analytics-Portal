"""Assessment allocations table for trainer-assigned cohort and trainee evaluations.

Revision ID: 009_assessment_allocations
Revises: 008_learning_path_foundation
Create Date: 2026-11-30 14:10:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "009_assessment_allocations"
down_revision = "008_learning_path_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "assessment_allocations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("batch_id", sa.Integer(), sa.ForeignKey("batches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("trainee_id", sa.Integer(), sa.ForeignKey("trainees.id", ondelete="CASCADE"), nullable=False),
        sa.Column("module_id", sa.Integer(), sa.ForeignKey("modules.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("instructions", sa.String(length=500), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("allocated_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("allocated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("status", sa.String(length=30), server_default="Assigned", nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submission_note", sa.String(length=500), nullable=True),
        sa.Column("session_id", sa.Integer(), sa.ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("evaluated_score", sa.Float(), nullable=True),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("evaluated_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    )
    op.create_index("ix_assessment_allocations_id", "assessment_allocations", ["id"])
    op.create_index("ix_assessment_allocations_batch_id", "assessment_allocations", ["batch_id"])
    op.create_index("ix_assessment_allocations_trainee_id", "assessment_allocations", ["trainee_id"])
    op.create_index("ix_assessment_allocations_module_id", "assessment_allocations", ["module_id"])
    op.create_index("ix_allocations_batch_status", "assessment_allocations", ["batch_id", "status"])
    op.create_index("ix_allocations_trainee_status", "assessment_allocations", ["trainee_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_allocations_trainee_status", table_name="assessment_allocations")
    op.drop_index("ix_allocations_batch_status", table_name="assessment_allocations")
    op.drop_index("ix_assessment_allocations_module_id", table_name="assessment_allocations")
    op.drop_index("ix_assessment_allocations_trainee_id", table_name="assessment_allocations")
    op.drop_index("ix_assessment_allocations_batch_id", table_name="assessment_allocations")
    op.drop_index("ix_assessment_allocations_id", table_name="assessment_allocations")
    op.drop_table("assessment_allocations")
