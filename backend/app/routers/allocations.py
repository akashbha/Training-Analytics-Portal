"""FastAPI router for trainer-to-trainee assessment allocations, trainee submissions, and evaluations."""

from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import (
    get_current_user,
    get_db,
    require_staff,
    verify_batch_access,
    verify_trainee_cohort_access,
)
from app.models.user import User
from app.schemas.allocation import (
    AllocationBulkResponse,
    AllocationCreate,
    AllocationEvaluate,
    AllocationItemResponse,
    AllocationSubmit,
)
from app.services.allocation_service import AllocationService

router = APIRouter(tags=["Assessment Allocations"])


@router.post("/allocations", response_model=AllocationBulkResponse, status_code=status.HTTP_201_CREATED)
def allocate_assessments(
    payload: AllocationCreate,
    db: Session = Depends(get_db),
    staff: User = Depends(require_staff),
):
    """Allocates a module assessment to an entire cohort batch or selected trainees (Staff only)."""
    return AllocationService(db).allocate_assessments(payload, caller=staff)


@router.get("/batches/{batch_id}/allocations", response_model=List[AllocationItemResponse])
def get_batch_allocations(
    batch_id: int,
    db: Session = Depends(get_db),
    staff: User = Depends(require_staff),
):
    """Lists all allocated assessments within a batch (Staff only, cohort-scoped)."""
    verify_batch_access(batch_id, staff, db)
    return AllocationService(db).list_batch_allocations(batch_id, viewer_role=staff.role)


@router.get("/trainees/{trainee_id}/allocations", response_model=List[AllocationItemResponse])
def get_trainee_allocations(
    trainee_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lists assessments allocated to a trainee (owner trainee, assigned cohort trainer, or admin)."""
    verify_trainee_cohort_access(trainee_id, current_user, db)
    return AllocationService(db).list_trainee_allocations(trainee_id, viewer_role=current_user.role)


@router.post("/allocations/{allocation_id}/submit", response_model=AllocationItemResponse)
def submit_allocation(
    allocation_id: int,
    payload: AllocationSubmit,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Allows a trainee to submit their allocated assessment for trainer evaluation."""
    return AllocationService(db).submit_allocation(allocation_id, payload, caller=current_user)


@router.post("/allocations/{allocation_id}/evaluate", response_model=AllocationItemResponse)
def evaluate_allocation(
    allocation_id: int,
    payload: AllocationEvaluate,
    db: Session = Depends(get_db),
    staff: User = Depends(require_staff),
):
    """Evaluates an allocated assessment and optionally logs an official graded session (Staff only)."""
    return AllocationService(db).evaluate_allocation(allocation_id, payload, caller=staff)


@router.delete("/allocations/{allocation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_allocation(
    allocation_id: int,
    db: Session = Depends(get_db),
    staff: User = Depends(require_staff),
):
    """Removes an allocated assessment record (Staff only, cohort-scoped)."""
    AllocationService(db).delete_allocation(allocation_id, caller=staff)
    return None
