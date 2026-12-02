// src/components/AssessmentAllocationPanel.jsx
// Trainer cohort assessment allocation manager with a 5-question quiz builder,
// batch or trainee targeting, submission tracking, grading, and cancellation.

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { apiClient } from "../api/client.js";
import { useLiveEvent } from "../context/LiveContext.jsx";
import { LoadingState, EmptyState, ErrorState } from "./states/index.js";
import { PRACTICE_QUESTIONS } from "../constants/practiceQuestions.js";
import {
  ClipboardCheck,
  Plus,
  Users,
  User,
  Calendar,
  CheckCircle2,
  Trash2,
  X,
  Award,
  Send,
  Sparkles,
  HelpCircle,
} from "lucide-react";

const QUIZ_QUESTION_COUNT = 5;

function createEmptyQuiz() {
  return Array.from({ length: QUIZ_QUESTION_COUNT }, (_, idx) => ({
    id: `q${idx + 1}`,
    prompt: "",
    options: ["", "", "", ""],
    correct_index: 0,
  }));
}

function getStarterQuestionsForModule(moduleName = "") {
  const lower = (moduleName || "").toLowerCase();
  const entries = Object.entries(PRACTICE_QUESTIONS);
  const matched =
    entries.find(([key]) =>
      key
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.length > 3 && lower.includes(word))
    ) || entries[0];

  const source = (matched?.[1] || []).slice(0, QUIZ_QUESTION_COUNT);
  if (source.length === QUIZ_QUESTION_COUNT) {
    return source.map((q, idx) => ({
      id: `q${idx + 1}`,
      prompt: q.question,
      options: [...q.options.slice(0, 4)],
      correct_index: q.correctIndex ?? 0,
    }));
  }
  return createEmptyQuiz();
}

