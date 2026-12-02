"""Pydantic schemas for trainer assessment allocation, quiz questions, trainee submission, and evaluation."""

from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict, model_validator


class AllocationQuestionInput(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=400, description="Question prompt")
    options: List[str] = Field(..., min_length=2, max_length=6, description="Multiple-choice options")
    correct_index: int = Field(..., ge=0, description="Zero-based index of the correct option")

    @model_validator(mode="after")
    def validate_options_and_index(self) -> "AllocationQuestionInput":
        cleaned = [opt.strip() for opt in self.options]
        if any(not opt for opt in cleaned):
            raise ValueError("All answer options must be non-empty")
        if self.correct_index >= len(cleaned):
            raise ValueError("correct_index must refer to a valid option")
        self.prompt = self.prompt.strip()
        if not self.prompt:
            raise ValueError("Question prompt must not be empty")
        self.options = cleaned
        return self


class AllocationQuestionView(BaseModel):
    id: str
    prompt: str
    options: List[str]
    correct_index: Optional[int] = None


class AllocationCreate(BaseModel):
    module_id: int
    batch_id: Optional[int] = Field(None, description="Target entire batch when trainee_ids is omitted")
    trainee_ids: Optional[List[int]] = Field(None, description="Specific trainee IDs to allocate to")
    title: Optional[str] = Field(None, max_length=160, description="Assessment title (defaults to module name)")
    instructions: Optional[str] = Field(None, max_length=500, description="Optional assessment guidelines")
    due_date: Optional[date] = Field(None, description="Optional completion deadline")
    questions: Optional[List[AllocationQuestionInput]] = Field(
        None,
        min_length=1,
        max_length=20,
        description="Optional multiple-choice quiz questions attached to the assessment",
    )


class AllocationSubmit(BaseModel):
    submission_note: Optional[str] = Field(None, max_length=500, description="Trainee work link or notes")
    answers: Optional[List[int]] = Field(None, description="Selected option index for each quiz question")


class AllocationEvaluate(BaseModel):
    score: float = Field(..., ge=0.0, description="Raw score within module max_score")
    errors: int = Field(0, ge=0, description="Recorded error count")
    time_seconds: int = Field(900, gt=0, description="Completion duration in seconds")
    log_session: bool = Field(True, description="Create an official AssessmentSession entry")


class AllocationItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: int
    batch_name: Optional[str] = None
    trainee_id: int
    trainee_name: Optional[str] = None
    module_id: int
    module_name: Optional[str] = None
    module_max_score: Optional[float] = None
    title: str
    instructions: Optional[str] = None
    due_date: Optional[date] = None
    questions: List[AllocationQuestionView] = []
    allocated_by: Optional[int] = None
    allocated_by_name: Optional[str] = None
    allocated_at: datetime
    status: str
    submitted_at: Optional[datetime] = None
    submission_note: Optional[str] = None
    submission_answers: Optional[List[int]] = None
    quiz_correct_count: Optional[int] = None
    quiz_total_questions: Optional[int] = None
    session_id: Optional[int] = None
    evaluated_score: Optional[float] = None
    evaluated_at: Optional[datetime] = None


class AllocationBulkResponse(BaseModel):
    created_count: int
    items: List[AllocationItemResponse]
