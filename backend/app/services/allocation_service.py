"""Service layer for trainer assessment allocations, quiz auto-grading, trainee submissions, and evaluation."""

from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy.orm import Session as DbSession, joinedload

from app.core.deps import verify_batch_access, verify_trainee_cohort_access
from app.core.exceptions import AppException
from app.models.assessment_allocation import AssessmentAllocation
from app.models.module import Module
from app.models.session import Session as AssessmentSession
from app.models.trainee import Trainee
from app.models.user import User
from app.schemas.allocation import (
    AllocationBulkResponse,
    AllocationCreate,
    AllocationEvaluate,
    AllocationItemResponse,
    AllocationQuestionView,
    AllocationSubmit,
)
from app.services.audit_service import record_audit_log
from app.services.notification_service import (
    notify_allocation_updated,
    notify_allocations_created,
)


class AllocationService:
    def __init__(self, db: DbSession):
        self.db = db

    def _to_response(self, row: AssessmentAllocation, viewer_role: str = "trainer") -> AllocationItemResponse:
        # Hide answer keys from trainees until the quiz has been evaluated.
        reveal_answers = viewer_role in ("admin", "trainer") or row.status == "Evaluated"
        raw_questions = row.questions or []
        question_views = [
            AllocationQuestionView(
                id=str(q.get("id") or f"q{idx + 1}"),
                prompt=q["prompt"],
                options=q["options"],
                correct_index=q.get("correct_index") if reveal_answers else None,
            )
            for idx, q in enumerate(raw_questions)
        ]

        return AllocationItemResponse(
            id=row.id,
            batch_id=row.batch_id,
            batch_name=row.batch.name if row.batch else None,
            trainee_id=row.trainee_id,
            trainee_name=row.trainee.name if row.trainee else None,
            module_id=row.module_id,
            module_name=row.module.name if row.module else None,
            module_max_score=row.module.max_score if row.module else None,
            title=row.title,
            instructions=row.instructions,
            due_date=row.due_date,
            questions=question_views,
            allocated_by=row.allocated_by,
            allocated_by_name=row.allocator.email if row.allocator else None,
            allocated_at=row.allocated_at,
            status=row.status,
            submitted_at=row.submitted_at,
            submission_note=row.submission_note,
            submission_answers=row.submission_answers,
            quiz_correct_count=row.quiz_correct_count,
            quiz_total_questions=row.quiz_total_questions or (len(question_views) if question_views else None),
            session_id=row.session_id,
            evaluated_score=row.evaluated_score,
            evaluated_at=row.evaluated_at,
        )

    def _load_with_relations(self, allocation_id: int) -> Optional[AssessmentAllocation]:
        return (
            self.db.query(AssessmentAllocation)
            .options(
                joinedload(AssessmentAllocation.batch),
                joinedload(AssessmentAllocation.trainee),
                joinedload(AssessmentAllocation.module),
                joinedload(AssessmentAllocation.allocator),
            )
            .filter(AssessmentAllocation.id == allocation_id)
            .first()
        )

    def allocate_assessments(self, payload: AllocationCreate, caller: User) -> AllocationBulkResponse:
        """Allocates a module assessment (optionally with quiz questions) to a batch or selected trainees."""
        module = self.db.query(Module).filter(Module.id == payload.module_id).first()
        if not module:
            raise AppException(code="MODULE_NOT_FOUND", message=f"Module with ID {payload.module_id} not found", status_code=404)

        target_trainees: List[Trainee] = []
        if payload.trainee_ids:
            unique_ids = list(dict.fromkeys(payload.trainee_ids))
            for tid in unique_ids:
                verify_trainee_cohort_access(tid, caller, self.db)
                trainee = self.db.query(Trainee).filter(Trainee.id == tid).first()
                if not trainee:
                    raise AppException(code="TRAINEE_NOT_FOUND", message=f"Trainee with ID {tid} not found", status_code=404)
                target_trainees.append(trainee)
        elif payload.batch_id is not None:
            verify_batch_access(payload.batch_id, caller, self.db)
            target_trainees = (
                self.db.query(Trainee)
                .filter(Trainee.batch_id == payload.batch_id)
                .order_by(Trainee.name.asc())
                .all()
            )
            if not target_trainees:
                raise AppException(
                    code="EMPTY_BATCH",
                    message="Cannot allocate assessments to a batch with no enrolled trainees",
                    status_code=400,
                )
        else:
            raise AppException(
                code="ALLOCATION_TARGET_REQUIRED",
                message="Provide either batch_id or trainee_ids to allocate an assessment",
                status_code=400,
            )

        clean_title = (payload.title or "").strip() or f"{module.name} Assessment"
        clean_instructions = (payload.instructions or "").strip() or None
        serialized_questions = (
            [
                {
                    "id": f"q{idx + 1}",
                    "prompt": q.prompt,
                    "options": q.options,
                    "correct_index": q.correct_index,
                }
                for idx, q in enumerate(payload.questions)
            ]
            if payload.questions
            else None
        )
        total_q = len(serialized_questions) if serialized_questions else None
        now_utc = datetime.now(timezone.utc)

        created_rows: List[AssessmentAllocation] = []
        for trainee in target_trainees:
            row = AssessmentAllocation(
                batch_id=trainee.batch_id,
                trainee_id=trainee.id,
                module_id=module.id,
                title=clean_title,
                instructions=clean_instructions,
                due_date=payload.due_date,
                questions=serialized_questions,
                quiz_total_questions=total_q,
                allocated_by=caller.id,
                allocated_at=now_utc,
                status="Assigned",
            )
            self.db.add(row)
            created_rows.append(row)

        self.db.flush()

        record_audit_log(
            db=self.db,
            actor_id=caller.id,
            action="create",
            entity_type="assessment_allocation",
            entity_id=created_rows[0].id,
            before=None,
            after={
                "count": len(created_rows),
                "module_id": module.id,
                "title": clean_title,
                "question_count": total_q or 0,
                "trainee_ids": [r.trainee_id for r in created_rows],
                "due_date": payload.due_date.isoformat() if payload.due_date else None,
            },
        )
        self.db.commit()

        loaded = (
            self.db.query(AssessmentAllocation)
            .options(
                joinedload(AssessmentAllocation.batch),
                joinedload(AssessmentAllocation.trainee),
                joinedload(AssessmentAllocation.module),
                joinedload(AssessmentAllocation.allocator),
            )
            .filter(AssessmentAllocation.id.in_([r.id for r in created_rows]))
            .order_by(AssessmentAllocation.id.asc())
            .all()
        )
        notify_allocations_created(loaded)
        return AllocationBulkResponse(
            created_count=len(loaded),
            items=[self._to_response(item, viewer_role=caller.role) for item in loaded],
        )

    def list_batch_allocations(self, batch_id: int, viewer_role: str = "trainer") -> List[AllocationItemResponse]:
        rows = (
            self.db.query(AssessmentAllocation)
            .options(
                joinedload(AssessmentAllocation.batch),
                joinedload(AssessmentAllocation.trainee),
                joinedload(AssessmentAllocation.module),
                joinedload(AssessmentAllocation.allocator),
            )
            .filter(AssessmentAllocation.batch_id == batch_id)
            .order_by(AssessmentAllocation.allocated_at.desc(), AssessmentAllocation.id.desc())
            .all()
        )
        return [self._to_response(r, viewer_role=viewer_role) for r in rows]

    def list_trainee_allocations(self, trainee_id: int, viewer_role: str = "trainee") -> List[AllocationItemResponse]:
        trainee = self.db.query(Trainee).filter(Trainee.id == trainee_id).first()
        if not trainee:
            raise AppException(code="TRAINEE_NOT_FOUND", message=f"Trainee with ID {trainee_id} not found", status_code=404)

        rows = (
            self.db.query(AssessmentAllocation)
            .options(
                joinedload(AssessmentAllocation.batch),
                joinedload(AssessmentAllocation.trainee),
                joinedload(AssessmentAllocation.module),
                joinedload(AssessmentAllocation.allocator),
            )
            .filter(AssessmentAllocation.trainee_id == trainee_id)
            .order_by(AssessmentAllocation.allocated_at.desc(), AssessmentAllocation.id.desc())
            .all()
        )
        return [self._to_response(r, viewer_role=viewer_role) for r in rows]

    def submit_allocation(
        self, allocation_id: int, payload: AllocationSubmit, caller: User
    ) -> AllocationItemResponse:
        row = self._load_with_relations(allocation_id)
        if not row:
            raise AppException(code="ALLOCATION_NOT_FOUND", message=f"Assessment allocation {allocation_id} not found", status_code=404)

        if caller.role == "trainee" and caller.trainee_id != row.trainee_id:
            raise AppException(
                code="FORBIDDEN_RESOURCE_ACCESS",
                message="Trainees can only submit their own allocated assessments",
                status_code=403,
            )

        if row.status == "Evaluated":
            raise AppException(
                code="INVALID_STATE_TRANSITION",
                message="Cannot submit an assessment that has already been evaluated",
                status_code=400,
            )

        now_utc = datetime.now(timezone.utc)
        before = {"status": row.status, "submission_note": row.submission_note}
        questions = row.questions or []

        if questions:
            answers = payload.answers
            if not answers or len(answers) != len(questions):
                raise AppException(
                    code="INCOMPLETE_QUIZ_ANSWERS",
                    message=f"All {len(questions)} quiz questions must be answered before submitting",
                    status_code=422,
                )

            correct_count = 0
            for idx, q in enumerate(questions):
                chosen = answers[idx]
                options = q.get("options") or []
                if chosen is None or chosen < 0 or chosen >= len(options):
                    raise AppException(
                        code="INVALID_QUIZ_ANSWER",
                        message=f"Answer for question {idx + 1} is out of range",
                        status_code=422,
                    )
                if chosen == q.get("correct_index"):
                    correct_count += 1

            total_q = len(questions)
            max_score = row.module.max_score if row.module and row.module.max_score > 0 else 100.0
            raw_score = round((correct_count / total_q) * max_score, 2)
            pct_score = round((correct_count / total_q) * 100.0, 2)

            session = AssessmentSession(
                trainee_id=row.trainee_id,
                module_id=row.module_id,
                score=raw_score,
                errors=total_q - correct_count,
                time_seconds=max(60, total_q * 60),
                created_at=now_utc,
                created_by=caller.id,
                is_practice=False,
            )
            self.db.add(session)
            self.db.flush()

            row.submission_answers = list(answers)
            row.quiz_correct_count = correct_count
            row.quiz_total_questions = total_q
            row.submission_note = (payload.submission_note or "").strip() or row.submission_note
            row.submitted_at = now_utc
            row.status = "Evaluated"
            row.session_id = session.id
            row.evaluated_score = pct_score
            row.evaluated_at = now_utc
            row.evaluated_by = row.allocated_by
            self.db.flush()

            record_audit_log(
                db=self.db,
                actor_id=caller.id,
                action="update",
                entity_type="assessment_allocation",
                entity_id=row.id,
                before=before,
                after={
                    "status": row.status,
                    "quiz_correct_count": correct_count,
                    "quiz_total_questions": total_q,
                    "evaluated_score": pct_score,
                    "session_id": session.id,
                },
            )
            self.db.commit()
            notify_allocation_updated("assessment_evaluated", row)
            return self._to_response(self._load_with_relations(row.id), viewer_role=caller.role)

        row.status = "Submitted"
        row.submitted_at = now_utc
        row.submission_note = (payload.submission_note or "").strip() or row.submission_note
        self.db.flush()

        record_audit_log(
            db=self.db,
            actor_id=caller.id,
            action="update",
            entity_type="assessment_allocation",
            entity_id=row.id,
            before=before,
            after={"status": row.status, "submission_note": row.submission_note},
        )
        self.db.commit()
        notify_allocation_updated("assessment_submitted", row)
        return self._to_response(self._load_with_relations(row.id), viewer_role=caller.role)

    def evaluate_allocation(
        self, allocation_id: int, payload: AllocationEvaluate, caller: User
    ) -> AllocationItemResponse:
        row = self._load_with_relations(allocation_id)
        if not row:
            raise AppException(code="ALLOCATION_NOT_FOUND", message=f"Assessment allocation {allocation_id} not found", status_code=404)

        verify_trainee_cohort_access(row.trainee_id, caller, self.db)

        if row.status == "Evaluated":
            raise AppException(
                code="ALREADY_EVALUATED",
                message="This allocated assessment has already been evaluated",
                status_code=400,
            )

        max_score = row.module.max_score if row.module and row.module.max_score > 0 else 100.0
        if payload.score > max_score:
            raise AppException(
                code="SCORE_EXCEEDS_MAX",
                message=f"Score ({payload.score}) exceeds module max_score ({max_score})",
                status_code=422,
            )

        now_utc = datetime.now(timezone.utc)
        before = {"status": row.status, "evaluated_score": row.evaluated_score, "session_id": row.session_id}

        created_session_id = None
        if payload.log_session:
            session = AssessmentSession(
                trainee_id=row.trainee_id,
                module_id=row.module_id,
                score=payload.score,
                errors=payload.errors,
                time_seconds=payload.time_seconds,
                created_at=now_utc,
                created_by=caller.id,
                is_practice=False,
            )
            self.db.add(session)
            self.db.flush()
            created_session_id = session.id

        pct_score = round((payload.score / max_score) * 100.0, 2)
        row.status = "Evaluated"
        row.session_id = created_session_id
        row.evaluated_score = pct_score
        row.evaluated_at = now_utc
        row.evaluated_by = caller.id
        self.db.flush()

        record_audit_log(
            db=self.db,
            actor_id=caller.id,
            action="update",
            entity_type="assessment_allocation",
            entity_id=row.id,
            before=before,
            after={
                "status": row.status,
                "evaluated_score": row.evaluated_score,
                "session_id": row.session_id,
            },
        )
        self.db.commit()
        notify_allocation_updated("assessment_evaluated", row)
        return self._to_response(self._load_with_relations(row.id), viewer_role=caller.role)

    def delete_allocation(self, allocation_id: int, caller: User) -> None:
        row = self._load_with_relations(allocation_id)
        if not row:
            raise AppException(code="ALLOCATION_NOT_FOUND", message=f"Assessment allocation {allocation_id} not found", status_code=404)

        verify_trainee_cohort_access(row.trainee_id, caller, self.db)

        record_audit_log(
            db=self.db,
            actor_id=caller.id,
            action="delete",
            entity_type="assessment_allocation",
            entity_id=row.id,
            before={"id": row.id, "trainee_id": row.trainee_id, "module_id": row.module_id, "status": row.status},
            after=None,
        )
        self.db.delete(row)
        self.db.commit()