export function AssessmentAllocationPanel({
  batchId,
  batchName,
  availableModules = [],
  onAllocationChanged,
  openModalSignal = 0,
}) {
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");

  // Allocate modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [targetMode, setTargetMode] = useState("batch"); // "batch" | "trainees"
  const [batchTrainees, setBatchTrainees] = useState([]);
  const [loadingTrainees, setLoadingTrainees] = useState(false);
  const [selectedTraineeIds, setSelectedTraineeIds] = useState([]);
  const [moduleId, setModuleId] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [instructions, setInstructions] = useState("");
  const [questions, setQuestions] = useState(() => createEmptyQuiz());
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Manual Evaluate modal state (for non-quiz allocations)
  const [evalTarget, setEvalTarget] = useState(null);
  const [evalScore, setEvalScore] = useState("");
  const [evalErrors, setEvalErrors] = useState("0");
  const [evalMinutes, setEvalMinutes] = useState("15");
  const [evalSubmitting, setEvalSubmitting] = useState(false);
  const [evalError, setEvalError] = useState("");

  const fetchAllocations = useCallback(async () => {
    if (!batchId) {
      setAllocations([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/batches/${batchId}/allocations`);
      setAllocations(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load allocated assessments");
      setAllocations([]);
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    fetchAllocations();
  }, [fetchAllocations]);

  useLiveEvent(
    useCallback(
      (ev) => {
        if (
          ev?.type === "assessment_allocated" ||
          ev?.type === "assessment_submitted" ||
          ev?.type === "assessment_evaluated"
        ) {
          fetchAllocations();
        }
      },
      [fetchAllocations]
    )
  );

  useEffect(() => {
    if (!modalOpen || !batchId) return;
    let active = true;
    setLoadingTrainees(true);
    apiClient
      .get(`/trainees?batch_id=${batchId}&page=1&page_size=100&sort=name`)
      .then((res) => {
        if (!active) return;
        const list = res.data?.items || res.data || [];
        setBatchTrainees(list);
      })
      .catch(() => {
        if (active) setBatchTrainees([]);
      })
      .finally(() => {
        if (active) setLoadingTrainees(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, batchId]);

  useEffect(() => {
    if (availableModules.length > 0 && !moduleId) {
      setModuleId(String(availableModules[0].id));
    }
  }, [availableModules, moduleId]);

  const handleOpenAllocateModal = useCallback(() => {
    setFormError("");
    setTargetMode("batch");
    setSelectedTraineeIds([]);
    setTitle("");
    setDueDate("");
    setInstructions("");
    setQuestions(createEmptyQuiz());
    setActiveQuestionIdx(0);
    if (availableModules.length > 0 && !moduleId) {
      setModuleId(String(availableModules[0].id));
    }
    setModalOpen(true);
  }, [availableModules, moduleId]);

  useEffect(() => {
    if (openModalSignal > 0 && batchId) {
      handleOpenAllocateModal();
    }
  }, [openModalSignal, batchId, handleOpenAllocateModal]);

  const toggleTraineeSelection = (tid) => {
    setSelectedTraineeIds((prev) =>
      prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]
    );
  };

  const selectedModuleObj = useMemo(
    () => availableModules.find((m) => String(m.id) === String(moduleId)) || null,
    [availableModules, moduleId]
  );

  const handleQuickFillQuestions = () => {
    const starter = getStarterQuestionsForModule(selectedModuleObj?.name || "");
    setQuestions(starter);
    setFormError("");
  };

  const updateQuestionField = (qIdx, field, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIdx ? { ...q, [field]: value } : q))
    );
  };

  const updateQuestionOption = (qIdx, optIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx) return q;
        const nextOpts = [...q.options];
        nextOpts[optIdx] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  const isQuestionComplete = (q) =>
    Boolean(q.prompt.trim()) && q.options.every((opt) => Boolean(opt.trim()));

  const completedQuestionsCount = useMemo(
    () => questions.filter(isQuestionComplete).length,
    [questions]
  );

  const handleCreateAllocation = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!moduleId) {
      setFormError("Select a curriculum module.");
      return;
    }
    if (targetMode === "trainees" && selectedTraineeIds.length === 0) {
      setFormError("Select at least one trainee.");
      return;
    }

    const incompleteIdx = questions.findIndex((q) => !isQuestionComplete(q));
    if (incompleteIdx !== -1) {
      setActiveQuestionIdx(incompleteIdx);
      setFormError(
        `Complete Question ${incompleteIdx + 1} (prompt and all 4 options) or use "Quick-Fill 5 Questions".`
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        module_id: Number(moduleId),
        title: title.trim() || null,
        instructions: instructions.trim() || null,
        due_date: dueDate || null,
        questions: questions.map((q) => ({
          prompt: q.prompt.trim(),
          options: q.options.map((o) => o.trim()),
          correct_index: q.correct_index,
        })),
      };
      if (targetMode === "batch") {
        payload.batch_id = Number(batchId);
      } else {
        payload.trainee_ids = selectedTraineeIds;
      }

      await apiClient.post("/allocations", payload);
      setModalOpen(false);
      await fetchAllocations();
      if (onAllocationChanged) onAllocationChanged();
    } catch (err) {
      setFormError(
        err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          err.message ||
          "Failed to allocate assessment"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleEvaluateSubmit = async (e) => {
    e.preventDefault();
    if (!evalTarget) return;
    setEvalError("");

    const scoreNum = parseFloat(evalScore);
    const maxScore = evalTarget.module_max_score || 100;
    if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > maxScore) {
      setEvalError(`Score must be between 0 and ${maxScore}.`);
      return;
    }

    setEvalSubmitting(true);
    try {
      await apiClient.post(`/allocations/${evalTarget.id}/evaluate`, {
        score: scoreNum,
        errors: Math.max(0, parseInt(evalErrors || "0", 10)),
        time_seconds: Math.max(60, Math.round((parseFloat(evalMinutes) || 15) * 60)),
        log_session: true,
      });
      setEvalTarget(null);
      await fetchAllocations();
      if (onAllocationChanged) onAllocationChanged();
    } catch (err) {
      setEvalError(
        err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          err.message ||
          "Failed to evaluate assessment"
      );
    } finally {
      setEvalSubmitting(false);
    }
  };

  const handleDeleteAllocation = async (allocationId) => {
    try {
      await apiClient.delete(`/allocations/${allocationId}`);
      await fetchAllocations();
      if (onAllocationChanged) onAllocationChanged();
    } catch {
      // Errors surfaced gracefully via refresh
    }
  };

  const filteredAllocations = useMemo(() => {
    if (statusFilter === "all") return allocations;
    return allocations.filter((a) => a.status === statusFilter);
  }, [allocations, statusFilter]);

  const statusCounts = useMemo(() => {
    return {
      all: allocations.length,
      Assigned: allocations.filter((a) => a.status === "Assigned").length,
      Submitted: allocations.filter((a) => a.status === "Submitted").length,
      Evaluated: allocations.filter((a) => a.status === "Evaluated").length,
    };
  }, [allocations]);

  const activeQ = questions[activeQuestionIdx] || questions[0];

  return (
    <section className="bg-white rounded-2xl border border-[#F0E3D5] p-5 sm:p-6 shadow-[0_2px_12px_rgba(28,27,23,0.03)] space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0E3D5] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#1C1B17] text-white flex items-center justify-center shadow-xs shrink-0">
            <ClipboardCheck className="w-4 h-4 text-[#F09A3E]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-black text-[#1C1B17] tracking-wider uppercase">
                Allocated Assessments
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF0E1] text-[#B45309] border border-[#FBD1A7]">
                {allocations.length} Active
              </span>
            </div>
            <p className="text-xs text-[#787063] font-medium mt-0.5">
              Assign 5-question module quizzes to an entire cohort or selected trainees with automatic grading into the ledger.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-[#FAF6F0] rounded-xl text-[11px] font-bold text-[#787063] border border-[#F0E3D5]">
            {[
              { id: "all", label: `All (${statusCounts.all})` },
              { id: "Assigned", label: `Assigned (${statusCounts.Assigned})` },
              { id: "Submitted", label: `Submitted (${statusCounts.Submitted})` },
              { id: "Evaluated", label: `Evaluated (${statusCounts.Evaluated})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-white text-[#1C1B17] shadow-2xs font-extrabold"
                    : "text-[#787063] hover:text-[#1C1B17]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!batchId}
            onClick={handleOpenAllocateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F09A3E] hover:bg-[#D97718] text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Allocate Assessment</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <LoadingState compact message="Loading allocated assessments..." className="py-8" />
      ) : error ? (
        <ErrorState
          compact
          title="Unable to load allocations"
          message={error}
          onRetry={fetchAllocations}
          className="py-6"
        />
      ) : filteredAllocations.length === 0 ? (
        <EmptyState
          compact
          title={
            allocations.length === 0
              ? "No assessments allocated for this cohort yet."
              : `No ${statusFilter.toLowerCase()} assessments in this cohort.`
          }
          description="Click 'Allocate Assessment' to assign a 5-question quiz to the cohort or specific trainees."
          className="py-8"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAllocations.map((item) => {
            const isEvaluated = item.status === "Evaluated";
            const isSubmitted = item.status === "Submitted";
            const qCount = item.quiz_total_questions || item.questions?.length || 0;

            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl border border-[#F0E3D5] bg-[#FAF8F5] flex flex-col justify-between gap-3 hover:border-[#F09A3E]/50 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] truncate">
                          {item.module_name || `Module #${item.module_id}`}
                        </span>
                        {qCount > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FEF4E8] text-[#B45309] border border-[#FBD1A7]">
                            {qCount}-Q Quiz
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-black text-[#1C1B17] truncate mt-0.5">
                        {item.title}
                      </h3>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                        isEvaluated
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : isSubmitted
                          ? "bg-[#1C1B17] text-[#F09A3E] border-[#272520]"
                          : "bg-[#FEF0E1] text-[#B45309] border-[#FBD1A7]"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] bg-white rounded-xl border border-[#F0E3D5] px-3 py-2">
                    <span className="font-bold text-[#1C1B17] truncate">
                      {item.trainee_name || `Trainee #${item.trainee_id}`}
                    </span>
                    {item.due_date ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#787063] shrink-0">
                        <Calendar className="w-3 h-3 text-[#B45309]" />
                        Due {new Date(item.due_date).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#A2998A]">No deadline</span>
                    )}
                  </div>

                  {item.instructions && (
                    <p className="text-[11px] text-[#4A453E] bg-white rounded-xl p-2.5 border border-[#F0E3D5] leading-relaxed">
                      {item.instructions}
                    </p>
                  )}

                  {item.submission_note && (
                    <div className="text-[11px] bg-[#FEF4E8] rounded-xl p-2.5 border border-[#FBD1A7] text-[#1C1B17] leading-relaxed">
                      <strong className="block text-[10px] uppercase font-bold text-[#B45309]">
                        Trainee Note:
                      </strong>
                      "{item.submission_note}"
                    </div>
                  )}

                  {isEvaluated && item.evaluated_score != null && (
                    <div className="bg-emerald-50/80 rounded-xl px-3 py-2 border border-emerald-200 flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-800">
                        {item.quiz_correct_count != null && qCount > 0
                          ? `Quiz Result (${item.quiz_correct_count}/${qCount}):`
                          : "Graded Score:"}
                      </span>
                      <span className="font-black text-emerald-900 tabular-nums">
                        {Number(item.evaluated_score).toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[#F0E3D5] flex items-center justify-between gap-2 text-[10px] text-[#787063]">
                  <span>Allocated {new Date(item.allocated_at).toLocaleDateString()}</span>
                  <div className="flex items-center gap-1.5">
                    {!isEvaluated && (
                      <>
                        {qCount === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEvalTarget(item);
                              setEvalScore("");
                              setEvalErrors("0");
                              setEvalMinutes("15");
                              setEvalError("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1C1B17] hover:bg-[#272520] text-[#F09A3E] font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            <Award className="w-3 h-3" />
                            <span>Grade</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAllocation(item.id)}
                          title="Cancel assessment allocation"
                          className="p-1 rounded-lg text-[#A2998A] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {isEvaluated && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        Logged
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Allocate Assessment + 5-Question Quiz Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1B17]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-[#F0E3D5] text-xs space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E3D5]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#1C1B17] text-white flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4 text-[#F09A3E]" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#1C1B17]">
                    Allocate Cohort Assessment (5-Question Quiz)
                  </h3>
                  <p className="text-[11px] text-[#787063] mt-0.5">
                    Configure target scope in {batchName || "this batch"} and add 5 quiz questions for trainees to submit.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#A2998A] hover:text-[#1C1B17] p-1.5 rounded-lg hover:bg-[#FAF6F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAllocation} className="space-y-4">
              {/* Target Mode & Module */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1.5 uppercase text-[10px] tracking-wider">
                    Allocation Scope
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetMode("batch")}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold cursor-pointer transition-all ${
                        targetMode === "batch"
                          ? "bg-[#FEF4E8] border-[#F09A3E] text-[#1C1B17]"
                          : "bg-white border-[#F0E3D5] text-[#787063] hover:bg-[#FAF6F0]"
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 text-[#B45309]" />
                      <span>Entire Batch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetMode("trainees")}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border font-bold cursor-pointer transition-all ${
                        targetMode === "trainees"
                          ? "bg-[#FEF4E8] border-[#F09A3E] text-[#1C1B17]"
                          : "bg-white border-[#F0E3D5] text-[#787063] hover:bg-[#FAF6F0]"
                      }`}
                    >
                      <User className="w-3.5 h-3.5 text-[#B45309]" />
                      <span>Pick Trainees</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1.5 uppercase text-[10px] tracking-wider">
                    Curriculum Module *
                  </label>
                  <select
                    value={moduleId}
                    onChange={(e) => setModuleId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl text-[#1C1B17] font-semibold focus:outline-none focus:border-[#F09A3E]"
                  >
                    {availableModules.map((mod) => (
                      <option key={mod.id} value={mod.id}>
                        {mod.name} (Max: {mod.max_score} pts)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Trainee Picker (when targetMode === "trainees") */}
              {targetMode === "trainees" && (
                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1.5 uppercase text-[10px] tracking-wider">
                    Select Trainees ({selectedTraineeIds.length} chosen)
                  </label>
                  <div className="max-h-32 overflow-y-auto rounded-xl border border-[#F0E3D5] bg-[#FAF6F0] p-2 space-y-1">
                    {loadingTrainees ? (
                      <div className="text-[11px] text-[#787063] p-2">Loading batch roster...</div>
                    ) : batchTrainees.length === 0 ? (
                      <div className="text-[11px] text-[#787063] p-2">No trainees enrolled in this batch.</div>
                    ) : (
                      batchTrainees.map((t) => {
                        const checked = selectedTraineeIds.includes(t.id);
                        return (
                          <label
                            key={t.id}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                              checked ? "bg-white border border-[#F09A3E]" : "hover:bg-white/70"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleTraineeSelection(t.id)}
                                className="accent-[#F09A3E]"
                              />
                              <span className="font-semibold text-[#1C1B17]">{t.name}</span>
                            </div>
                            <span className="text-[10px] text-[#787063]">{t.email}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Title & Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1 uppercase text-[10px] tracking-wider">
                    Assessment Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Module Checkpoint Quiz"
                    className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl text-[#1C1B17] focus:outline-none focus:border-[#F09A3E]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1 uppercase text-[10px] tracking-wider">
                    Due Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl text-[#1C1B17] focus:outline-none focus:border-[#F09A3E]"
                  />
                </div>
              </div>

              {/* Instructions */}
              <div>
                <label className="font-bold text-[#1C1B17] block mb-1 uppercase text-[10px] tracking-wider">
                  Instructions (Optional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Answer all 5 questions carefully before submitting."
                  className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl text-[#1C1B17] focus:outline-none focus:border-[#F09A3E]"
                />
              </div>

              {/* 5-Question Quiz Builder */}
              <div className="rounded-2xl border border-[#F0E3D5] bg-[#FAF6F0] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[#B45309]" />
                    <span className="font-extrabold text-[#1C1B17] uppercase text-[11px] tracking-wider">
                      5-Question Quiz Builder ({completedQuestionsCount}/{QUIZ_QUESTION_COUNT} Ready)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleQuickFillQuestions}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FEF4E8] border border-[#FBD1A7] text-[#B45309] font-bold text-[11px] shadow-2xs transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#F09A3E]" />
                    <span>Quick-Fill 5 Questions</span>
                  </button>
                </div>

                {/* Question Tabs Q1 - Q5 */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {questions.map((q, idx) => {
                    const ready = isQuestionComplete(q);
                    const isActive = idx === activeQuestionIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveQuestionIdx(idx)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-[11px] border transition-all cursor-pointer ${
                          isActive
                            ? "bg-[#1C1B17] text-white border-[#1C1B17] shadow-xs"
                            : ready
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                            : "bg-white text-[#787063] border-[#F0E3D5] hover:bg-[#FEF4E8]"
                        }`}
                      >
                        <span>Q{idx + 1}</span>
                        {ready && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                      </button>
                    );
                  })}
                </div>

                {/* Active Question Editor */}
                <div className="bg-white rounded-xl border border-[#F0E3D5] p-3.5 space-y-3">
                  <div>
                    <label className="font-bold text-[#1C1B17] block mb-1 text-[11px]">
                      Question {activeQuestionIdx + 1} Prompt *
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={activeQ.prompt}
                      onChange={(e) => updateQuestionField(activeQuestionIdx, "prompt", e.target.value)}
                      placeholder={`Enter question ${activeQuestionIdx + 1}...`}
                      className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#F0E3D5] rounded-xl text-[#1C1B17] font-semibold focus:outline-none focus:border-[#F09A3E] focus:bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#787063]">
                      <span>Answer Options (select correct radio)</span>
                      <span className="text-[#B45309]">
                        Correct: Option {String.fromCharCode(65 + activeQ.correct_index)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeQ.options.map((opt, optIdx) => {
                        const isCorrect = activeQ.correct_index === optIdx;
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                              isCorrect
                                ? "bg-emerald-50/70 border-emerald-300"
                                : "bg-[#FAF8F5] border-[#F0E3D5]"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`correct_q_${activeQuestionIdx}`}
                              checked={isCorrect}
                              onChange={() => updateQuestionField(activeQuestionIdx, "correct_index", optIdx)}
                              title="Mark as correct answer"
                              className="accent-emerald-600 cursor-pointer shrink-0"
                            />
                            <span className="font-mono font-bold text-[10px] text-[#787063]">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <input
                              type="text"
                              maxLength={200}
                              value={opt}
                              onChange={(e) => updateQuestionOption(activeQuestionIdx, optIdx, e.target.value)}
                              placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                              className="w-full bg-transparent text-xs text-[#1C1B17] focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0E3D5]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-[#787063] hover:bg-[#FAF6F0] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F09A3E] hover:bg-[#D97718] text-white font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "Allocating..." : "Allocate 5-Question Quiz"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Evaluate Modal (for non-quiz legacy allocations) */}
      {evalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1B17]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#F0E3D5] text-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E3D5]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#1C1B17]">
                    Grade Allocated Assessment
                  </h3>
                  <p className="text-[11px] text-[#787063]">
                    {evalTarget.trainee_name} · {evalTarget.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEvalTarget(null)}
                className="text-[#A2998A] hover:text-[#1C1B17] p-1.5 rounded-lg hover:bg-[#FAF6F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {evalTarget.submission_note && (
              <div className="p-3 rounded-xl bg-[#FEF4E8] border border-[#FBD1A7] text-[#1C1B17]">
                <strong className="block text-[10px] uppercase font-bold text-[#B45309] mb-0.5">
                  Trainee Submission Note:
                </strong>
                "{evalTarget.submission_note}"
              </div>
            )}

            <form onSubmit={handleEvaluateSubmit} className="space-y-3">
              <div>
                <label className="font-bold text-[#1C1B17] block mb-1">
                  Raw Score (Max: {evalTarget.module_max_score || 100} pts) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max={evalTarget.module_max_score || 100}
                  required
                  value={evalScore}
                  onChange={(e) => setEvalScore(e.target.value)}
                  placeholder={`0 - ${evalTarget.module_max_score || 100}`}
                  className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl font-bold focus:outline-none focus:border-[#F09A3E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1">Errors</label>
                  <input
                    type="number"
                    min="0"
                    value={evalErrors}
                    onChange={(e) => setEvalErrors(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl focus:outline-none focus:border-[#F09A3E]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1C1B17] block mb-1">Duration (mins)</label>
                  <input
                    type="number"
                    min="1"
                    value={evalMinutes}
                    onChange={(e) => setEvalMinutes(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#F0E3D5] rounded-xl focus:outline-none focus:border-[#F09A3E]"
                  />
                </div>
              </div>

              {evalError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  {evalError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0E3D5]">
                <button
                  type="button"
                  onClick={() => setEvalTarget(null)}
                  className="px-3.5 py-2 rounded-xl text-[#787063] hover:bg-[#FAF6F0] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={evalSubmitting || evalScore === ""}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{evalSubmitting ? "Saving..." : "Save & Log Score"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
