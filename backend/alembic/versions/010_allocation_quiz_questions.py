"""Add quiz question and submission answer columns to assessment_allocations.

Revision ID: 010_allocation_quiz_questions
Revises: 009_assessment_allocations
Create Date: 2026-11-30 14:38:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "010_allocation_quiz_questions"
down_revision = "009_assessment_allocations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("assessment_allocations", sa.Column("questions", sa.JSON(), nullable=True))
    op.add_column("assessment_allocations", sa.Column("submission_answers", sa.JSON(), nullable=True))
    op.add_column("assessment_allocations", sa.Column("quiz_correct_count", sa.Integer(), nullable=True))
    op.add_column("assessment_allocations", sa.Column("quiz_total_questions", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("assessment_allocations", "quiz_total_questions")
    op.drop_column("assessment_allocations", "quiz_correct_count")
    op.drop_column("assessment_allocations", "submission_answers")
    op.drop_column("assessment_allocations", "questions")
