# Project Report: Training Analytics Portal

**Current Status:** Full-stack implementation complete through Alembic revision `010_allocation_quiz_questions` (`225` backend Pytest tests passing, `26` frontend Vitest tests passing, Vite production build verified).

---

## 1. Problem Statement & Solution Overview

Technical training cohorts often track student assessments across disconnected spreadsheets, inconsistent grading scales, and ad-hoc instructor notes. This introduces four operational gaps:

1. **Inconsistent Grading Scales:** Modules use different score ceilings (e.g., `20`, `50`, or `100` marks), making cross-module comparisons error-prone.
2. **Delayed Risk Detection:** Struggling trainees are frequently identified only after failing milestone evaluations.
3. **Unclosed Intervention & Assessment Loops:** Trainers lack a unified workflow to allocate scheduled module assessments, assign targeted remedial drills, track trainee submissions, and verify post-intervention score recovery.
4. **Inconsistent Multi-Role Visibility:** Administrative overviews, trainer cohort consoles, and trainee dossiers can drift unless backed by shared formulas and strict role-scoped access control.

The **Training Analytics Portal** solves these gaps through a centralized three-service web platform featuring standardized SQL score normalization, cohort-scoped RBAC, closed-loop assessment allocations and remediations, live WebSocket synchronization, an authenticated DevOps learning player, an evidence-backed Trainer Copilot, and a two-tier advisory ML early-warning service.

---

## 2. System Architecture & Technology Stack

```mermaid
flowchart LR
    UI["Frontend SPA (Port 3000)\nReact 18 · Vite 5 · Tailwind CSS · Recharts"]
    API["Core Backend API (Port 8000)\nFastAPI · SQLAlchemy 2.0 · Alembic · SlowAPI"]
    DB[("Relational DB\nSQLite (Dev) / PostgreSQL (Prod)\n21 Core Tables + FTS5 Index")]
    ML["ML Risk Microservice (Port 8001)\nFastAPI · Scikit-Learn Random Forest"]

    UI <-->|"REST JSON + JWT Bearer"| API
    UI <-->|"WebSocket /ws (15s Polling Fallback)"| API
    API <-->|"ORM + Parameterized SQL"| DB
    API -->|"POST /predict (2.0s timeout)"| ML
    ML -.->|"Unavailable or < 5 Sessions -> 60% Rule Fallback"| API
```

| Layer | Technologies | Key Responsibilities |
|---|---|---|
| **Presentation (`frontend/`)** | React 18, React Router v6, Vite 5, Tailwind CSS 3, Recharts, Lucide | Axtroid Warm Sand (`#FDF8F2`) & Obsidian (`#1C1B17`) UI with Warm Amber (`#F09A3E`) accents; role-gated Admin, Trainer, and Trainee dashboards; shared `LoadingState`, `EmptyState`, and `ErrorState` components. |
| **Application API (`backend/app/`)** | Python 3.11+, FastAPI `0.110`, Pydantic v2, SQLAlchemy `2.0`, SlowAPI | `13` modular routers (`auth`, `batches`, `trainees`, `modules`, `sessions`, `analytics`, `allocations`, `remediations`, `messages`, `help`, `learning`, `realtime`, `admin`). |
| **ML Microservice (`backend/ml_service/`)** | FastAPI, Scikit-Learn, Joblib, NumPy | Standalone prediction service loading `app/ml/risk_model.joblib` via `/health`, `/model-info`, and `/predict`. |
| **Database & Migrations** | SQLite (local dev), PostgreSQL (required in prod/staging), Alembic | `10` sequential migrations (`001_initial_schema` through `010_allocation_quiz_questions`) plus idempotent `scripts/upgrade_existing_db.py`. |

---

## 3. Relational Database Schema (Alembic Head: `010_allocation_quiz_questions`)

The schema comprises **21 relational tables** managed via SQLAlchemy 2.0 ORM (`backend/app/models/`) plus the SQLite `help_chunks_fts` virtual table family for full-text retrieval:

