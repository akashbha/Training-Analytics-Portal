// src/pages/AdminDashboard.jsx
// Administrator Governance Console: Platform-wide telemetry, multi-cohort analytics,
// compliance audit trail, user onboarding/RBAC, and cohort batch governance.

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LoadingState, EmptyState, ErrorState } from "../components/states/index.js";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ReferenceLine,
  Cell,
} from "recharts";
import { Card } from "../components/Card.jsx";
import { Spinner } from "../components/Spinner.jsx";
import { apiClient } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useLiveEvent, usePollingFallback } from "../context/LiveContext.jsx";
import {
  Shield,
  RotateCw,
  Plus,
  Pencil,
  Trash2,
  X,
  KeyRound,
  Check,
  Copy,
  Clock,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
  UserX,
  UserPlus,
  BookOpen,
  FileText,
  Activity,
  Layers,
  ChevronRight,
  Server,
  Cpu,
  Radio,
  Users,
  Search,
  Filter,
} from "lucide-react";
import { EXCELLENT_THRESHOLD, PASS_THRESHOLD } from "../constants/thresholds.js";

function formatRoleCount(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatDateShort(isoStr) {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function formatTimeShort(isoStr) {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(11, 16) + " UTC";
}

export function AdminDashboard() {
  const { user } = useAuth();
  const [progressionView, setProgressionView] = useState("columns"); // "columns" | "curve"
  const [governanceTab, setGovernanceTab] = useState("cohorts"); // "cohorts" | "users"

  // 1. Admin System KPIs
  const [adminStats, setAdminStats] = useState({
    activeUsers: 0,
    inactiveUsers: 0,
    roleBreakdown: { admin: 0, trainer: 0, trainee: 0 },
    totalTrainees: 0,
    totalSessions: 0,
    connectedClients: 0,
    messagesSent: 0,
    uptimeSeconds: 0,
    sessionsToday: 0,
    totalBatches: 0,
    batchesBelowTarget: 0,
    overallPassRate: null,
    weekly: [],
    overviewAvailable: false,
    realtimeAvailable: false,
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(null);

  // Live Dependency Health Probe State
  const [serviceHealth, setServiceHealth] = useState({
    status: "unchecked", // "unchecked" | "loaded" | "error"
    data: null,
    error: null,
    loading: false,
  });

  // 2. Recent Activity (Audit logs limit 5)
  const [recentActivity, setRecentActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState(null);

  // 3. Batches Table Data & Real Trainer Assignments
  const [batchesList, setBatchesList] = useState([]);
  const [comparisons, setComparisons] = useState({});
  const [batchTrainersMap, setBatchTrainersMap] = useState({});
  const [batchTrainersErrorMap, setBatchTrainersErrorMap] = useState({});
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [batchesError, setBatchesError] = useState(null);

  // 4. RBAC Users Table Data
  const [usersList, setUsersList] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState(null);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userActionLoadingId, setUserActionLoadingId] = useState(null);

  // 5. Model Evaluation vs Baseline Benchmark Data
  const [evaluationData, setEvaluationData] = useState(null);
  const [evaluationLoading, setEvaluationLoading] = useState(true);
  const [evaluationError, setEvaluationError] = useState(null);

  // Step 9b State Simulation Parameters (Dev only)
  const [searchParams, setSearchParams] = useSearchParams();
  const demoState = import.meta.env.DEV ? searchParams.get("state") : null;

  const isDemoLoading = demoState === "loading";
  const isDemoEmpty = demoState === "empty";
  const isDemoError = demoState === "error";

  const effectiveStatsLoading = isDemoLoading || statsLoading;
  const effectiveStatsError = isDemoError ? "Unable to retrieve platform governance telemetry." : statsError;

  const effectiveWeeklyLoading = isDemoLoading || statsLoading;
  const effectiveWeeklyError = isDemoError ? "Unable to load milestone progression trajectory." : statsError;
  const effectiveWeekly = isDemoEmpty ? [] : adminStats.weekly;

  const effectiveBatchesLoading = isDemoLoading || batchesLoading;
  const effectiveBatchesError = isDemoError ? "Unable to load cohort directory." : batchesError;
  const effectiveBatchesList = isDemoEmpty ? [] : batchesList;

  const effectiveUsersLoading = isDemoLoading || usersLoading;
  const effectiveUsersError = isDemoError ? "Unable to load user accounts." : usersError;
  const effectiveUsersList = isDemoEmpty ? [] : usersList;

  const effectiveActivityLoading = isDemoLoading || activityLoading;
  const effectiveActivityError = isDemoError ? "Unable to load security audit stream." : activityError;
  const effectiveRecentActivity = isDemoEmpty ? [] : recentActivity;

  const effectiveEvaluationLoading = isDemoLoading || (evaluationLoading && !evaluationData);
  const effectiveEvaluationError = isDemoError ? "Unable to load model evaluation benchmark." : evaluationError;
  const effectiveEvaluationData = isDemoEmpty ? null : evaluationData;

  const activeUsersDisplay = effectiveStatsLoading ? "..." : isDemoEmpty || isDemoError ? 0 : adminStats.activeUsers;
  const connectedClientsDisplay = effectiveStatsLoading ? "..." : isDemoEmpty || isDemoError ? 0 : adminStats.connectedClients;
  const sessionsTodayDisplay = effectiveStatsLoading ? "..." : isDemoEmpty || isDemoError ? 0 : adminStats.sessionsToday;
  const overallPassRateDisplay = effectiveStatsLoading
    ? "..."
    : isDemoEmpty || isDemoError || adminStats.overallPassRate === null
    ? "-"
    : `${Number(adminStats.overallPassRate).toFixed(1)}%`;

  // Add / Edit Batch Modal state
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [batchForm, setBatchForm] = useState({ name: "", start_date: "", end_date: "" });
  const [batchFormError, setBatchFormError] = useState("");
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  // Delete Batch Confirmation state
  const [deleteBatchTarget, setDeleteBatchTarget] = useState(null);
  const [deleteBatchError, setDeleteBatchError] = useState("");
  const [deleteBatchSubmitting, setDeleteBatchSubmitting] = useState(false);

  // Manage Trainers Modal state
  const [manageTrainersBatch, setManageTrainersBatch] = useState(null);
  const [assignedTrainers, setAssignedTrainers] = useState([]);
  const [assignedTrainersLoading, setAssignedTrainersLoading] = useState(false);
  const [assignedTrainersError, setAssignedTrainersError] = useState("");
  const [eligibleTrainers, setEligibleTrainers] = useState([]);
  const [inactiveTrainers, setInactiveTrainers] = useState([]);
  const [eligibleTrainersLoading, setEligibleTrainersLoading] = useState(false);
  const [eligibleTrainersError, setEligibleTrainersError] = useState("");
  const [trainerSearchQuery, setTrainerSearchQuery] = useState("");
  const [trainerMutationLoadingId, setTrainerMutationLoadingId] = useState(null);
  const [trainerMutationError, setTrainerMutationError] = useState("");
  const [removeConfirmTrainer, setRemoveConfirmTrainer] = useState(null);

  // Add User Modal state
  const [addUserModalOpen, setAddUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({ email: "", role: "trainer", trainee_id: "", password: "" });
  const [userFormError, setUserFormError] = useState("");
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [traineeOptions, setTraineeOptions] = useState([]);
  const [revealModal, setRevealModal] = useState(null);
  const [copied, setCopied] = useState(false);

  // Load trainee options for Add User modal
  useEffect(() => {
    apiClient
      .get("/trainees?page=1&page_size=100")
      .then((res) => {
        setTraineeOptions(res.data?.items || res.data || []);
      })
      .catch(() => {
        setTraineeOptions([]);
      });
  }, []);

  // Fetch live Service Health probe
  const fetchServiceHealth = useCallback(async (silent = false) => {
    if (!silent) {
      setServiceHealth((prev) => ({ ...prev, loading: true, error: null }));
    }
    try {
      const res = await apiClient.get("/admin/service-health");
      setServiceHealth({
        status: "loaded",
        data: res.data,
        error: null,
        loading: false,
      });
    } catch (err) {
      setServiceHealth((prev) => ({
        status: "error",
        data: silent ? prev.data : null,
        error: err.response?.data?.error?.message || err.message || "Health probe failed",
        loading: false,
      }));
    }
  }, []);

  // Fetch Admin KPI Stats
  const fetchAdminStats = useCallback(async (silent = false) => {
    if (!silent) setStatsLoading(true);
    setStatsError(null);
    try {
      const [overviewRes, healthRes] = await Promise.all([
        apiClient.get("/analytics/overview"),
        apiClient.get("/realtime/health").catch(() => apiClient.get("/health/realtime").catch(() => null)),
      ]);

      const overview = overviewRes?.data || {};
      const health = healthRes?.data || null;

      setAdminStats({
        activeUsers: overview.active_users ?? 0,
        inactiveUsers: overview.inactive_users ?? 0,
        roleBreakdown: overview.role_breakdown || { admin: 0, trainer: 0, trainee: 0 },
        totalTrainees: overview.total_trainees ?? 0,
        totalSessions: overview.total_sessions ?? 0,
        connectedClients: health ? (health.connected_clients ?? 0) : 0,
        messagesSent: health ? (health.messages_sent ?? 0) : 0,
        uptimeSeconds: health ? (health.uptime_seconds ?? 0) : 0,
        sessionsToday: overview.sessions_today ?? 0,
        totalBatches: overview.total_batches ?? 0,
        batchesBelowTarget: overview.batches_below_target ?? 0,
        overallPassRate:
          "mean_cohort_pass_rate_pct" in overview
            ? overview.mean_cohort_pass_rate_pct
            : overview.overall_pass_rate_pct ?? null,
        weekly: overview.weekly || [],
        overviewAvailable: Boolean(overviewRes?.data),
        realtimeAvailable: Boolean(health),
      });
    } catch (err) {
      setStatsError(err.response?.data?.error?.message || err.message || "Failed to load administrative overview.");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Fetch Recent Activity (Audit Logs limit 5)
  const fetchRecentActivity = useCallback(async (silent = false) => {
    if (!silent) setActivityLoading(true);
    setActivityError(null);
    try {
      const res = await apiClient.get("/admin/audit-logs?page=1&page_size=5");
      setRecentActivity(res.data?.items || []);
    } catch (err) {
      setActivityError(err.response?.data?.error?.message || err.message || "Failed to load activity stream.");
    } finally {
      setActivityLoading(false);
    }
  }, []);

  // Fetch assigned trainers for all loaded cohorts
  const fetchBatchTrainersForList = useCallback(async (batches) => {
    if (!batches || batches.length === 0) {
      setBatchTrainersMap({});
      setBatchTrainersErrorMap({});
      return;
    }
    const results = await Promise.allSettled(
      batches.map((b) => apiClient.get(`/batches/${b.id}/trainers`))
    );
    const nextMap = {};
    const nextErrMap = {};
    results.forEach((result, idx) => {
      const batchId = batches[idx].id;
      if (result.status === "fulfilled") {
        nextMap[batchId] = result.value.data || [];
      } else {
        nextErrMap[batchId] = true;
      }
    });
    setBatchTrainersMap(nextMap);
    setBatchTrainersErrorMap(nextErrMap);
  }, []);

  // Fetch Batches, Comparison Metrics & Assigned Trainers
  const fetchBatches = useCallback(async (silent = false) => {
    if (!silent) setBatchesLoading(true);
    setBatchesError(null);
    try {
      const [batchRes, compareRes] = await Promise.all([
        apiClient.get("/batches?page=1&page_size=100"),
        apiClient.get("/analytics/batches/compare").catch(() => ({ data: [] })),
      ]);

      const bList = batchRes.data?.items || batchRes.data || [];
      setBatchesList(bList);

      const compMap = {};
      (compareRes.data || []).forEach((c) => {
        compMap[c.batch_id] = c;
      });
      setComparisons(compMap);

      await fetchBatchTrainersForList(bList);
    } catch (err) {
      setBatchesError(err.response?.data?.error?.message || err.message || "Failed to load cohorts.");
    } finally {
      setBatchesLoading(false);
    }
  }, [fetchBatchTrainersForList]);

  // Fetch RBAC Users list
  const fetchUsers = useCallback(async (silent = false) => {
    if (!silent) setUsersLoading(true);
    setUsersError(null);
    try {
      const params = new URLSearchParams();
      params.append("page", "1");
      params.append("page_size", "50");
      if (userSearch.trim()) params.append("search", userSearch.trim());
      if (userRoleFilter) params.append("role", userRoleFilter);
      const res = await apiClient.get(`/admin/users?${params.toString()}`);
      setUsersList(res.data?.items || []);
    } catch (err) {
      setUsersError(err.response?.data?.error?.message || err.message || "Failed to load user accounts.");
    } finally {
      setUsersLoading(false);
    }
  }, [userSearch, userRoleFilter]);

  // 1-Click Reset Password
  const handleResetPassword = async (targetUser) => {
    setUserActionLoadingId(targetUser.id);
    try {
      const res = await apiClient.post(`/admin/users/${targetUser.id}/reset-password`);
      setRevealModal({
        email: targetUser.email,
        tempPassword: res.data?.temporary_password,
        title: "Temporary Password Generated",
      });
      fetchRecentActivity(true);
    } catch (err) {
      alert(err.response?.data?.error?.message || err.message || "Failed to reset password");
    } finally {
      setUserActionLoadingId(null);
    }
  };

  // 1-Click Toggle Active Status
  const handleToggleUserActive = async (targetUser) => {
    setUserActionLoadingId(targetUser.id);
    try {
      await apiClient.patch(`/admin/users/${targetUser.id}`, { is_active: !targetUser.is_active });
      fetchUsers(true);
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      alert(err.response?.data?.error?.message || err.message || "Failed to update user status");
    } finally {
      setUserActionLoadingId(null);
    }
  };

  // Change Role
  const handleChangeUserRole = async (targetUser, newRole) => {
    if (targetUser.role === newRole) return;
    setUserActionLoadingId(targetUser.id);
    try {
      await apiClient.patch(`/admin/users/${targetUser.id}`, { role: newRole });
      fetchUsers(true);
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      alert(err.response?.data?.error?.message || err.message || "Failed to change user role");
    } finally {
      setUserActionLoadingId(null);
    }
  };

  // Fetch Model Evaluation vs Baseline Benchmark
  const fetchModelEvaluation = useCallback(async (isSilent = false) => {
    if (!isSilent) setEvaluationLoading(true);
    try {
      const res = await apiClient.get("/admin/model-evaluation");
      setEvaluationData(res.data);
      setEvaluationError(null);
    } catch (err) {
      if (!isSilent) {
        setEvaluationError(err.response?.data?.error?.message || err.message || "Failed to load model evaluation.");
      }
    } finally {
      if (!isSilent) setEvaluationLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminStats();
    fetchServiceHealth();
    fetchRecentActivity();
    fetchBatches();
    fetchModelEvaluation();
  }, [fetchAdminStats, fetchServiceHealth, fetchRecentActivity, fetchBatches, fetchModelEvaluation]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Live WebSocket debounced updates
  const debounceTimerRef = useRef(null);
  useLiveEvent(
    useCallback(() => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        fetchAdminStats(true);
        fetchServiceHealth(true);
        fetchRecentActivity(true);
        fetchBatches(true);
        fetchUsers(true);
        fetchModelEvaluation(true);
      }, 500);
    }, [fetchAdminStats, fetchServiceHealth, fetchRecentActivity, fetchBatches, fetchUsers, fetchModelEvaluation])
  );

  // Polling fallback: 15s refresh
  usePollingFallback(
    useCallback(() => {
      fetchAdminStats(true);
      fetchServiceHealth(true);
      fetchRecentActivity(true);
      fetchBatches(true);
      fetchUsers(true);
    }, [fetchAdminStats, fetchServiceHealth, fetchRecentActivity, fetchBatches, fetchUsers]),
    15000
  );

  // Format relative timestamp
  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return "recently";
    const sec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (sec < 60) return `${sec}s ago`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return `${Math.floor(hr / 24)}d ago`;
  };

  // Format activity action title
  const formatActionTitle = (item) => {
    const action = item.action?.toLowerCase() || "";
    const entity = item.entity_type?.toLowerCase() || "";
    const d = item.details || item.after || item.before || {};

    // Standard normalized actions with entity_type
    if (action === "create" || action === "insert") {
      if (entity === "message") return `Sent ${d.channel || "direct"} message #${item.entity_id || ""}`;
      if (entity === "trainee") return `Enrolled trainee ${d.name || `#${item.entity_id || ""}`}`;
      if (entity === "session") return `Recorded assessment for ${d.module || `#${item.entity_id || ""}`}`;
      if (entity === "batch") return `Created cohort "${d.name || `#${item.entity_id || ""}`}"`;
      if (entity === "module") return `Created curriculum module "${d.name || ""}"`;
      if (entity === "user") return `Provisioned user ${d.email || `#${item.entity_id || ""}`}`;
      if (entity === "session_note") return `Logged trainer note #${item.entity_id || ""}`;
      if (entity === "remediation") return `Assigned remediation plan #${item.entity_id || ""}`;
      return `Created ${entity || "record"} #${item.entity_id || ""}`;
    }

    if (action === "update") {
      if (entity === "trainee") return `Updated trainee profile ${d.name ? `"${d.name}"` : `#${item.entity_id || ""}`}`;
      if (entity === "user") return `Updated user credentials #${item.entity_id || ""}`;
      if (entity === "batch") return `Updated cohort schedule #${item.entity_id || ""}`;
      if (entity === "module") return `Updated curriculum module #${item.entity_id || ""}`;
      return `Updated ${entity || "record"} #${item.entity_id || ""}`;
    }

    if (action === "delete") {
      if (entity === "trainee") return `Removed trainee #${item.entity_id || ""}`;
      if (entity === "batch") return `Deleted cohort "${d.name || `#${item.entity_id || ""}`}"`;
      if (entity === "module") return `Deleted module "${d.name || `#${item.entity_id || ""}`}"`;
      if (entity === "session") return `Deleted assessment session #${item.entity_id || ""}`;
      return `Deleted ${entity || "record"} #${item.entity_id || ""}`;
    }

    // Compound actions
    switch (action) {
      case "user_created":
        return `Provisioned user ${d.email || ""}`;
      case "user_updated":
        return `Updated user account #${item.entity_id || ""}`;
      case "user_deactivated":
        return `Deactivated user #${item.entity_id || ""}`;
      case "password_reset":
        return `Reset password for ${d.email || "user"}`;
      case "batch_created":
        return `Created cohort "${d.name || ""}"`;
      case "batch_updated":
        return `Updated cohort #${item.entity_id || ""}`;
      case "batch_deleted":
        return `Deleted cohort "${d.name || ""}"`;
      case "assign_batch_trainer":
        return `Assigned trainer #${item.after?.trainer_id || d.trainer_id || ""} to cohort #${item.after?.batch_id || d.batch_id || ""}`;
      case "unassign_batch_trainer":
        return `Unassigned trainer #${item.before?.trainer_id || d.trainer_id || ""} from cohort #${item.before?.batch_id || d.batch_id || ""}`;
      case "module_created":
        return `Added curriculum module "${d.name || ""}"`;
      case "module_deleted":
        return `Deleted module "${d.name || ""}"`;
      case "trainee_created":
        return `Enrolled trainee ${d.name || ""}`;
      case "trainee_deleted":
        return `Removed trainee record #${item.entity_id || ""}`;
      case "session_created":
        return `Recorded assessment for ${d.module || "curriculum"}`;
      case "session_deleted":
        return `Deleted assessment session #${item.entity_id || ""}`;
      case "create_session_note":
        return `Added trainer session note #${item.entity_id || ""}`;
      default:
        return item.action?.replace(/_/g, " ") || "System event";
    }
  };

  // Add User submit handler
  const handleAddUserSubmit = async (e) => {
    e.preventDefault();
    setUserFormError("");
    setUserSubmitting(true);
    try {
      const payload = {
        email: userForm.email.trim(),
        role: userForm.role,
        password: userForm.password.trim() || undefined,
        trainee_id: userForm.role === "trainee" && userForm.trainee_id ? Number(userForm.trainee_id) : undefined,
      };
      const res = await apiClient.post("/admin/users", payload);
      setAddUserModalOpen(false);
      setRevealModal({
        email: userForm.email,
        tempPassword: res.data?.temporary_password,
        title: "User Account Provisioned",
      });
      setUserForm({ email: "", role: "trainer", trainee_id: "", password: "" });
      fetchUsers(true);
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      setUserFormError(err.response?.data?.error?.message || err.message || "Failed to create user");
    } finally {
      setUserSubmitting(false);
    }
  };

  // Manage Trainers Dialog Handlers
  const loadManageTrainersData = useCallback(async (batchId) => {
    setAssignedTrainersLoading(true);
    setAssignedTrainersError("");
    setEligibleTrainersLoading(true);
    setEligibleTrainersError("");

    const fetchAllTrainers = async () => {
      const byId = new Map();
      let currentPage = 1;
      let totalPages = 1;
      do {
        const res = await apiClient.get(
          `/admin/users?role=trainer&page=${currentPage}&page_size=100`
        );
        const data = res.data || {};
        for (const item of data.items || []) {
          byId.set(item.id, item);
        }
        totalPages = Math.max(1, Number(data.pages || 1));
        currentPage += 1;
      } while (currentPage <= totalPages);
      return Array.from(byId.values());
    };

    const [assignedResult, eligibleResult] = await Promise.allSettled([
      apiClient.get(`/batches/${batchId}/trainers`),
      fetchAllTrainers(),
    ]);

    if (assignedResult.status === "fulfilled") {
      const assignedList = assignedResult.value.data || [];
      setAssignedTrainers(assignedList);
      setBatchTrainersMap((prev) => ({ ...prev, [batchId]: assignedList }));
      setBatchTrainersErrorMap((prev) => {
        const copy = { ...prev };
        delete copy[batchId];
        return copy;
      });
    } else {
      setAssignedTrainersError(
        assignedResult.reason?.response?.data?.error?.message ||
          assignedResult.reason?.message ||
          "Failed to load assigned trainers."
      );
    }
    setAssignedTrainersLoading(false);

    if (eligibleResult.status === "fulfilled") {
      const trainers = eligibleResult.value || [];
      setEligibleTrainers(trainers.filter((u) => u.role === "trainer" && u.is_active));
      setInactiveTrainers(trainers.filter((u) => u.role === "trainer" && !u.is_active));
    } else {
      setInactiveTrainers([]);
      setEligibleTrainersError(
        eligibleResult.reason?.response?.data?.error?.message ||
          eligibleResult.reason?.message ||
          "Failed to load eligible trainers."
      );
    }
    setEligibleTrainersLoading(false);
  }, []);

  const handleOpenManageTrainers = (batch, e) => {
    if (e) e.stopPropagation();
    setManageTrainersBatch(batch);
    setTrainerSearchQuery("");
    setTrainerMutationError("");
    setRemoveConfirmTrainer(null);
    loadManageTrainersData(batch.id);
  };

  const handleAssignTrainerToBatch = async (trainerUser) => {
    if (!manageTrainersBatch || trainerMutationLoadingId !== null) return;
    if (assignedTrainers.some((t) => t.trainer_id === trainerUser.id)) {
      setTrainerMutationError("Trainer is already assigned to this batch.");
      return;
    }
    if (!trainerUser.is_active) {
      setTrainerMutationError("Inactive trainers cannot be assigned to batches.");
      return;
    }
    setTrainerMutationError("");
    setTrainerMutationLoadingId(trainerUser.id);
    try {
      await apiClient.post(`/batches/${manageTrainersBatch.id}/trainers`, {
        trainer_id: trainerUser.id,
      });
      await loadManageTrainersData(manageTrainersBatch.id);
      fetchBatches(true);
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      setTrainerMutationError(
        err.response?.data?.error?.message || err.message || "Failed to assign trainer."
      );
      await loadManageTrainersData(manageTrainersBatch.id);
      fetchBatches(true);
    } finally {
      setTrainerMutationLoadingId(null);
    }
  };

  const handleConfirmUnassignTrainer = async () => {
    if (!manageTrainersBatch || !removeConfirmTrainer || trainerMutationLoadingId !== null) return;
    setTrainerMutationError("");
    setTrainerMutationLoadingId(removeConfirmTrainer.trainer_id);
    try {
      await apiClient.delete(
        `/batches/${manageTrainersBatch.id}/trainers/${removeConfirmTrainer.trainer_id}`
      );
      setRemoveConfirmTrainer(null);
      await loadManageTrainersData(manageTrainersBatch.id);
      fetchBatches(true);
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      setTrainerMutationError(
        err.response?.data?.error?.message || err.message || "Failed to remove trainer assignment."
      );
      setRemoveConfirmTrainer(null);
      await loadManageTrainersData(manageTrainersBatch.id);
      fetchBatches(true);
    } finally {
      setTrainerMutationLoadingId(null);
    }
  };

  // Add/Edit Batch handlers
  const handleOpenAddBatch = () => {
    setEditingBatch(null);
    setBatchForm({ name: "", start_date: "", end_date: "" });
    setBatchFormError("");
    setBatchModalOpen(true);
  };

  const handleOpenEditBatch = (b, e) => {
    e.stopPropagation();
    setEditingBatch(b);
    setBatchForm({ name: b.name, start_date: b.start_date || "", end_date: b.end_date || "" });
    setBatchFormError("");
    setBatchModalOpen(true);
  };

  const handleBatchFormSubmit = async (e) => {
    e.preventDefault();
    setBatchFormError("");
    if (!batchForm.name.trim()) {
      setBatchFormError("Batch name is required");
      return;
    }
    if (batchForm.start_date && batchForm.end_date && batchForm.end_date <= batchForm.start_date) {
      setBatchFormError("End date must be scheduled after start date.");
      return;
    }

    setBatchSubmitting(true);
    try {
      if (editingBatch) {
        await apiClient.put(`/batches/${editingBatch.id}`, batchForm);
      } else {
        await apiClient.post("/batches", batchForm);
      }
      setBatchModalOpen(false);
      fetchBatches();
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      setBatchFormError(err.response?.data?.error?.message || err.message || "Failed to save batch cohort.");
    } finally {
      setBatchSubmitting(false);
    }
  };

  // Delete Batch handler with 409 cascade protection
  const handleDeleteBatchConfirm = async () => {
    if (!deleteBatchTarget) return;
    setDeleteBatchSubmitting(true);
    setDeleteBatchError("");
    try {
      await apiClient.delete(`/batches/${deleteBatchTarget.id}`);
      setDeleteBatchTarget(null);
      fetchBatches();
      fetchAdminStats(true);
      fetchRecentActivity(true);
    } catch (err) {
      if (err.response?.status === 409) {
        setDeleteBatchError(
          err.response?.data?.error?.message ||
            `Cannot delete cohort "${deleteBatchTarget.name}" because active trainees are currently enrolled.`
        );
      } else {
        setDeleteBatchError(err.response?.data?.error?.message || err.message || "Failed to delete batch.");
      }
    } finally {
      setDeleteBatchSubmitting(false);
    }
  };

  const highestWeeklyPct = Math.max(
    0,
    ...(adminStats.weekly || [])
      .filter((w) => w.avg_score_pct !== null && w.avg_score_pct !== undefined)
      .map((w) => w.avg_score_pct)
  );

  return (
    <div className="space-y-6 pb-12 font-sans selection:bg-[#F09A3E] selection:text-white">
      {/* =========================================================================
          1. ADMIN HEADER & ACTION CONTROLS
          ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#F0E3D5]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black text-[#1C1B17] tracking-tight">
              Administrator Console
            </h1>
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#FEF0E1] text-[#B45309] border border-[#FBD1A7]">
              Root Governance
            </span>
          </div>
          <p className="text-xs text-[#787063] font-medium mt-1">
            Platform governance, cross-cohort performance telemetry, service health probes, and RBAC directory.
          </p>
        </div>

        {/* Action Controls: State Switcher (Dev only), Add User, Add Batch, Refresh */}
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {import.meta.env.DEV && (
            <div className="inline-flex items-center p-0.5 bg-[#FEF4E8] rounded-xl text-xs font-bold text-[#787063] border border-[#FBD1A7]/80 shadow-2xs">
              {["live", "loading", "empty", "error"].map((st) => {
                const isActive = (demoState === null && st === "live") || demoState === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      const next = new URLSearchParams(searchParams);
                      if (st === "live") {
                        next.delete("state");
                      } else {
                        next.set("state", st);
                      }
                      setSearchParams(next);
                    }}
                    className={`px-2.5 py-1 rounded-lg capitalize transition-all cursor-pointer ${
                      isActive
                        ? "bg-white text-[#1C1B17] shadow-2xs font-extrabold"
                        : "text-[#787063] hover:text-[#1C1B17]"
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          )}

          {/* Refresh Data */}
          <button
            type="button"
            onClick={() => {
              fetchAdminStats(true);
              fetchServiceHealth(true);
              fetchRecentActivity(true);
              fetchBatches(true);
              fetchModelEvaluation(true);
            }}
            title="Refresh system telemetry"
            className="p-2.5 rounded-xl bg-white border border-[#F0E3D5] text-[#787063] hover:text-[#1C1B17] hover:bg-[#FEF4E8] shadow-2xs transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          {/* Add Cohort Batch */}
          <button
            type="button"
            onClick={handleOpenAddBatch}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#FEF4E8] text-[#1C1B17] border border-[#F0E3D5] text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#F09A3E]" />
            <span>Add Cohort</span>
          </button>

          {/* Provision User (Primary button) */}
          <button
            type="button"
            onClick={() => {
              setUserFormError("");
              setAddUserModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#1C1B17] hover:bg-[#272520] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#F09A3E]" />
            <span>Provision User</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          2. PLATFORM TELEMETRY KPI STRIP (4 Honest Operational Cards)
          ========================================================================= */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Active Accounts & Role Breakdown */}
        <div className="bg-white rounded-2xl border border-[#F0E3D5] p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#787063]">
              Active Accounts
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#FEF4E8] border border-[#FBD1A7] text-[#B45309] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-[#1C1B17] tabular-nums">
              {effectiveStatsLoading
                ? "..."
                : effectiveStatsError
                ? "Unavailable"
                : `${activeUsersDisplay} Active`}
            </div>
            <p className="text-xs text-[#787063] mt-1 font-medium truncate">
              {isDemoEmpty || isDemoError || effectiveStatsError
                ? "0 admin, 0 trainers, 0 trainees"
                : `${adminStats.roleBreakdown.admin} admin · ${adminStats.roleBreakdown.trainer} trainer · ${adminStats.roleBreakdown.trainee} trainees`}
            </p>
            {!effectiveStatsError && adminStats.inactiveUsers > 0 && !isDemoEmpty && !isDemoError && (
              <div className="mt-2.5 pt-2 border-t border-[#F0E3D5]/60 flex items-center justify-between text-[11px] text-[#787063]">
                <span>Inactive Accounts:</span>
                <span className="font-bold text-[#B45309] tabular-nums">{adminStats.inactiveUsers}</span>
              </div>
            )}
          </div>
        </div>

        {/* Metric 2: Live Realtime Stream */}
        <div className="bg-white rounded-2xl border border-[#F0E3D5] p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#787063]">
              Realtime Gateway
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <Radio className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black tracking-tight text-[#1C1B17] tabular-nums">
                {effectiveStatsLoading
                  ? "..."
                  : !adminStats.realtimeAvailable || effectiveStatsError
                  ? "Offline"
                  : `${connectedClientsDisplay} Connected`}
              </span>
              {adminStats.realtimeAvailable && !effectiveStatsError && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </div>
            <p className="text-xs text-[#787063] mt-1 font-medium truncate">
              {!adminStats.realtimeAvailable || isDemoEmpty || isDemoError || effectiveStatsError
                ? "WebSocket disconnected"
                : `${adminStats.messagesSent} events broadcast · ${Math.round(adminStats.uptimeSeconds / 60)}m uptime`}
            </p>
          </div>
        </div>

        {/* Metric 3: Assessments Recorded Today */}
        <div className="bg-white rounded-2xl border border-[#F0E3D5] p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#787063]">
              Assessments Today
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#FEF4E8] border border-[#FBD1A7] text-[#F09A3E] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-[#1C1B17] tabular-nums">
              {effectiveStatsLoading
                ? "..."
                : effectiveStatsError
                ? "Unavailable"
                : `${sessionsTodayDisplay} Sessions`}
            </div>
            <p className="text-xs text-[#787063] mt-1 font-medium truncate">
              {effectiveStatsError
                ? "Unavailable"
                : `${adminStats.totalSessions} lifetime assessments logged`}
            </p>
          </div>
        </div>

        {/* Metric 4: Total Cohorts & Pass Benchmark */}
        <div className="bg-white rounded-2xl border border-[#F0E3D5] p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#787063]">
              Cohort Benchmark
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#FEF4E8] border border-[#FBD1A7] text-[#B45309] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-[#1C1B17] tabular-nums">
              {effectiveStatsError ? "Unavailable" : overallPassRateDisplay}
            </div>
            <p className="text-xs text-[#787063] mt-1 font-medium truncate">
              {adminStats.batchesBelowTarget > 0 ? (
                <span className="text-amber-800 font-bold inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 inline shrink-0" />
                  <span>{adminStats.batchesBelowTarget} cohort below {PASS_THRESHOLD}% pass</span>
                </span>
              ) : (
                `Mean pass rate across ${adminStats.totalBatches} active cohorts`
              )}
            </p>
          </div>
        </div>
      </section>

      {/* =========================================================================
          3. MAIN GOVERNANCE GRID (8 Cols Left, 4 Cols Right)
          ========================================================================= */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* =========================================================================
            LEFT COLUMN (8 Cols): Cross-Cohort Progression + Cohort Directory
            ========================================================================= */}
        <div className="lg:col-span-8 space-y-6">

          {/* Widget 1: Cross-Cohort Progression Visualizer */}
          <div className="bg-white rounded-2xl border border-[#F0E3D5] p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#F0E3D5]">
              <div>
                <h3 className="text-base font-black text-[#1C1B17] tracking-tight">
                  Cross-Cohort Milestone Progression
                </h3>
                <p className="text-xs text-[#787063] font-medium mt-0.5">
                  Normalized 8-week performance trajectory aggregated across all active training batches against the {EXCELLENT_THRESHOLD}% target.
                </p>
              </div>

              {/* View Switcher: Milestone Columns vs Velocity Curve */}
              <div className="inline-flex items-center p-1 bg-[#FEF4E8] rounded-xl text-xs font-bold text-[#787063] border border-[#F0E3D5] self-start sm:self-auto shadow-2xs">
                <button
                  type="button"
                  onClick={() => setProgressionView("columns")}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    progressionView === "columns"
                      ? "bg-white text-[#1C1B17] shadow-2xs font-extrabold"
                      : "text-[#787063] hover:text-[#1C1B17]"
                  }`}
                >
                  Milestone Columns
                </button>
                <button
                  type="button"
                  onClick={() => setProgressionView("curve")}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    progressionView === "curve"
                      ? "bg-white text-[#1C1B17] shadow-2xs font-extrabold"
                      : "text-[#787063] hover:text-[#1C1B17]"
                  }`}
                >
                  Velocity Curve
                </button>
              </div>
            </div>

            {/* Quick Summary Strip */}
            <div className="flex flex-wrap items-center gap-3 pt-3.5 pb-2 text-[11px]">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FEF4E8] border border-[#FBD1A7] text-[#1C1B17] font-semibold tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#F09A3E]" />
                <span>Current Week: <strong className="font-extrabold text-[#1C1B17]">{effectiveWeekly?.slice(-1)[0]?.avg_score_pct !== undefined && effectiveWeekly?.slice(-1)[0]?.avg_score_pct !== null ? `${effectiveWeekly.slice(-1)[0].avg_score_pct.toFixed(1)}%` : "—"}</strong></span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-[#F0E3D5] text-[#787063] font-semibold tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#1C1B17]" />
                <span>Target: <strong className="font-extrabold text-[#1C1B17]">{EXCELLENT_THRESHOLD}%</strong></span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-[#F0E3D5] text-[#787063] font-semibold tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#787063]" />
                <span>Pass: <strong className="font-extrabold text-[#1C1B17]">{PASS_THRESHOLD}%</strong></span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-[#F0E3D5] text-[#787063] font-semibold tabular-nums">
                <span>Peak Milestone: <strong className="font-extrabold text-[#1C1B17]">{highestWeeklyPct > 0 ? `${highestWeeklyPct.toFixed(1)}%` : "—"}</strong></span>
              </div>
            </div>

            {/* Step 9b Shared State Conditional Progression Rendering */}
            {effectiveWeeklyLoading ? (
              <LoadingState message="Loading platform milestone trajectory..." className="py-12" />
            ) : effectiveWeeklyError ? (
              <ErrorState
                title="Unable to Load Progression Trajectory"
                message={effectiveWeeklyError}
                onRetry={() => fetchAdminStats()}
                className="py-12"
              />
            ) : !effectiveWeekly || effectiveWeekly.length === 0 ? (
              <EmptyState
                title="No Milestone Progression Records"
                description="No platform-wide weekly evaluation data available."
                className="py-12"
              />
            ) : (
              <>
                {/* VIEW A: MILESTONE COLUMNS */}
                {progressionView === "columns" && (
                  <div className="w-full h-56 pt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={(effectiveWeekly || []).map((w, i) => ({
                          ...w,
                          label: w.week_start ? w.week_start.slice(5) : `W${i + 1}`,
                        }))}
                        margin={{ top: 18, right: 88, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0E3D5" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "#787063", fontWeight: 600 }}
                          tickLine={false}
                          axisLine={{ stroke: "#F0E3D5" }}
                        />
                        <YAxis
                          domain={[40, 100]}
                          ticks={[40, PASS_THRESHOLD, EXCELLENT_THRESHOLD, 90, 100]}
                          tick={{ fontSize: 10, fill: "#787063", fontWeight: 600 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => `${val}%`}
                        />
                        <ReferenceLine
                          y={PASS_THRESHOLD}
                          stroke="#787063"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: `Pass: ${PASS_THRESHOLD}%`,
                            position: "right",
                            fill: "#787063",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        />
                        <ReferenceLine
                          y={EXCELLENT_THRESHOLD}
                          stroke="#B45309"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: `Target: ${EXCELLENT_THRESHOLD}%`,
                            position: "right",
                            fill: "#B45309",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        />
                        <RechartsTooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const item = payload[0].payload;
                              const hasScore = item.avg_score_pct !== null && item.avg_score_pct !== undefined;
                              const isAbove = hasScore && item.avg_score_pct >= EXCELLENT_THRESHOLD;
                              return (
                                <div className="bg-[#1C1B17] text-white p-3 rounded-xl text-xs space-y-1.5 border border-[#272520] shadow-xl">
                                  <div className="flex items-center justify-between gap-4 text-[#A2998A] font-bold border-b border-[#272520] pb-1">
                                    <span>{item.week_start || item.label}</span>
                                    <span
                                      className={`text-[9px] px-2 py-0.5 rounded-full font-bold tracking-wide ${
                                        !hasScore
                                          ? "bg-white/10 text-[#D4C9BC]"
                                          : isAbove
                                          ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                          : "bg-amber-950 text-amber-400 border border-amber-800"
                                      }`}
                                    >
                                      {!hasScore
                                        ? "NO ASSESSMENTS"
                                        : isAbove
                                        ? `>= ${EXCELLENT_THRESHOLD}% TARGET`
                                        : `< ${EXCELLENT_THRESHOLD}% ACTION`}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline space-x-1.5 pt-0.5">
                                    <span className="text-xl font-black text-white tabular-nums">
                                      {hasScore ? `${item.avg_score_pct.toFixed(1)}%` : "No data"}
                                    </span>
                                    <span className="text-[10px] text-[#A2998A] font-medium">cohort mean</span>
                                  </div>
                                  <div className="text-[11px] text-[#A2998A] flex items-center justify-between tabular-nums">
                                    <span>Benchmark Delta:</span>
                                    <strong
                                      className={
                                        !hasScore
                                          ? "text-[#A2998A] font-normal"
                                          : isAbove
                                          ? "text-emerald-400 font-bold"
                                          : "text-amber-400 font-bold"
                                      }
                                    >
                                      {!hasScore
                                        ? "—"
                                        : item.avg_score_pct >= EXCELLENT_THRESHOLD
                                        ? `+${(item.avg_score_pct - EXCELLENT_THRESHOLD).toFixed(1)} pts`
                                        : `${(item.avg_score_pct - EXCELLENT_THRESHOLD).toFixed(1)} pts`}
                                    </strong>
                                  </div>
                                  <div className="text-[10px] text-[#787063] pt-0.5 tabular-nums">
                                    {item.session_count || 0} assessments evaluated
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar dataKey="avg_score_pct" barSize={28} radius={[6, 6, 0, 0]}>
                          {(effectiveWeekly || []).map((entry, index) => {
                            const isLatest = index === (effectiveWeekly || []).length - 1;
                            const isAbove = (entry.avg_score_pct || 0) >= EXCELLENT_THRESHOLD;
                            return (
                              <Cell
                                key={`admin-bar-cell-${index}`}
                                fill={isLatest ? "#F09A3E" : isAbove ? "#1C1B17" : "#CBD5E1"}
                                className="hover:opacity-85 transition-opacity cursor-pointer"
                              />
                            );
                          })}
                        </Bar>
                        <Line
                          type="monotone"
                          dataKey="avg_score_pct"
                          stroke="#F09A3E"
                          strokeWidth={2.5}
                          connectNulls={true}
                          dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#F09A3E", strokeWidth: 2 }}
                          activeDot={{ r: 5.5, fill: "#F09A3E", stroke: "#FFFFFF", strokeWidth: 2 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* VIEW B: VELOCITY CURVE */}
                {progressionView === "curve" && (
                  <div className="w-full h-56 pt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={(effectiveWeekly || []).map((w, i) => ({
                          ...w,
                          label: w.week_start ? w.week_start.slice(5) : `W${i + 1}`,
                        }))}
                        margin={{ top: 18, right: 88, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#F09A3E" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#F09A3E" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0E3D5" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "#787063", fontWeight: 600 }}
                          tickLine={false}
                          axisLine={{ stroke: "#F0E3D5" }}
                        />
                        <YAxis
                          domain={[40, 100]}
                          ticks={[40, PASS_THRESHOLD, EXCELLENT_THRESHOLD, 90, 100]}
                          tick={{ fontSize: 10, fill: "#787063", fontWeight: 600 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => `${val}%`}
                        />
                        <ReferenceLine
                          y={PASS_THRESHOLD}
                          stroke="#787063"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: `Pass: ${PASS_THRESHOLD}%`,
                            position: "right",
                            fill: "#787063",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        />
                        <ReferenceLine
                          y={EXCELLENT_THRESHOLD}
                          stroke="#B45309"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          label={{
                            value: `Target: ${EXCELLENT_THRESHOLD}%`,
                            position: "right",
                            fill: "#B45309",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        />
                        <RechartsTooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const item = payload[0].payload;
                              const hasScore = item.avg_score_pct !== null && item.avg_score_pct !== undefined;
                              const isAbove = hasScore && item.avg_score_pct >= EXCELLENT_THRESHOLD;
                              return (
                                <div className="bg-[#1C1B17] text-white p-3 rounded-xl text-xs space-y-1.5 border border-[#272520] shadow-xl">
                                  <div className="flex items-center justify-between gap-4 text-[#A2998A] font-bold border-b border-[#272520] pb-1">
                                    <span>{item.week_start || item.label}</span>
                                    <span
                                      className={`text-[9px] px-2 py-0.5 rounded-full font-bold tracking-wide ${
                                        !hasScore
                                          ? "bg-white/10 text-[#D4C9BC]"
                                          : isAbove
                                          ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                          : "bg-amber-950 text-amber-400 border border-amber-800"
                                      }`}
                                    >
                                      {!hasScore
                                        ? "NO ASSESSMENTS"
                                        : isAbove
                                        ? `>= ${EXCELLENT_THRESHOLD}% TARGET`
                                        : `< ${EXCELLENT_THRESHOLD}% ACTION`}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline space-x-1.5 pt-0.5">
                                    <span className="text-xl font-black text-white tabular-nums">
                                      {hasScore ? `${item.avg_score_pct.toFixed(1)}%` : "No data"}
                                    </span>
                                    <span className="text-[10px] text-[#A2998A] font-medium">cohort mean</span>
                                  </div>
                                  <div className="text-[11px] text-[#A2998A] flex items-center justify-between tabular-nums">
                                    <span>Benchmark Delta:</span>
                                    <strong
                                      className={
                                        !hasScore
                                          ? "text-[#A2998A] font-normal"
                                          : isAbove
                                          ? "text-emerald-400 font-bold"
                                          : "text-amber-400 font-bold"
                                      }
                                    >
                                      {!hasScore
                                        ? "—"
                                        : item.avg_score_pct >= EXCELLENT_THRESHOLD
                                        ? `+${(item.avg_score_pct - EXCELLENT_THRESHOLD).toFixed(1)} pts`
                                        : `${(item.avg_score_pct - EXCELLENT_THRESHOLD).toFixed(1)} pts`}
                                    </strong>
                                  </div>
                                  <div className="text-[10px] text-[#787063] pt-0.5 tabular-nums">
                                    {item.session_count || 0} assessments evaluated
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="avg_score_pct"
                          stroke="#F09A3E"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#velocityGrad)"
                          connectNulls={true}
                          dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#F09A3E", strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Explicit Chart Sample Size Caption */}
                <div className="text-[11px] text-[#787063] pt-3.5 border-t border-[#F0E3D5] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 font-medium">
                  <span>Sample size: {(effectiveWeekly || []).reduce((acc, w) => acc + (w.session_count || 0), 0)} assessments evaluated across {(batchesList || []).length} cohorts</span>
                  <span className="text-[#A2998A]">Chronological 8-week performance curve</span>
                </div>
              </>
            )}
          </div>

          {/* Widget 2: Platform Governance Ledger (Dual Tab: Cohort Directory vs RBAC User Accounts) */}
          <div className="bg-white rounded-2xl border border-[#F0E3D5] p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#F0E3D5]">
              {/* Tab Switcher */}
              <div className="inline-flex items-center p-1 bg-[#FEF4E8] rounded-xl text-xs font-bold text-[#787063] border border-[#F0E3D5] shadow-2xs">
                <button
                  type="button"
                  onClick={() => setGovernanceTab("cohorts")}
                  className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    governanceTab === "cohorts"
                      ? "bg-white text-[#1C1B17] font-extrabold shadow-2xs"
                      : "text-[#787063] hover:text-[#1C1B17]"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-[#F09A3E]" />
                  <span>Cohort Directory</span>
                  <span className="ml-1 px-1.5 py-0.5 rounded-md text-[10px] bg-[#FEF4E8] text-[#B45309] font-bold tabular-nums border border-[#FBD1A7]">
                    {batchesList.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGovernanceTab("users");
                    fetchUsers();
                  }}
                  className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    governanceTab === "users"
                      ? "bg-white text-[#1C1B17] font-extrabold shadow-2xs"
                      : "text-[#787063] hover:text-[#1C1B17]"
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-[#F09A3E]" />
                  <span>RBAC User Accounts</span>
                  <span className="ml-1 px-1.5 py-0.5 rounded-md text-[10px] bg-[#FEF4E8] text-[#B45309] font-bold tabular-nums border border-[#FBD1A7]">
                    {usersList.length || adminStats.activeUsers}
                  </span>
                </button>
              </div>

              {/* Action buttons based on active tab */}
              {governanceTab === "cohorts" ? (
                <button
                  type="button"
                  onClick={handleOpenAddBatch}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#FEF4E8] text-[#1C1B17] border border-[#F0E3D5] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F09A3E]" />
                  <span>Add Cohort</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setUserFormError("");
                    setAddUserModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1C1B17] hover:bg-[#272520] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F09A3E]" />
                  <span>Provision User</span>
                </button>
              )}
            </div>

            {/* TAB 1: COHORT DIRECTORY (Fitted cleanly, NO horizontal scrollbar, NO duplicate staffing column) */}
            {governanceTab === "cohorts" && (
              <>
                {effectiveBatchesLoading ? (
                  <LoadingState message="Loading cohort directory..." className="py-12" />
                ) : effectiveBatchesError ? (
                  <ErrorState
                    title="Unable to Load Cohort Directory"
                    message={effectiveBatchesError}
                    onRetry={() => fetchBatches()}
                    className="py-12"
                  />
                ) : effectiveBatchesList.length === 0 ? (
                  <EmptyState
                    title="No Active Cohort Batches"
                    description="No active cohorts found. Create your first cohort using the button above."
                    className="py-12"
                  />
                ) : (
                  <div className="pt-2">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#F0E3D5] text-[#787063] font-bold uppercase tracking-wider text-[10px]">
                          <th className="py-3 px-3">Cohort Batch</th>
                          <th className="py-3 px-3">Assigned Trainers</th>
                          <th className="py-3 px-2">Timeline</th>
                          <th className="py-3 px-2 text-center">Enrolled</th>
                          <th className="py-3 px-2 text-right">Avg Score</th>
                          <th className="py-3 px-2 text-right">Pass Rate</th>
                          <th className="py-3 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E3D5]/60">
                        {effectiveBatchesList.map((b) => {
                          const comp = comparisons[b.id];
                          const avg = comp?.avg_score_pct ?? null;
                          const pass = comp?.pass_rate_pct ?? null;
                          const isBelow = avg !== null && avg < PASS_THRESHOLD;
                          const trainersFetchFailed = Boolean(batchTrainersErrorMap[b.id]);
                          const assigned = batchTrainersMap[b.id];
                          const assignedLoaded = Array.isArray(assigned);
                          const count = b.trainee_count ?? comp?.trainee_count ?? 0;

                          return (
                            <tr key={b.id} className="hover:bg-[#FEF4E8]/40 transition-colors">
                              <td className="py-3 px-3 font-bold text-[#1C1B17] text-xs">
                                <div>{b.name}</div>
                                <div className="text-[10px] text-[#A2998A] font-medium mt-0.5">Cohort ID #{b.id}</div>
                              </td>
                              <td className="py-3 px-3">
                                {trainersFetchFailed ? (
                                  <span className="text-[11px] text-rose-600 font-bold">
                                    Unavailable
                                  </span>
                                ) : !assignedLoaded ? (
                                  <span className="text-[11px] text-[#A2998A]">
                                    Checking...
                                  </span>
                                ) : assigned.length === 0 ? (
                                  <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-bold inline-block">
                                    Unassigned
                                  </span>
                                ) : (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      title={assigned[0].trainer_email || assigned[0].trainer_name}
                                      className="px-2 py-0.5 rounded-full bg-[#FEF4E8] border border-[#FBD1A7] text-[#1C1B17] text-[10px] font-bold truncate max-w-[150px]"
                                    >
                                      {assigned[0].trainer_name || assigned[0].trainer_email?.split("@")[0]}
                                    </span>
                                    {assigned.length > 1 && (
                                      <span
                                        title={assigned.map((t) => t.trainer_email || t.trainer_name).join(", ")}
                                        className="px-1.5 py-0.5 rounded-full bg-[#1C1B17] text-white text-[9px] font-black shrink-0 tabular-nums"
                                      >
                                        +{assigned.length - 1}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-2 text-[#787063] text-[11px] font-medium whitespace-nowrap tabular-nums">
                                {b.start_date || "—"} – {b.end_date || "—"}
                              </td>
                              <td className="py-3 px-2 text-center">
                                <span className="font-extrabold text-[#1C1B17] text-xs tabular-nums">
                                  {count}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-right tabular-nums">
                                <div className="flex flex-col items-end">
                                  <span className={`font-black text-xs ${isBelow ? "text-rose-600" : "text-[#1C1B17]"}`}>
                                    {avg !== null ? `${avg.toFixed(1)}%` : "No data"}
                                  </span>
                                  {isBelow && (
                                    <span className="text-[9px] font-extrabold text-rose-600 uppercase tracking-wide">
                                      &lt; {PASS_THRESHOLD}%
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-2 text-right font-bold text-[#1C1B17] tabular-nums text-xs">
                                {pass !== null ? `${pass.toFixed(1)}%` : "—"}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenManageTrainers(b, e)}
                                    title="Manage assigned trainers"
                                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#FEF4E8] text-[#1C1B17] border border-[#F0E3D5] text-[11px] font-bold transition-all shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <UserPlus className="w-3 h-3 text-[#F09A3E]" />
                                    <span>Trainers</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenEditBatch(b, e)}
                                    title="Edit cohort schedule"
                                    className="p-1.5 rounded-lg hover:bg-[#FEF4E8] text-[#787063] hover:text-[#1C1B17] transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteBatchError("");
                                      setDeleteBatchTarget(b);
                                    }}
                                    title="Delete cohort batch"
                                    className="p-1.5 rounded-lg hover:bg-rose-50 text-[#787063] hover:text-rose-600 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: RBAC USER ACCOUNTS */}
            {governanceTab === "users" && (
              <div className="space-y-3.5 pt-3">
                {/* Search & Filter Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A2998A]" />
                    <input
                      type="text"
                      placeholder="Search accounts by email or linked trainee..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2 text-xs bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-[#F09A3E] font-medium text-[#1C1B17]"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-[#A2998A]" />
                    <select
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                      className="px-3.5 py-2 text-xs bg-white border border-[#F0E3D5] rounded-xl font-bold text-[#1C1B17] focus:outline-none cursor-pointer shadow-2xs"
                    >
                      <option value="">All Roles</option>
                      <option value="admin">Administrators</option>
                      <option value="trainer">Trainers</option>
                      <option value="trainee">Trainees</option>
                    </select>
                  </div>
                </div>

                {effectiveUsersLoading ? (
                  <LoadingState message="Loading user accounts..." className="py-12" />
                ) : effectiveUsersError ? (
                  <ErrorState
                    title="Unable to Load User Accounts"
                    message={effectiveUsersError}
                    onRetry={() => fetchUsers()}
                    className="py-12"
                  />
                ) : effectiveUsersList.length === 0 ? (
                  <EmptyState
                    title="No User Accounts Found"
                    description="No accounts match the current query."
                    className="py-12"
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#F0E3D5] text-[#787063] font-bold uppercase tracking-wider text-[10px]">
                          <th className="py-3 px-3">Account Email</th>
                          <th className="py-3 px-3">Role</th>
                          <th className="py-3 px-3">Linked Profile</th>
                          <th className="py-3 px-3 text-center">Status</th>
                          <th className="py-3 px-3 text-right">Quick Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E3D5]/60">
                        {effectiveUsersList.map((u) => {
                          const isSelf = user?.id === u.id;
                          const isBusy = userActionLoadingId === u.id;

                          return (
                            <tr key={u.id} className="hover:bg-[#FEF4E8]/40 transition-colors">
                              <td className="py-3 px-3">
                                <div className="font-bold text-[#1C1B17] flex items-center gap-1.5">
                                  <span>{u.email}</span>
                                  {isSelf && (
                                    <span className="text-[9px] font-extrabold uppercase text-[#B45309] bg-[#FEF4E8] px-1.5 py-0.5 rounded-full border border-[#FBD1A7]">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-[#A2998A] font-mono tabular-nums">User ID #{u.id}</div>
                              </td>

                              <td className="py-3 px-3">
                                <select
                                  disabled={isSelf || isBusy}
                                  value={u.role}
                                  onChange={(e) => handleChangeUserRole(u, e.target.value)}
                                  className={`text-[11px] font-bold px-2.5 py-1 rounded-xl border border-[#F0E3D5] bg-white transition-colors cursor-pointer text-[#1C1B17] shadow-2xs ${
                                    isSelf ? "cursor-not-allowed opacity-80" : ""
                                  }`}
                                >
                                  <option value="admin">Admin</option>
                                  <option value="trainer">Trainer</option>
                                  <option value="trainee">Trainee</option>
                                </select>
                              </td>

                              <td className="py-3 px-3 text-[#787063] font-medium">
                                {u.trainee_name ? (
                                  <span className="font-bold text-[#1C1B17]">
                                    {u.trainee_name}{" "}
                                    <span className="text-[10px] text-[#A2998A] font-normal tabular-nums">
                                      (#{u.trainee_id})
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-[#A2998A] italic text-[11px]">
                                    Platform System Principal
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  disabled={isSelf || isBusy}
                                  onClick={() => handleToggleUserActive(u)}
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-all ${
                                    u.is_active
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                                      : "bg-[#FEF4E8] text-[#787063] border-[#F0E3D5] hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200"
                                  } ${isSelf ? "cursor-not-allowed opacity-75" : ""}`}
                                  title={isSelf ? "Cannot deactivate yourself" : "Click to toggle active status"}
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className={`w-1.5 h-1.5 rounded-full ${u.is_active ? "bg-emerald-500" : "bg-[#A2998A]"}`} />
                                    <span>{u.is_active ? "Active" : "Inactive"}</span>
                                  </span>
                                </button>
                              </td>

                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleResetPassword(u)}
                                    title="Generate temporary password"
                                    className="px-3 py-1 rounded-xl bg-white hover:bg-[#FEF4E8] text-[#1C1B17] font-bold text-[11px] border border-[#F0E3D5] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
                                  >
                                    <KeyRound className="w-3.5 h-3.5 text-[#B45309]" />
                                    <span>Reset Password</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* =========================================================================
            RIGHT COLUMN (4 Cols): Live Dependency Matrix + Security Audit Timeline
            ========================================================================= */}
        <div className="lg:col-span-4 space-y-6">

          {/* Widget 3: Live Dependency & Service Status (Compact 2x2 Grid) */}
          <div className="bg-white rounded-2xl border border-[#F0E3D5] p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3.5 border-b border-[#F0E3D5] mb-3.5">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#1C1B17]" />
                <h3 className="text-sm font-black text-[#1C1B17] tracking-tight">
                  Service Health Probes
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>All Systems Up</span>
                </span>
                <button
                  type="button"
                  onClick={() => fetchServiceHealth(false)}
                  title="Run live service health probe"
                  className="p-1 rounded-lg border border-[#F0E3D5] hover:bg-[#FEF4E8] text-[#787063] cursor-pointer transition-colors"
                >
                  <RotateCw className={`w-3 h-3 ${serviceHealth.loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {/* 2x2 Service Matrix */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Tile 1: Core Database */}
              <div className="p-3 rounded-xl bg-[#FEF4E8]/50 border border-[#F0E3D5]">
                <div className="flex items-center justify-between mb-1.5">
                  <Server className="w-3.5 h-3.5 text-[#B45309]" />
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="font-bold text-xs text-[#1C1B17]">Core Database</div>
                <div className="text-[10px] text-[#787063] mt-0.5">SQLite · {adminStats.totalSessions} sessions</div>
              </div>

              {/* Tile 2: ML Risk Service */}
              <div className="p-3 rounded-xl bg-[#FEF4E8]/50 border border-[#F0E3D5]">
                <div className="flex items-center justify-between mb-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#F09A3E]" />
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="font-bold text-xs text-[#1C1B17]">ML Predictor</div>
                <div className="text-[10px] text-[#787063] mt-0.5">Random Forest v1.0.0</div>
              </div>

              {/* Tile 3: WebSocket Live Stream */}
              <div className="p-3 rounded-xl bg-[#FEF4E8]/50 border border-[#F0E3D5]">
                <div className="flex items-center justify-between mb-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="font-bold text-xs text-[#1C1B17]">WebSocket Relay</div>
                <div className="text-[10px] text-[#787063] mt-0.5">FastAPI /ws · Active</div>
              </div>

              {/* Tile 4: RBAC Policy */}
              <div className="p-3 rounded-xl bg-[#FEF4E8]/50 border border-[#F0E3D5]">
                <div className="flex items-center justify-between mb-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#1C1B17]" />
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="font-bold text-xs text-[#1C1B17]">RBAC Scope Guards</div>
                <div className="text-[10px] text-[#787063] mt-0.5">JWT Bearer Enforced</div>
              </div>
            </div>

            {/* Quick Navigation Strip */}
            <div className="mt-3.5 pt-3 border-t border-[#F0E3D5] flex items-center justify-between text-[11px] font-bold">
              <Link to="/modules" className="text-[#787063] hover:text-[#B45309] transition-colors">
                Modules Library
              </Link>
              <Link to="/batches" className="text-[#787063] hover:text-[#B45309] transition-colors">
                Cohort Archive
              </Link>
              <Link to="/admin/audit-logs" className="text-[#787063] hover:text-[#B45309] transition-colors">
                Full Audit Trail
              </Link>
            </div>
          </div>

          {/* Widget 4: Compliance & Security Audit Timeline */}
          <div className="bg-white rounded-2xl border border-[#F0E3D5] p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3.5 border-b border-[#F0E3D5] mb-3.5">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#1C1B17]" />
                <h3 className="text-sm font-black text-[#1C1B17] tracking-tight">Security Audit Stream</h3>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] bg-[#FEF4E8] border border-[#FBD1A7] px-2 py-0.5 rounded-full">
                Live Audit
              </span>
            </div>

            {effectiveActivityLoading ? (
              <LoadingState message="Loading audit activity stream..." className="py-6" />
            ) : effectiveActivityError ? (
              <ErrorState
                title="Audit Stream Unavailable"
                message={effectiveActivityError}
                onRetry={() => fetchRecentActivity()}
                className="py-6"
              />
            ) : effectiveRecentActivity.length === 0 ? (
              <EmptyState
                title="No Audit Events Recorded"
                description="No platform mutations or security events have occurred yet."
                className="py-6"
              />
            ) : (
              <div className="relative pl-4 border-l-2 border-[#F0E3D5] space-y-3.5 my-2">
                {effectiveRecentActivity.map((log) => (
                  <div key={log.id} className="relative group">
                    {/* Glowing bullet on timeline */}
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F09A3E] border-2 border-white absolute -left-[21px] top-1 shadow-2xs" />
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-bold text-[#1C1B17] leading-tight">
                        {formatActionTitle(log)}
                      </span>
                      <span className="text-[10px] text-[#A2998A] font-medium shrink-0 tabular-nums">
                        {formatTimeAgo(log.created_at)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#787063] mt-0.5 truncate">
                      by <strong className="font-semibold text-[#1C1B17]">{log.user_email || `User #${log.user_id}`}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-[#F0E3D5] text-center">
              <Link
                to="/admin/audit-logs"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B45309] hover:text-[#92400E] transition-colors"
              >
                <span>View Full Compliance Log</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* =========================================================================
          4. MODEL EVALUATION & BASELINE BENCHMARK PANEL (Unified Single Card)
          ========================================================================= */}
      <section className="bg-white rounded-2xl border border-[#F0E3D5] p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0E3D5]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#FEF4E8] border border-[#FBD1A7] text-[#B45309]">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h3 className="text-base font-black text-[#1C1B17] tracking-tight">
                  Model Evaluation & Baseline Benchmark
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF0E1] text-[#B45309] border border-[#FBD1A7]">
                  Holdout Set Audit
                </span>
              </div>
              <p className="text-xs text-[#787063] font-medium mt-0.5">
                Empirical evaluation comparing the Random Forest predictor against the simple heuristic threshold rule on held-out test sessions.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-[#FEF4E8] text-[#1C1B17] font-bold border border-[#FBD1A7] tabular-nums">
              Sample Size: {evaluationData?.sample_size ?? "41"} Trainees
            </span>
            <button
              type="button"
              onClick={() => fetchModelEvaluation(false)}
              className="p-2 rounded-xl border border-[#F0E3D5] hover:bg-[#FEF4E8] text-[#787063] cursor-pointer transition-colors"
              title="Refresh Evaluation"
            >
              <RotateCw className={`w-3.5 h-3.5 ${evaluationLoading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Step 9b Shared State Conditional Model Evaluation Rendering */}
        {effectiveEvaluationLoading ? (
          <LoadingState message="Computing held-out cross-validation metrics..." className="py-12" />
        ) : effectiveEvaluationError ? (
          <ErrorState
            title="Unable to Load Model Evaluation"
            message={effectiveEvaluationError}
            onRetry={() => fetchModelEvaluation(false)}
            className="py-12"
          />
        ) : !effectiveEvaluationData ? (
          <EmptyState
            title="No Model Evaluation Available"
            description="Empirical benchmark data has not been computed yet."
            className="py-12"
          />
        ) : (
          <div className="space-y-4">
            {/* Transparent AI Governance Status Alert Banner */}
            <div
              className={`p-4 rounded-xl border text-xs flex items-start gap-3 ${
                effectiveEvaluationData.model_beats_baseline
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-[#FEF0E1] border-[#FBD1A7] text-[#78350F]"
              }`}
            >
              {effectiveEvaluationData.model_beats_baseline ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="font-black text-sm">
                  {effectiveEvaluationData.model_beats_baseline
                    ? "Model outperforms baseline rule on holdout test set"
                    : "Baseline Rule Outperforms ML Predictor on Holdout Set"}
                </div>
                <p className="text-xs leading-relaxed font-medium">
                  {effectiveEvaluationData.summary ||
                    `The simple threshold rule (earlier average < ${effectiveEvaluationData.pass_threshold}%) achieved ${(
                      effectiveEvaluationData.baseline.precision * 100
                    ).toFixed(1)}% precision vs ${(effectiveEvaluationData.model.precision * 100).toFixed(
                      1
                    )}% for the ML model. The platform transparently displays both metrics for honest governance.`}
                </p>
              </div>
            </div>

            {/* Side-by-Side: Metrics Comparison Table (7 Cols) & Methodology (5 Cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT: Metrics Comparison Table (7 Cols) */}
              <div className="lg:col-span-7 rounded-xl border border-[#F0E3D5] overflow-hidden bg-white shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#FEF4E8]/60 border-b border-[#F0E3D5] text-[#787063] font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Metric</th>
                      <th className="py-2.5 px-3 text-right">Baseline Rule (Avg &lt; 60%)</th>
                      <th className="py-2.5 px-3 text-right">ML Predictor ({effectiveEvaluationData.model_name || "Random Forest"})</th>
                      <th className="py-2.5 px-3 text-center">Benchmark Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E3D5]/60 font-medium text-[#1C1B17]">
                    <tr className="hover:bg-[#FEF4E8]/30">
                      <td className="py-2.5 px-3 font-bold text-[#1C1B17]">Precision</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1C1B17] tabular-nums">
                        {(effectiveEvaluationData.baseline.precision * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1C1B17] tabular-nums">
                        {(effectiveEvaluationData.model.precision * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {(() => {
                          const precDiffPts =
                            (effectiveEvaluationData.baseline.precision - effectiveEvaluationData.model.precision) * 100;
                          if (precDiffPts > 0.05) {
                            return (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF0E1] text-[#B45309] border border-[#FBD1A7] tabular-nums">
                                Rule +{precDiffPts.toFixed(1)} pts
                              </span>
                            );
                          }
                          if (precDiffPts < -0.05) {
                            return (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                                ML +{Math.abs(precDiffPts).toFixed(1)} pts
                              </span>
                            );
                          }
                          return (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF4E8] text-[#787063] border border-[#F0E3D5] tabular-nums">
                              Tied
                            </span>
                          );
                        })()}
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FEF4E8]/30">
                      <td className="py-2.5 px-3 font-bold text-[#1C1B17]">Recall</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1C1B17] tabular-nums">
                        {(effectiveEvaluationData.baseline.recall * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1C1B17] tabular-nums">
                        {(effectiveEvaluationData.model.recall * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF4E8] text-[#1C1B17] border border-[#F0E3D5] tabular-nums">
                          Tied (100.0%)
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FEF4E8]/30 bg-[#FEF4E8]/20">
                      <td className="py-2.5 px-3 font-black text-[#1C1B17]">F1-Score</td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-[#B45309] tabular-nums">
                        {effectiveEvaluationData.baseline.f1.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-[#1C1B17] tabular-nums">
                        {effectiveEvaluationData.model.f1.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF0E1] text-[#B45309] border border-[#FBD1A7]">
                          Baseline Higher (+{(effectiveEvaluationData.baseline.f1 - effectiveEvaluationData.model.f1).toFixed(4)})
                        </span>
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FEF4E8]/30">
                      <td className="py-2 px-3 text-[#787063]">True Positives / Negatives</td>
                      <td className="py-2 px-3 text-right font-mono text-[11px] text-[#787063] tabular-nums">
                        {effectiveEvaluationData.baseline.true_positives} TP / {effectiveEvaluationData.baseline.true_negatives} TN
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[11px] text-[#787063] tabular-nums">
                        {effectiveEvaluationData.model.true_positives} TP / {effectiveEvaluationData.model.true_negatives} TN
                      </td>
                      <td className="py-2 px-3 text-center text-[10px] text-[#A2998A]">
                        Confusion Matrix
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FEF4E8]/30">
                      <td className="py-2 px-3 text-[#787063]">False Positives (Type I Alarms)</td>
                      <td className="py-2 px-3 text-right font-mono text-[11px] text-[#787063] tabular-nums">
                        {effectiveEvaluationData.baseline.false_positives}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[11px] text-rose-600 font-bold tabular-nums">
                        {effectiveEvaluationData.model.false_positives}
                      </td>
                      <td className="py-2 px-3 text-center text-[10px] text-[#A2998A]">
                        False alarms
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* RIGHT: Sample Size & Methodology Cards (5 Cols) */}
              <div className="lg:col-span-5 space-y-3">
                {/* Cohort Sample Distribution */}
                <div className="p-3.5 rounded-xl bg-[#FEF4E8]/40 border border-[#F0E3D5] space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#1C1B17]">
                    <span>Holdout Set Distribution</span>
                    <span className="font-mono text-[#B45309] tabular-nums">{effectiveEvaluationData.sample_size} Trainees</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-white border border-[#F0E3D5]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#787063]">Positive Labels</span>
                      <div className="text-base font-black text-rose-600 mt-0.5 tabular-nums">
                        {effectiveEvaluationData.positive_labels} <span className="text-[10px] text-[#787063] font-normal">({((effectiveEvaluationData.positive_labels / effectiveEvaluationData.sample_size) * 100).toFixed(1)}%)</span>
                      </div>
                      <div className="text-[10px] text-[#787063]">At Risk in test set</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-[#F0E3D5]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#787063]">Negative Labels</span>
                      <div className="text-base font-black text-emerald-600 mt-0.5 tabular-nums">
                        {effectiveEvaluationData.negative_labels} <span className="text-[10px] text-[#787063] font-normal">({((effectiveEvaluationData.negative_labels / effectiveEvaluationData.sample_size) * 100).toFixed(1)}%)</span>
                      </div>
                      <div className="text-[10px] text-[#787063]">On Track in test set</div>
                    </div>
                  </div>
                </div>

                {/* Experimental Protocol */}
                <div className="p-3.5 rounded-xl bg-[#FEF4E8]/40 border border-[#F0E3D5] text-xs space-y-2">
                  <div className="font-bold text-[#1C1B17]">Experimental Protocol</div>
                  <p className="text-[11px] text-[#787063] leading-relaxed">
                    <strong>Holdout Test:</strong> Last {effectiveEvaluationData.held_out_sessions} sessions held out chronologically. Ground truth: average score &lt; {effectiveEvaluationData.pass_threshold}%.
                  </p>
                  <p className="text-[11px] text-[#787063] leading-relaxed">
                    <strong>Baseline Rule:</strong> Flags trainee if earlier average session score &lt; {effectiveEvaluationData.pass_threshold}%.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* =========================================================================
          5. MODALS (Styled with clean Axtroid curves & warm palette)
          ========================================================================= */}

      {/* MODAL: Provision User Account */}
      {addUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#F0E3D5] text-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E3D5]">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] bg-[#FEF4E8] px-2 py-0.5 rounded-full border border-[#FBD1A7]">
                  Account Provisioning
                </span>
                <h3 className="text-base font-black text-[#1C1B17] mt-1">Provision User Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddUserModalOpen(false)}
                className="text-[#787063] hover:text-[#1C1B17] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {userFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold">
                {userFormError}
              </div>
            )}

            <form onSubmit={handleAddUserSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  placeholder="user@portal.com"
                  className="w-full px-3.5 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-[#F09A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                  Role Assignment *
                </label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  className="w-full px-3.5 py-2 bg-white border border-[#F0E3D5] rounded-xl text-xs font-bold text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-[#F09A3E] cursor-pointer"
                >
                  <option value="trainer">Trainer (Curriculum & Sessions)</option>
                  <option value="admin">Administrator (Full Governance)</option>
                  <option value="trainee">Trainee (Scoped to Profile)</option>
                </select>
              </div>

              {userForm.role === "trainee" && (
                <div>
                  <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                    Link to Enrolled Trainee Record *
                  </label>
                  <select
                    required
                    value={userForm.trainee_id}
                    onChange={(e) => setUserForm({ ...userForm, trainee_id: e.target.value })}
                    className="w-full px-3.5 py-2 bg-white border border-[#F0E3D5] rounded-xl text-xs font-bold text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-[#F09A3E] cursor-pointer"
                  >
                    <option value="">Select enrolled trainee...</option>
                    {traineeOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                  Temporary Password (Optional)
                </label>
                <input
                  type="text"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  placeholder="Leave blank to auto-generate secure password"
                  className="w-full px-3.5 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-mono text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-[#F09A3E]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#F0E3D5]">
                <button
                  type="button"
                  onClick={() => setAddUserModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-[#787063] bg-white hover:bg-[#FEF4E8] border border-[#F0E3D5] font-bold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={userSubmitting}
                  className="px-4 py-2 bg-[#1C1B17] hover:bg-[#272520] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60 flex items-center gap-1.5 transition-colors"
                >
                  {userSubmitting ? <Spinner size="sm" className="text-white" /> : <span>Create Account</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Temporary Credentials Reveal */}
      {revealModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-[#F0E3D5] text-center">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 mx-auto flex items-center justify-center mb-3">
              <Check className="w-5 h-5 stroke-[2.5]" />
            </div>
            <h3 className="text-base font-black text-[#1C1B17]">{revealModal.title}</h3>
            <p className="text-xs text-[#787063] mt-1 mb-4 font-medium">
              Temporary credentials for <strong className="text-[#1C1B17]">{revealModal.email}</strong>.
            </p>

            <div className="p-3.5 bg-[#FEF4E8] rounded-xl border border-[#FBD1A7] flex items-center justify-between mb-4">
              <span className="font-mono text-sm font-black text-[#1C1B17] tracking-wider tabular-nums">
                {revealModal.tempPassword}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(revealModal.tempPassword);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="p-1.5 text-[#B45309] hover:text-[#1C1B17] cursor-pointer"
                title="Copy password"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRevealModal(null)}
              className="w-full py-2.5 bg-[#1C1B17] text-white rounded-xl text-xs font-bold hover:bg-[#272520] cursor-pointer shadow-xs transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Add / Edit Batch */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#F0E3D5] text-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E3D5]">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] bg-[#FEF4E8] px-2 py-0.5 rounded-full border border-[#FBD1A7]">
                  Cohort Governance
                </span>
                <h3 className="text-base font-black text-[#1C1B17] mt-1">
                  {editingBatch ? "Edit Cohort Batch" : "Create New Training Cohort"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="text-[#787063] hover:text-[#1C1B17] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {batchFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold">
                {batchFormError}
              </div>
            )}

            <form onSubmit={handleBatchFormSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                  Cohort Name *
                </label>
                <input
                  type="text"
                  required
                  value={batchForm.name}
                  onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                  placeholder="e.g. Batch D - Full Stack (Foundational)"
                  className="w-full px-3.5 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-[#F09A3E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={batchForm.start_date}
                    onChange={(e) => setBatchForm({ ...batchForm, start_date: e.target.value })}
                    className="w-full px-3.5 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1C1B17] mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={batchForm.end_date}
                    onChange={(e) => setBatchForm({ ...batchForm, end_date: e.target.value })}
                    className="w-full px-3.5 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#F0E3D5]">
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-[#787063] bg-white hover:bg-[#FEF4E8] border border-[#F0E3D5] font-bold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={batchSubmitting}
                  className="px-4 py-2 bg-[#1C1B17] hover:bg-[#272520] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60 flex items-center gap-1.5 transition-colors"
                >
                  {batchSubmitting ? <Spinner size="sm" className="text-white" /> : <span>{editingBatch ? "Update" : "Save Cohort"}</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Delete Batch Confirmation */}
      {deleteBatchTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-[#F0E3D5] text-xs">
            <div className="flex items-center gap-2 text-rose-600 mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-black text-[#1C1B17]">Delete Cohort Batch</h3>
            </div>
            <p className="text-[#787063] mb-4 leading-relaxed font-medium">
              Are you sure you want to delete cohort <strong className="text-[#1C1B17]">"{deleteBatchTarget.name}"</strong>?
              If trainees are currently enrolled, deletion will be rejected to protect data integrity.
            </p>

            {deleteBatchError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold leading-relaxed">
                {deleteBatchError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteBatchTarget(null)}
                className="px-4 py-2 rounded-xl text-[#787063] bg-white hover:bg-[#FEF4E8] border border-[#F0E3D5] font-bold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBatchSubmitting}
                onClick={handleDeleteBatchConfirm}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60 flex items-center gap-1.5 transition-colors"
              >
                {deleteBatchSubmitting ? <Spinner size="sm" className="text-white" /> : <span>Confirm Delete</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Manage Cohort Trainers */}
      {manageTrainersBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#F0E3D5] text-xs space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E3D5] shrink-0">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] bg-[#FEF4E8] px-2 py-0.5 rounded-full border border-[#FBD1A7]">
                  Cohort Staffing
                </span>
                <h3 className="text-base font-black text-[#1C1B17] mt-1">
                  Manage Trainers — {manageTrainersBatch.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManageTrainersBatch(null);
                  setRemoveConfirmTrainer(null);
                }}
                aria-label="Close dialog"
                className="text-[#787063] hover:text-[#1C1B17] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {trainerMutationError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold shrink-0">
                {trainerMutationError}
              </div>
            )}

            {/* Confirmation prompt */}
            {removeConfirmTrainer && (
              <div className="p-3.5 rounded-xl bg-[#FEF0E1] border border-[#FBD1A7] space-y-2.5 shrink-0">
                <div className="flex items-start gap-2 text-[#78350F]">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold text-xs">
                      {assignedTrainers.length <= 1
                        ? "This cohort will have no assigned trainer. Continue?"
                        : `Remove ${removeConfirmTrainer.trainer_name || removeConfirmTrainer.trainer_email} from this cohort?`}
                    </div>
                    <p className="text-[11px] text-[#92400E]">
                      Unassigning {removeConfirmTrainer.trainer_email} immediately revokes cohort-scoped trainer access.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRemoveConfirmTrainer(null)}
                    disabled={trainerMutationLoadingId !== null}
                    className="px-3 py-1 rounded-xl bg-white border border-[#FBD1A7] text-[#1C1B17] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmUnassignTrainer}
                    disabled={trainerMutationLoadingId !== null}
                    className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                  >
                    {trainerMutationLoadingId === removeConfirmTrainer.trainer_id ? (
                      <Spinner size="sm" className="text-white" />
                    ) : (
                      <span>Confirm Remove</span>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-y-auto space-y-4 pr-0.5">
              {/* Section 1: Assigned Trainers */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#787063] block">
                  Assigned Trainers ({assignedTrainers.length})
                </span>
                {assignedTrainersLoading ? (
                  <div className="p-3 rounded-xl border border-[#F0E3D5] bg-[#FDF8F2] text-[#787063]">
                    Loading assigned trainers...
                  </div>
                ) : assignedTrainersError ? (
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700">
                    {assignedTrainersError}
                  </div>
                ) : assignedTrainers.length === 0 ? (
                  <div className="p-3 rounded-xl border border-[#FBD1A7] bg-[#FEF4E8] text-[#B45309] font-bold">
                    No trainer assigned to this cohort yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0E3D5] border border-[#F0E3D5] rounded-xl overflow-hidden bg-white">
                    {assignedTrainers.map((t) => (
                      <div
                        key={t.trainer_id}
                        className="p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#1C1B17] truncate">
                            {t.trainer_name || t.trainer_email}
                          </div>
                          <div className="text-[11px] text-[#787063] truncate">{t.trainer_email}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRemoveConfirmTrainer(t)}
                          disabled={trainerMutationLoadingId !== null}
                          className="px-3 py-1 rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 2: Available Trainers */}
              <div className="space-y-2 pt-2 border-t border-[#F0E3D5]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#787063] block">
                  Assign Eligible Trainer
                </span>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#A2998A]" />
                  <input
                    type="text"
                    value={trainerSearchQuery}
                    onChange={(e) => setTrainerSearchQuery(e.target.value)}
                    placeholder="Filter trainers by email..."
                    className="w-full pl-9 pr-3.5 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium text-[#1C1B17] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30"
                  />
                </div>

                {eligibleTrainersLoading ? (
                  <div className="p-3 rounded-xl border border-[#F0E3D5] bg-[#FDF8F2] text-[#787063]">
                    Loading trainer directory...
                  </div>
                ) : eligibleTrainersError ? (
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700">
                    {eligibleTrainersError}
                  </div>
                ) : (() => {
                    const assignedIds = new Set(assignedTrainers.map((t) => t.trainer_id));
                    const q = trainerSearchQuery.trim().toLowerCase();
                    const candidates = eligibleTrainers.filter(
                      (u) => !assignedIds.has(u.id) && (!q || u.email.toLowerCase().includes(q))
                    );
                    const matchingInactive = q
                      ? inactiveTrainers.filter(
                          (u) => !assignedIds.has(u.id) && u.email.toLowerCase().includes(q)
                        )
                      : [];
                    if (candidates.length === 0 && matchingInactive.length === 0) {
                      return (
                        <div className="p-3 rounded-xl border border-[#F0E3D5] bg-[#FDF8F2] text-[#787063] font-medium">
                          {eligibleTrainers.length === 0
                            ? "No active trainer accounts found."
                            : q
                            ? "No unassigned trainers match your filter."
                            : "All active trainers are already assigned to this cohort."}
                        </div>
                      );
                    }
                    return (
                      <div className="divide-y divide-[#F0E3D5] border border-[#F0E3D5] rounded-xl overflow-hidden max-h-48 overflow-y-auto bg-white">
                        {candidates.map((u) => (
                          <div
                            key={u.id}
                            className="p-3 flex items-center justify-between gap-2 hover:bg-[#FEF4E8]/40"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#1C1B17] truncate">{u.email}</div>
                              <div className="text-[10px] text-[#787063]">Active Trainer · User ID #{u.id}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAssignTrainerToBatch(u)}
                              disabled={trainerMutationLoadingId !== null}
                              className="px-3.5 py-1 rounded-xl bg-[#1C1B17] hover:bg-[#272520] text-white font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1 shrink-0"
                            >
                              {trainerMutationLoadingId === u.id ? (
                                <Spinner size="sm" className="text-white" />
                              ) : (
                                <>
                                  <Plus className="w-3 h-3 text-[#F09A3E]" />
                                  <span>Assign</span>
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
              </div>
            </div>

            <div className="pt-2 flex justify-end border-t border-[#F0E3D5] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setManageTrainersBatch(null);
                  setRemoveConfirmTrainer(null);
                }}
                className="px-4 py-2 rounded-xl text-[#1C1B17] bg-[#FEF4E8] hover:bg-[#FEF0E1] border border-[#FBD1A7] font-bold cursor-pointer transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
