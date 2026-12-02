"""Central export registry for all SQLAlchemy ORM models.
Ensures unified metadata discovery for Alembic migrations, test harnesses, and seed scripts.
"""

from app.db.base import Base
from app.models.batch import Batch
from app.models.trainee import Trainee
from app.models.module import Module
from app.models.session import Session
from app.models.user import User
from app.models.audit_log import AuditLog
from app.models.remediation import Remediation
from app.models.trainee_goal import TraineeGoal
from app.models.session_note import SessionNote
from app.models.batch_trainer import BatchTrainer
from app.models.message import Message
from app.models.message_attachment import MessageAttachment
from app.models.help_chunk import HelpChunk
from app.models.revoked_token import RevokedToken
from app.models.assessment_allocation import AssessmentAllocation
from app.models.learning import (
    LearningSubject,
    LearningModule,
    LearningLesson,
    LearningProgress,
    LearningAssignment,
    LearningSubmission,
)

__all__ = [
    "Base",
    "Batch",
    "Trainee",
    "Module",
    "Session",
    "User",
    "AuditLog",
    "Remediation",
    "TraineeGoal",
    "SessionNote",
    "BatchTrainer",
    "Message",
    "MessageAttachment",
    "HelpChunk",
    "RevokedToken",
    "LearningSubject",
    "LearningModule",
    "LearningLesson",
    "LearningProgress",
    "LearningAssignment",
    "LearningSubmission",
]