### 3.1 Identity, Cohorts & Security
- **`users`**: `id` (PK), `email` (Unique), `password_hash` (bcrypt), `role` (`admin` | `trainer` | `trainee`), `is_active`, `trainee_id` (FK $\rightarrow$ `trainees.id`).
- **`batches`**: `id` (PK), `name` (Unique), `start_date`, `end_date`.
- **`batch_trainers`**: `id` (PK), `batch_id` (FK $\rightarrow$ `batches.id`), `trainer_id` (FK $\rightarrow$ `users.id`), `assigned_at` — enforces multi-tenant trainer cohort scoping.
- **`trainees`**: `id` (PK), `name`, `email` (Unique), `batch_id` (FK $\rightarrow$ `batches.id`), `phone`, `bio`, `specialization`, `avatar_url`, `github_url`.
- **`revoked_tokens`**: `id` (PK), `jti`, `user_id` (FK $\rightarrow$ `users.id`), `revoked_at`, `expires_at`, `reason` — backs explicit JWT logout and admin password/role/deactivation revocation.
- **`audit_logs`**: `id` (PK), `actor_id`, `user_id`, `action`, `entity_type`, `entity_id`, `timestamp`, `created_at`, `before` (JSON), `after` (JSON), `details`.

### 3.2 Curriculum, Assessments & Interventions
- **`modules`**: `id` (PK), `name` (Unique), `max_score`.
- **`sessions`**: `id` (PK), `trainee_id` (FK), `module_id` (FK), `score`, `errors`, `time_seconds`, `created_at`, `created_by` (FK $\rightarrow$ `users.id`), `is_practice` (Boolean — isolates self-practice drills from official analytics and ML inference).
- **`session_notes`**: `id` (PK), `session_id` (FK), `author_id` (FK), `text`, `created_at`.
- **`assessment_allocations`**: `id` (PK), `batch_id` (FK), `trainee_id` (FK), `module_id` (FK), `title`, `instructions`, `due_date`, `questions` (JSON — 5 MCQs with `prompt`, `options`, `correct_index`), `allocated_by`, `allocated_at`, `status` (`Assigned` | `Submitted` | `Evaluated`), `submitted_at`, `submission_note`, `submission_answers` (JSON), `quiz_correct_count`, `quiz_total_questions`, `session_id` (FK $\rightarrow$ `sessions.id`), `evaluated_score`, `evaluated_at`, `evaluated_by`.
- **`remediations`**: `id` (PK), `trainee_id` (FK), `module_id` (FK), `assigned_by`, `assigned_at`, `note`, `status` (`Pending` | `In Progress` | `Completed` | `Resolved`), `completed_at`, `completion_notes`, `reassessment_score`, `resolved_at`, `resolved_by`.
- **`trainee_goals`**: `id` (PK), `trainee_id` (FK), `module_id` (FK), `target_score`, `created_at`, `updated_at`.

### 3.3 Messaging, Learning Path & Documentation Search
- **`messages`**: `id` (PK), `channel` (`private` | `batch`), `sender_id` (FK), `recipient_id` (FK, nullable), `batch_id` (FK, nullable), `body`, `created_at`, `read_at` (with DB check constraints preventing self-messaging and invalid channel targets).
- **`message_attachments`**: `id` (PK), `message_id` (FK), `original_filename`, `stored_path`, `mime_type`, `size_bytes`, `uploaded_by`, `created_at`.
- **`learning_subjects`**: `id` (PK), `title`, `slug` (Unique), `description`, `icon`, `is_active`, `created_at`.
- **`learning_modules`**: `id` (PK), `subject_id` (FK), `title`, `slug`, `order_index`, `description`, `is_required`.
- **`learning_lessons`**: `id` (PK), `module_id` (FK), `title`, `description`, `video_relative_path`, `subtitle_relative_path`, `duration_seconds`, `order_index`, `companion_files` (JSON), `requires_practice`.
- **`learning_progress`**: `id` (PK), `trainee_id` (FK), `lesson_id` (FK), `watched_seconds`, `is_completed`, `last_watched_at`, `completed_at`.
- **`learning_assignments`**: `id` (PK), `module_id` (FK), `title`, `instructions`, `starter_files_url`, `max_score`, `passing_score`, `is_required`.
- **`learning_submissions`**: `id` (PK), `assignment_id` (FK), `trainee_id` (FK), `status`, `commands_used`, `explanation`, `file_attachments`, `score`, `trainer_feedback`, `reviewer_id`, `submitted_at`, `reviewed_at`.
- **`help_chunks`** (+ `help_chunks_fts`): `id` (PK), `source_path`, `heading`, `role`, `text`, `created_at`.

---

## 4. Core SQL Analytics Queries

All cohort and trainee performance analytics are computed in `AnalyticsRepository` (`backend/app/repositories/analytics_repository.py`) over normalized percentage scores `(score * 100.0 / module.max_score)` with `is_practice` records excluded from official grades:

