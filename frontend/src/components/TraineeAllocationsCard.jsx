// src/components/TraineeAllocationsCard.jsx
// Displays trainer-allocated module assessments & 5-question quizzes on the Trainee Dashboard.
// Supports interactive quiz taking, auto-graded score display, and post-submission answer review.

import React, { useState, useEffect, useCallback } from "react";
import { apiClient } from "../api/client.js";
import { useLiveEvent } from "../context/LiveContext.jsx";
import { Spinner } from "./Spinner.jsx";
import {
  ClipboardCheck,
  Calendar,
  CheckCircle2,
  Send,
  X,
  Clock,
  HelpCircle,
  Eye,
  XCircle,
} from "lucide-react";

export function TraineeAllocationsCard({ traineeId, showToast, isStaff = false }) {
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(false);

  // Active modal state: taking quiz, submitting note, or reviewing graded quiz
  const [activeTarget, setActiveTarget] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState([]);
  const [submissionNote, setSubmissionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [gradedResult, setGradedResult] = useState(null);

  const fetchAllocations = useCallback(async () => {
    if (!traineeId) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/trainees/${traineeId}/allocations`);
      setAllocations(Array.isArray(res.data) ? res.data : []);
    } catch {
      setAllocations([]);
    } finally {
      setLoading(false);
    }
  }, [traineeId]);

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

  const openTakeModal = (item) => {
    setActiveTarget(item);
    setSubmitError("");
    setSubmissionNote(item.submission_note || "");
    const qLen = item.questions?.length || 0;
    if (item.status === "Evaluated" && qLen > 0) {
      setGradedResult(item);
      setSelectedAnswers(item.submission_answers || new Array(qLen).fill(null));
    } else {
      setGradedResult(null);
      setSelectedAnswers(new Array(qLen).fill(null));
    }
  };

  const handleSelectOption = (qIdx, optIdx) => {
    setSelectedAnswers((prev) => {
      const next = [...prev];
      next[qIdx] = optIdx;
      return next;
    });
  };

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    if (!activeTarget) return;
    setSubmitError("");

    const questions = activeTarget.questions || [];
    const hasQuiz = questions.length > 0;
    if (hasQuiz && selectedAnswers.some((a) => a === null || a === undefined)) {
      setSubmitError(`Please answer all ${questions.length} questions before submitting.`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = hasQuiz
        ? {
            answers: selectedAnswers,
            submission_note: submissionNote.trim() || null,
          }
        : {
            submission_note: submissionNote.trim(),
          };

      const res = await apiClient.post(`/allocations/${activeTarget.id}/submit`, payload);
      const updated = res.data;

      if (hasQuiz) {
        setGradedResult(updated);
        if (showToast) {
          showToast(
            `Quiz graded: ${updated.quiz_correct_count}/${updated.quiz_total_questions} (${Number(updated.evaluated_score).toFixed(1)}%)`
          );
        }
      } else {
        setActiveTarget(null);
        setSubmissionNote("");
        if (showToast) {
          showToast("Assessment submitted! Your trainer has been notified for grading.");
        }
      }
      fetchAllocations();
    } catch (err) {
      setSubmitError(
        err.response?.data?.error?.message ||
          err.response?.data?.detail ||
          err.message ||
          "Failed to submit assessment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const modalQuestions = gradedResult?.questions || activeTarget?.questions || [];
  const isQuizModal = modalQuestions.length > 0;
  const answeredCount = selectedAnswers.filter((a) => a !== null && a !== undefined).length;

  return (
    <>
      <section className="card p-5 sm:p-6 mb-6 rounded-2xl border border-[#F0E3D5] bg-white shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0E3D5]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#1C1B17] text-white flex items-center justify-center shadow-xs shrink-0">
              <ClipboardCheck className="w-4 h-4 text-[#F09A3E]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#1C1B17] tracking-tight">
                  Allocated Assessments
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF0E1] text-[#B45309] border border-[#FBD1A7]">
                  {allocations.length} Assigned
                </span>
              </div>
              <p className="text-xs text-[#787063] mt-0.5">
                Trainer-assigned module quizzes and evaluations. Complete all questions to record your score.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="py-8 text-center text-xs text-[#787063]">
              <Spinner size={16} className="mx-auto mb-2 text-[#B45309]" />
              Loading allocated assessments...
            </div>
          ) : allocations.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#787063] bg-[#FDF8F2] rounded-xl border border-[#F0E3D5]">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto mb-2 opacity-70" />
              <p className="font-bold text-[#1C1B17]">No Pending Allocated Assessments</p>
              <p className="mt-0.5 text-[#787063]">
                New quizzes and assessments allocated by your trainer will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allocations.map((item) => {
                const isEvaluated = item.status === "Evaluated";
                const isSubmitted = item.status === "Submitted";
                const qCount = item.quiz_total_questions || item.questions?.length || 0;

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-[#F0E3D5] bg-[#FAF8F5] flex flex-col justify-between gap-3 hover:border-[#D97718]/40 transition-colors shadow-2xs"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309]">
                              {item.module_name || `Module #${item.module_id}`}
                            </span>
                            {qCount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FEF4E8] text-[#B45309] border border-[#FBD1A7]">
                                {qCount}-Question Quiz
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-black text-[#1C1B17] mt-0.5">
                            {item.title}
                          </h3>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                            isEvaluated
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : isSubmitted
                              ? "bg-[#1C1B17] text-[#F09A3E] border-[#272520]"
                              : "bg-[#FEF0E1] text-[#B45309] border-[#FBD1A7]"
                          }`}
                        >
                          {isEvaluated
                            ? "Evaluated"
                            : isSubmitted
                            ? "Submitted · Awaiting Grade"
                            : "Assigned · Quiz Ready"}
                        </span>
                      </div>

                      {item.due_date && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#787063]">
                          <Calendar className="w-3.5 h-3.5 text-[#B45309]" />
                          <span>Due by {new Date(item.due_date).toLocaleDateString()}</span>
                        </div>
                      )}

                      {item.instructions && (
                        <div className="bg-white rounded-xl p-2.5 border border-[#F0E3D5] text-xs text-[#4A453E] leading-relaxed">
                          <strong className="text-[#1C1B17] block font-bold text-[11px] mb-0.5">
                            Trainer Instructions:
                          </strong>
                          "{item.instructions}"
                        </div>
                      )}

                      {item.submission_note && (
                        <div className="bg-[#FEF4E8] rounded-xl p-2.5 border border-[#FBD1A7] text-xs text-[#1C1B17] leading-relaxed">
                          <strong className="block font-bold text-[11px] text-[#B45309] mb-0.5">
                            Your Notes:
                          </strong>
                          "{item.submission_note}"
                        </div>
                      )}

                      {isEvaluated && item.evaluated_score != null && (
                        <div className="bg-emerald-50/80 rounded-xl p-2.5 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
                          <span className="font-bold">
                            {item.quiz_correct_count != null && qCount > 0
                              ? `Quiz Score (${item.quiz_correct_count}/${qCount} Correct):`
                              : "Official Graded Score:"}
                          </span>
                          <span className="font-black text-sm tabular-nums">
                            {Number(item.evaluated_score).toFixed(1)}%
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#F0E3D5] flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#787063]">
                        Allocated by {item.allocated_by_name || "Trainer"} ·{" "}
                        {new Date(item.allocated_at).toLocaleDateString()}
                      </span>

                      {!isEvaluated && !isStaff && (
                        <button
                          type="button"
                          onClick={() => openTakeModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F09A3E] hover:bg-[#D97718] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
                        >
                          {qCount > 0 ? <HelpCircle className="w-3.5 h-3.5" /> : <Send className="w-3 h-3" />}
                          <span>
                            {qCount > 0
                              ? `Take ${qCount}-Question Quiz`
                              : isSubmitted
                              ? "Update Submission"
                              : "Submit Work"}
                          </span>
                        </button>
                      )}

                      {isEvaluated && qCount > 0 && (
                        <button
                          type="button"
                          onClick={() => openTakeModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[#F0E3D5] bg-white hover:bg-[#FEF4E8] text-[#1C1B17] text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-[#B45309]" />
                          <span>Review Quiz</span>
                        </button>
                      )}

                      {isSubmitted && isStaff && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B45309]">
                          <Clock className="w-3 h-3" />
                          Pending Grade
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Trainee Quiz / Submission / Review Modal */}
      {activeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C1B17]/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#F0E3D5] max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F0E3D5] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FEF0E1] text-[#B45309] flex items-center justify-center">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1C1B17]">
                    {gradedResult
                      ? "Quiz Results & Answer Review"
                      : isQuizModal
                      ? `${modalQuestions.length}-Question Assessment Quiz`
                      : "Submit Allocated Assessment"}
                  </h3>
                  <p className="text-[11px] text-[#787063]">
                    {activeTarget.module_name || `Module #${activeTarget.module_id}`} · {activeTarget.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTarget(null);
                  setGradedResult(null);
                }}
                className="text-[#787063] hover:text-[#1C1B17] p-1 rounded-lg hover:bg-[#FAF8F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {gradedResult && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                    Evaluated & Logged to Session Ledger
                  </span>
                  <span className="text-sm font-black text-emerald-950">
                    {gradedResult.quiz_correct_count} of {gradedResult.quiz_total_questions} Questions Correct
                  </span>
                </div>
                <span className="text-2xl font-black text-emerald-700 tabular-nums">
                  {Number(gradedResult.evaluated_score).toFixed(1)}%
                </span>
              </div>
            )}

            <form onSubmit={handleSubmitWork} className="space-y-4">
              {isQuizModal && (
                <div className="space-y-3">
                  {!gradedResult && (
                    <div className="flex items-center justify-between text-xs font-bold text-[#787063] bg-[#FAF6F0] px-3 py-2 rounded-xl border border-[#F0E3D5]">
                      <span>Select one answer per question</span>
                      <span className="text-[#B45309] font-mono">
                        {answeredCount} / {modalQuestions.length} Answered
                      </span>
                    </div>
                  )}

                  {modalQuestions.map((q, qIdx) => {
                    const picked = gradedResult
                      ? gradedResult.submission_answers?.[qIdx]
                      : selectedAnswers[qIdx];

                    return (
                      <div
                        key={q.id || qIdx}
                        className="p-4 rounded-xl border border-[#F0E3D5] bg-[#FAF8F5] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#1C1B17] leading-snug">
                            <span className="text-[#B45309] font-mono mr-1.5">Q{qIdx + 1}.</span>
                            {q.prompt}
                          </p>
                          {gradedResult && (
                            picked === q.correct_index ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            )
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(q.options || []).map((opt, optIdx) => {
                            const isPicked = picked === optIdx;
                            const isCorrectOpt = gradedResult && q.correct_index === optIdx;
                            const isWrongPick = gradedResult && isPicked && q.correct_index !== optIdx;

                            let cardClass =
                              "bg-white border-[#F0E3D5] text-[#1C1B17] hover:border-[#F09A3E]";
                            if (gradedResult) {
                              if (isCorrectOpt) {
                                cardClass = "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold";
                              } else if (isWrongPick) {
                                cardClass = "bg-rose-50 border-rose-400 text-rose-900 font-bold";
                              } else {
                                cardClass = "bg-white border-[#F0E3D5] text-[#787063] opacity-75";
                              }
                            } else if (isPicked) {
                              cardClass = "bg-[#FEF4E8] border-[#F09A3E] text-[#1C1B17] font-bold ring-1 ring-[#F09A3E]";
                            }

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={Boolean(gradedResult)}
                                onClick={() => handleSelectOption(qIdx, optIdx)}
                                className={`text-left px-3 py-2 rounded-xl border text-xs flex items-center gap-2 transition-all ${
                                  gradedResult ? "cursor-default" : "cursor-pointer"
                                } ${cardClass}`}
                              >
                                <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-[#FAF6F0] border border-[#F0E3D5] text-[#787063] shrink-0">
                                  {String.fromCharCode(65 + optIdx)}
                                </span>
                                <span className="leading-snug">{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!gradedResult && (
                <div>
                  <label className="text-xs font-bold text-[#1C1B17] block mb-1">
                    {isQuizModal
                      ? "Reflection / Notes (Optional)"
                      : "Submission Summary or Repository / Deliverable Link *"}
                  </label>
                  <textarea
                    required={!isQuizModal}
                    rows={isQuizModal ? 2 : 3}
                    maxLength={500}
                    value={submissionNote}
                    onChange={(e) => setSubmissionNote(e.target.value)}
                    placeholder={
                      isQuizModal
                        ? "Optional notes for your trainer..."
                        : "Paste GitHub PR/repo link, notes, or verification summary..."
                    }
                    className="w-full text-xs p-3 rounded-xl border border-[#F0E3D5] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 bg-white"
                  />
                </div>
              )}

              {submitError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs">
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F0E3D5]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTarget(null);
                    setGradedResult(null);
                  }}
                  className="px-3.5 py-1.5 rounded-xl border border-[#F0E3D5] text-xs font-bold text-[#787063] hover:bg-[#FAF8F5] cursor-pointer"
                >
                  {gradedResult ? "Close" : "Cancel"}
                </button>
                {!gradedResult && (
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      (isQuizModal
                        ? answeredCount < modalQuestions.length
                        : !submissionNote.trim())
                    }
                    className="px-4 py-1.5 rounded-xl bg-[#F09A3E] hover:bg-[#D97718] text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    {submitting
                      ? "Submitting..."
                      : isQuizModal
                      ? `Submit Quiz (${answeredCount}/${modalQuestions.length})`
                      : "Submit Assessment"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
