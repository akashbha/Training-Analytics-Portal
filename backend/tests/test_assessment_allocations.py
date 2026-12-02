"""Tests for trainer assessment allocations, trainee submissions, evaluation, and cohort RBAC."""

from datetime import date, timedelta
from app.core.security import create_access_token
from app.models.audit_log import AuditLog
from app.models.batch import Batch
from app.models.module import Module
from app.models.session import Session as AssessmentSession
from app.models.trainee import Trainee


def _headers(user_id: int, role: str, trainee_id=None):
    token = create_access_token(data={"sub": str(user_id), "role": role, "trainee_id": trainee_id})
    return {"Authorization": f"Bearer {token}"}


def test_trainer_allocate_batch_submit_and_evaluate_lifecycle(client, db_session):
    trainer_h = _headers(10, "trainer")
    trainee1_h = _headers(11, "trainee", trainee_id=1)
    trainee2_h = _headers(12, "trainee", trainee_id=2)

    mod = Module(name="Kubernetes Allocation Lab", max_score=50.0)
    db_session.add(mod)
    db_session.commit()

    due = (date.today() + timedelta(days=5)).isoformat()
    res = client.post(
        "/allocations",
        json={
            "batch_id": 1,
            "module_id": mod.id,
            "title": "K8s Ingress Practical",
            "instructions": "Deploy ingress controller and attach screenshot.",
            "due_date": due,
        },
        headers=trainer_h,
    )
    assert res.status_code == 201
    created = res.json()
    assert created["created_count"] >= 2
    alloc_for_t1 = next(item for item in created["items"] if item["trainee_id"] == 1)
    assert alloc_for_t1["status"] == "Assigned"
    assert alloc_for_t1["title"] == "K8s Ingress Practical"
    assert alloc_for_t1["module_max_score"] == 50.0

    # Audit log recorded
    audit_row = db_session.query(AuditLog).filter(
        AuditLog.entity_type == "assessment_allocation",
        AuditLog.action == "create",
    ).first()
    assert audit_row is not None

    # Trainee 1 can list own allocations; Trainee 2 cannot view Trainee 1's allocations
    own_res = client.get("/trainees/1/allocations", headers=trainee1_h)
    assert own_res.status_code == 200
    assert any(a["id"] == alloc_for_t1["id"] for a in own_res.json())

    other_res = client.get("/trainees/1/allocations", headers=trainee2_h)
    assert other_res.status_code == 403

    # Trainee 2 cannot submit Trainee 1's allocation
    bad_sub = client.post(
        f"/allocations/{alloc_for_t1['id']}/submit",
        json={"submission_note": "Trying someone else"},
        headers=trainee2_h,
    )
    assert bad_sub.status_code == 403

    # Trainee 1 submits allocation
    sub_res = client.post(
        f"/allocations/{alloc_for_t1['id']}/submit",
        json={"submission_note": "https://github.com/t1/k8s-lab"},
        headers=trainee1_h,
    )
    assert sub_res.status_code == 200
    assert sub_res.json()["status"] == "Submitted"
    assert sub_res.json()["submission_note"] == "https://github.com/t1/k8s-lab"

    # Score above module max_score (50) is rejected
    bad_eval = client.post(
        f"/allocations/{alloc_for_t1['id']}/evaluate",
        json={"score": 75.0, "errors": 0, "time_seconds": 600, "log_session": True},
        headers=trainer_h,
    )
    assert bad_eval.status_code == 422

    # Trainer evaluates allocation and creates an official graded session (45/50 = 90%)
    eval_res = client.post(
        f"/allocations/{alloc_for_t1['id']}/evaluate",
        json={"score": 45.0, "errors": 1, "time_seconds": 900, "log_session": True},
        headers=trainer_h,
    )
    assert eval_res.status_code == 200
    ev = eval_res.json()
    assert ev["status"] == "Evaluated"
    assert ev["evaluated_score"] == 90.0
    assert ev["session_id"] is not None

    sess = db_session.query(AssessmentSession).filter(AssessmentSession.id == ev["session_id"]).first()
    assert sess is not None
    assert sess.score == 45.0
    assert sess.is_practice is False