### 4.1 Cohort Aggregate KPI and Period Trend Query
```sql
WITH cohort_trainees AS (
    SELECT id FROM trainees WHERE batch_id = :batch_id
),
session_metrics AS (
    SELECT 
        s.id,
        (CAST(s.score AS FLOAT) * 100.0 / CAST(m.max_score AS FLOAT)) AS score_pct,
        s.created_at
    FROM sessions s
    JOIN modules m ON m.id = s.module_id
    WHERE s.trainee_id IN (SELECT id FROM cohort_trainees)
      AND (s.is_practice = false OR s.is_practice IS NULL)
),
period_comparisons AS (
    SELECT
        AVG(CASE WHEN created_at >= :recent_cutoff THEN score_pct END) AS recent_avg,
        AVG(CASE WHEN created_at >= :prior_cutoff AND created_at < :recent_cutoff THEN score_pct END) AS prior_avg
    FROM session_metrics
)
SELECT 
    (SELECT COUNT(*) FROM cohort_trainees) AS trainee_count,
    COUNT(sm.id) AS session_count,
    ROUND(AVG(sm.score_pct), 1) AS avg_score_pct,
    ROUND(
        (COUNT(CASE WHEN sm.score_pct >= :pass_threshold THEN 1 END) * 100.0) / 
        NULLIF(COUNT(sm.id), 0), 
        1
    ) AS pass_rate_pct,
    ROUND((pc.recent_avg - pc.prior_avg), 1) AS period_delta
FROM period_comparisons pc
LEFT JOIN session_metrics sm ON true
GROUP BY pc.recent_avg, pc.prior_avg;
```

### 4.2 Student $\times$ Module Performance Matrix (Heatmap)
```sql
SELECT 
    t.id AS trainee_id,
    t.name AS trainee_name,
    m.id AS module_id,
    m.name AS module_name,
    ROUND(AVG(CAST(s.score AS FLOAT) * 100.0 / CAST(m.max_score AS FLOAT)), 1) AS avg_score_pct,
    ROUND(AVG(s.errors), 1) AS avg_errors,
    COUNT(s.id) AS session_count
FROM trainees t
JOIN batches b ON b.id = t.batch_id
CROSS JOIN modules m
LEFT JOIN sessions s ON s.trainee_id = t.id AND s.module_id = m.id AND (s.is_practice = false OR s.is_practice IS NULL)
WHERE t.batch_id = :batch_id
GROUP BY t.id, t.name, m.id, m.name
ORDER BY t.name ASC, m.id ASC;
```

### 4.3 Trainee At-Risk Heuristic & Module Hotspots
Identifies enrolled trainees with historical mean percentage $< 60.0\%$ (`PASS_THRESHOLD`) and ranks modules by failure share (`score_pct < 60.0%`) to populate interactive queue filters on the Trainer Console.

---

## 5. Implemented Features & Design Decisions

### 5.1 Centralized Grading & Threshold Governance
- `ASSESSMENT_PASS_THRESHOLD = 60.0%` and `EXCELLENT_THRESHOLD = 75.0%` govern module pass/fail, leaderboards, hotspots, and ML ground-truth labels (`app/core/constants.py`, `frontend/src/constants/thresholds.js`).
- `REMEDIATION_RESOLVE_THRESHOLD = 70.0%` governs remediation intervention closure: reassessments in `60.0%–69.9%` remain `In Progress`, while $\ge 70.0\%$ marks the remediation `Resolved`.

### 5.2 Trainer Assessment Allocation Workflow (`allocations.py`)
- **Trainer Console (`AssessmentAllocationPanel.jsx`):** Trainers and Admins can allocate a curriculum module assessment to an entire assigned batch (`batch_id`) or multi-selected trainees (`trainee_ids`) with custom title, rubric instructions, due date, and a **5-question MCQ quiz builder** (`Q1`–`Q5` tabs with `4` options each, correct-answer selector, and `Quick-Fill 5 Questions` presets from module practice banks via `POST /allocations`).
- **Trainee Portal (`TraineeAllocationsCard.jsx`) & Anti-Cheat Key Masking:** Trainees view assigned assessments, answer the interactive 5-question quiz, and submit (`POST /allocations/{id}/submit`). Answer keys (`correct_index`) remain masked (`null`) to trainee viewers until `status == "Evaluated"`.
- **Auto-Grading, Manual Review & Ledger Sync:** Quiz submissions are automatically scored (`quiz_correct_count` / `quiz_total_questions`), converted to the module's scale, logged immediately as an official `AssessmentSession` (`is_practice=False`), unlocked for answer-key review, and broadcast over WebSockets; note-only submissions can also be manually graded (`POST /allocations/{id}/evaluate`).

