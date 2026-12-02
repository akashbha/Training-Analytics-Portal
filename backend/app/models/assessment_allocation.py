"""ORM model for trainer-allocated curriculum assessments across batches or individual trainees."""

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey, Index, JSON
from sqlalchemy.orm import relationship
from app.db.base import Base


class AssessmentAllocation(Base):
    __tablename__ = "assessment_allocations"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id", ondelete="CASCADE"), nullable=False, index=True)
    trainee_id = Column(Integer, ForeignKey("trainees.id", ondelete="CASCADE"), nullable=False, index=True)
    module_id = Column(Integer, ForeignKey("modules.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(160), nullable=False)
    instructions = Column(String(500), nullable=True)
    due_date = Column(Date, nullable=True)
    questions = Column(JSON, nullable=True)

    allocated_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    allocated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    # Lifecycle: "Assigned" -> "Submitted" -> "Evaluated"
    status = Column(String(30), default="Assigned", nullable=False)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    submission_note = Column(String(500), nullable=True)
    submission_answers = Column(JSON, nullable=True)
    quiz_correct_count = Column(Integer, nullable=True)
    quiz_total_questions = Column(Integer, nullable=True)

    session_id = Column(Integer, ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True)
    evaluated_score = Column(Float, nullable=True)
    evaluated_at = Column(DateTime(timezone=True), nullable=True)
    evaluated_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    __table_args__ = (
        Index("ix_allocations_batch_status", "batch_id", "status"),
        Index("ix_allocations_trainee_status", "trainee_id", "status"),
    )

    batch = relationship("Batch")
    trainee = relationship("Trainee", backref="assessment_allocations")
    module = relationship("Module")
    allocator = relationship("User", foreign_keys=[allocated_by])
    evaluator = relationship("User", foreign_keys=[evaluated_by])
    session = relationship("Session", foreign_keys=[session_id])