def test_trainer_cohort_scoping_and_trainee_blocked_from_allocating(client, db_session):
    trainer_h = _headers(10, "trainer")
    trainee1_h = _headers(11, "trainee", trainee_id=1)

    mod = Module(name="Scoped Assessment Module", max_score=100.0)
    unassigned_batch = Batch(name="Unassigned Batch Z", start_date=date(2026, 1, 1), end_date=date(2026, 6, 1))
    db_session.add_all([mod, unassigned_batch])
    db_session.flush()

    t_other = Trainee(name="Outside Trainee", email="outside@test.internal", batch_id=unassigned_batch.id)
    db_session.add(t_other)
    db_session.commit()

    # Trainee cannot allocate assessments
    t_res = client.post(
        "/allocations",
        json={"batch_id": 1, "module_id": mod.id, "title": "Unauthorized"},
        headers=trainee1_h,
    )
    assert t_res.status_code == 403

    # Trainer cannot allocate to unassigned batch
    b_res = client.post(
        "/allocations",
        json={"batch_id": unassigned_batch.id, "module_id": mod.id, "title": "Cross-Cohort"},
        headers=trainer_h,
    )
    assert b_res.status_code == 403

    # Trainer cannot allocate directly to unassigned trainee
    i_res = client.post(
        "/allocations",
        json={"trainee_ids": [t_other.id], "module_id": mod.id, "title": "Cross-Cohort Trainee"},
        headers=trainer_h,
    )
    assert i_res.status_code == 403


def test_five_question_quiz_allocation_masks_keys_and_auto_grades(client, db_session):
    trainer_h = _headers(10, "trainer")
    trainee1_h = _headers(11, "trainee", trainee_id=1)

    mod = Module(name="Docker Quiz Module", max_score=100.0)
    db_session.add(mod)
    db_session.commit()

    questions = [
        {"prompt": f"Question {i + 1}?", "options": ["Opt A", "Opt B", "Opt C", "Opt D"], "correct_index": i % 4}
        for i in range(5)
    ]

    create_res = client.post(
        "/allocations",
        json={
            "trainee_ids": [1],
            "module_id": mod.id,
            "title": "Docker 5-Question Quiz",
            "questions": questions,
        },
        headers=trainer_h,
    )
    assert create_res.status_code == 201
    created = create_res.json()["items"][0]
    assert created["quiz_total_questions"] == 5
    # Trainer sees correct_index immediately
    assert created["questions"][0]["correct_index"] == 0

    # Trainee fetches own quiz before submission: correct_index MUST be masked (None)
    t_list = client.get("/trainees/1/allocations", headers=trainee1_h)
    assert t_list.status_code == 200
    t_quiz = next(x for x in t_list.json() if x["id"] == created["id"])
    assert all(q["correct_index"] is None for q in t_quiz["questions"])

    # Incomplete answers rejected with 422
    bad_sub = client.post(
        f"/allocations/{created['id']}/submit",
        json={"answers": [0, 1]},
        headers=trainee1_h,
    )
    assert bad_sub.status_code == 422

    # Submit 4 out of 5 correct answers -> 80.0% auto-graded and logged as AssessmentSession
    answers = [0, 1, 2, 3, 2]  # q5 correct_index is 0, trainee selects 2
    sub_res = client.post(
        f"/allocations/{created['id']}/submit",
        json={"answers": answers, "submission_note": "Completed all 5 quiz questions"},
        headers=trainee1_h,
    )
    assert sub_res.status_code == 200
    graded = sub_res.json()
    assert graded["status"] == "Evaluated"
    assert graded["quiz_correct_count"] == 4
    assert graded["quiz_total_questions"] == 5
    assert graded["evaluated_score"] == 80.0
    assert graded["submission_answers"] == answers
    assert graded["session_id"] is not None
    # After evaluation, answer keys are revealed for review
    assert graded["questions"][4]["correct_index"] == 0

    sess = db_session.query(AssessmentSession).filter(AssessmentSession.id == graded["session_id"]).first()
    assert sess is not None
    assert sess.score == 80.0
    assert sess.errors == 1
    assert sess.is_practice is False