### 5.3 Closed-Loop Remediations & Practice Isolation
- Flagged trainees can be assigned targeted remediation drills (`POST /remediations`), complete them (`POST /remediations/{id}/complete`), and receive verified re-assessments (`POST /remediations/{id}/resolve`) comparing 3 prior vs. 3 subsequent sessions.
- Interactive trainee self-practice drills (`POST /sessions/practice`) and practice history logs are isolated via `is_practice=True` so self-study does not alter official grades or ML predictions.

### 5.4 Atomic Two-Phase CSV Import
`POST /sessions/import` (and `/sessions/bulk`) executes row-by-row dry-run validation (trainee lookup, module ceiling bounds, ISO date validation, duplicate detection) before allowing commit, preventing partial database writes.

### 5.5 DevOps Learning Path & Authenticated Media Streaming (`learning.py`)
- Multi-module curriculum roadmap (`DevOpsLearningPath.jsx`) tracking watched seconds (`POST /lessons/{id}/progress`), companion PDF/CLI resource downloads, and capstone assignment submissions (`POST /assignments/{id}/submit`) graded by staff (`POST /learning/trainer/submissions/{id}/review`).
- Video playback (`GET /learning/lessons/{id}/stream`) supports HTTP `206 Partial Content` byte-range streaming and `.srt`-to-WebVTT subtitle conversion, protected by canonical `os.path.commonpath` traversal checks.

### 5.6 Real-Time WebSockets, Messaging & Auditability
- **WebSocket Hub (`realtime.py`):** Cohort-scoped `ConnectionManager` enforces max 5 sockets per user, 30s heartbeats, instant eviction upon token revocation/deactivation (`code=4401`), and event privacy filtering (`session_created`, `sessions_bulk_created`, `session_deleted`, `assessment_allocated`, `assessment_submitted`, `assessment_evaluated`). Frontend automatically falls back to 15-second polling when offline.
- **Messaging (`messages.py`):** Private threads and batch channels with validated attachments (`.pdf`, `.png`, `.jpg`, `.docx`, `.txt`, `.md`, max 5 MB) and read receipts.
- **Production Security Guards (`config.py`):** Blocks startup in `production` or `staging` if `SECRET_KEY` is weak/default, SQLite is configured, or wildcard `*` CORS is active.

---

## 6. Two-Tier Early Risk Detection & ML Governance

The risk endpoint (`GET /analytics/trainees/{id}/risk`) implements graceful two-tier degradation (`app/services/ml_client.py`):
- **Cold-Start / Service Unavailable Rule Tier (`method: "rule"`):** Triggered when a trainee has `< 5` graded sessions (`cold_start`) or when the port `8001` ML microservice times out (`2.0s` deadline) or fails (`unavailable`). Evaluates against `PASS_THRESHOLD` (`60.0%`) with `probability: null` and tracks fallback counters for `/admin/health`.
- **ML Inference Tier (`method: "ml"`):** When $\ge 5$ graded sessions exist and port `8001` responds, returns predicted risk probability from the advisory ML classifier microservice (decision cutoff `0.67`) alongside global feature importances and `is_advisory: true`.

### 6.1 Evaluation Protocol & Test Benchmark ([MODEL_CARD.md](backend/app/ml/MODEL_CARD.md))
- **Dataset (`backend/app/ml/dataset.csv`):** `677` decision-point rows from `39` synthetic trainees with $\ge 7$ sessions (`216` positive cases, `31.9%`), using `8` historical features (`last_1_score`, `last_3_mean_score`, `overall_mean_score`, `slope_last_5`, `error_rate`, `mean_time`, `session_count`, `score_std`).
- **Target:** `1` if the mean score of sessions $k+1$ and $k+2$ is strictly below `60.0%`, else `0`.
- **Grouped Split (`GroupShuffleSplit`, `test_size=0.20`, `random_state=42`):** `31` training trainees (`522` rows) and `8` held-out test trainees (`155` rows, `32` positive cases). Decision thresholds were selected via 5-fold `GroupKFold` CV (`recall >= 0.80`).

| Model | Test Rows | Test Trainees | Cutoff | Precision | Recall | F1 Score | ROC-AUC | PR-AUC | Confusion Matrix (TN, FP, FN, TP) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Majority Baseline | 155 | 8 | - | 0.0000 | 0.0000 | 0.0000 | 0.5000 | 0.2065 | `[[123, 0], [32, 0]]` |
| Rule Baseline | 155 | 8 | 60.0% | 0.8649 | 1.0000 | 0.9275 | 0.9797 | 0.8649 | `[[118, 5], [0, 32]]` |
| Logistic Regression | 155 | 8 | 0.53 | 0.9412 | 1.0000 | 0.9697 | 0.9995 | 0.9982 | `[[121, 2], [0, 32]]` |
| **Random Forest** | **155** | **8** | **0.67** | **0.9412** | **1.0000** | **0.9697** | **1.0000** | **1.0000** | **`[[121, 2], [0, 32]]`** |

- **Critical Governance Note:** The `3`-row difference between the Rule Baseline (`5` FP) and Random Forest (`2` FP) on `8` synthetic test trainees lies within statistical noise. Predictive "What-If" simulators, behavioral video turbulence telemetry, and autonomous grading/remediation remain strictly frozen (`is_advisory: true` mandatory).

---

## 7. Evidence-Backed Trainer Copilot & Help Search

- **Architecture:** `TrainerCopilotService` (`POST /help/trainer-copilot`) routes batch inquiries across deterministic SQL telemetry (misconception themes, module strugglers, pending interventions) and SQLite FTS5/BM25 rubric search (`GET /help/search` over `84` indexed `help_chunks`). It separates recorded facts from suggestions, returns citations, and refuses out-of-scope topics (`sufficient_evidence: false`).
- **Nature:** Strictly deterministic SQL + lexical retrieval—not a generative LLM—so it cannot hallucinate scores or invent unstated policies.
- **Fresh Unseen Evaluation Set Benchmark:**
  - **Hit@1:** `3/5` (`60.0%`) | **Hit@3:** `4/5` (`80.0%`)
  - **Role Violations:** `0/5` (`0.0%`) | **Adversarial Refusal:** `5/5` (`100.0%`)

---

## 8. Verification & Test Coverage

All automated suites passed after the latest implementation (`010_allocation_quiz_questions`):

| Suite | Scope | Verified Result |
|---|---|---|
| **Backend Pytest** (`backend/tests/`) | `31` test files covering auth, RBAC, token revocation, cohort isolation, CRUD, CSV import, SQL analytics, 5-question quiz allocations, remediations, messaging, FTS5 help search, learning security, ML governance, and Alembic upgrade/downgrade + PostgreSQL DDL generation. | **225 passed** |
| **Frontend Vitest** (`frontend/src/test/`) | `4` suites (`mlGovernance`, `devopsLearningPath`, `clientAndSessionLifecycle`, `authAndOperationalFallbacks`). | **26 passed** |
| **Production Bundle** (`npm --prefix frontend run build`) | Full Vite bundle compilation (`2,386` modules transformed). | **Passed (`0` errors)** |

---

## 9. Known Limitations & Engineering Backlog

1. **Synthetic ML Training Data & Small Test Cohort:** Risk model metrics reflect synthetic trajectories (`8` test trainees) and require retraining and recalibration on authentic learner cohorts before operational reliance.
2. **Dual ML Inference Call Paths:** `GET /analytics/trainees/{id}/risk` invokes the standalone port `8001` microservice via `ml_client`, whereas `/ml-attention`, `/ml-prediction`, and export helpers still invoke `app.ml.predictor` in-process. Also, `FlaggedTraineeRiskCard` triggers per-card `/risk` HTTP calls rather than a batched endpoint.
3. **WebSocket Ticket Adoption & Single-Worker Memory:** Although `POST /auth/ws-ticket` is implemented on the backend to avoid JWTs in URLs, `useLiveUpdates.js` still connects via `?token=...`, and `ConnectionManager`/`WebSocketTicketManager` store state in process memory (limiting horizontal scaling to single-worker Uvicorn without Redis Pub/Sub).
4. **Frontend Bundle Size & Remaining Minor UI Polish:** Eager route imports in `App.jsx` produce a single `~1.24 MB` minified JS bundle (`React.lazy` recommended); the navbar notification bell in `Layout.jsx` renders static items rather than live `LiveContext` events; and `Dashboard.jsx` retains a `"70.1"` display fallback on the Current Week summary pill when weekly scores are absent.
5. **Application-Layer Audit Immutability & CSV Formula Escaping:** `audit_logs` immutability is enforced at the repository/service layer rather than DB triggers, and `export_batch_at_risk_csv` does not yet neutralize leading `=`, `+`, `-`, `@` spreadsheet characters.
