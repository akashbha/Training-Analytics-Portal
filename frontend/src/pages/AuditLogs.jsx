// src/pages/AuditLogs.jsx
// Compliance audit trail viewer displaying administrative and curriculum mutations with filters.
// Read-only paginated table tracking timestamp, actor email, action taxonomy, and serialized state details.

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "../components/Card.jsx";
import { Spinner } from "../components/Spinner.jsx";
import { apiClient } from "../api/client.js";
import {
  FileText,
  Filter,
  RefreshCw,
  Calendar,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Clock,
  Layers,
} from "lucide-react";

export function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.append("page", String(page));
      params.append("page_size", String(pageSize));
      if (actionFilter) params.append("action", actionFilter);
      if (entityFilter) params.append("entity_type", entityFilter);

      const res = await apiClient.get(`/admin/audit-logs?${params.toString()}`);
      setLogs(res.data?.items || []);
      setTotal(res.data?.total || 0);
    } catch (err) {
      setLogs([]);
      setTotal(0);
      setError(err.message || "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, actionFilter, entityFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const getActionBadge = (action) => {
    if (action.includes("delete") || action.includes("deactivate")) {
      return "bg-[#FFF1F2] text-[#E11D48] border-[#FECDD3]";
    }
    if (action.includes("create") || action.includes("user_created")) {
      return "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]";
    }
    if (action.includes("password")) {
      return "bg-[#FEF4E8] text-[#B45309] border-[#FBD1A7]";
    }
    if (action.includes("assign")) {
      return "bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]";
    }
    if (action.includes("update")) {
      return "bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]";
    }
    return "bg-[#FDF8F2] text-[#787063] border-[#F0E3D5]";
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F09A3E]"></span>
            <span className="text-xs font-bold uppercase tracking-wider text-[#B45309]">Compliance & Governance</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1C1B17] tracking-tight mt-1">Append-Only Audit Log</h1>
          <p className="text-xs text-[#787063] mt-0.5">
            Append-only audit log of all user lifecycle changes, cohort curricula edits, entity deletions, and credential events.
          </p>
        </div>

        <div>
          <button
            onClick={() => fetchLogs()}
            className="px-4 py-2 bg-white border border-[#F0E3D5] hover:bg-[#FEF4E8] text-[#1C1B17] hover:text-[#B45309] rounded-xl font-bold text-xs shadow-xs flex items-center space-x-2 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#F09A3E]" />
            <span>Refresh Logs</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 bg-white border border-[#F0E3D5] rounded-2xl shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-2">
            <Filter className="w-3.5 h-3.5 text-[#F09A3E]" />
            <span className="text-xs font-bold text-[#1C1B17]">Filter By:</span>
          </div>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-bold text-[#1C1B17] bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 cursor-pointer"
          >
            <option value="">All Actions</option>
            <option value="create">create</option>
            <option value="update">update</option>
            <option value="delete">delete</option>
            <option value="assign_batch_trainer">assign_batch_trainer</option>
            <option value="unassign_batch_trainer">unassign_batch_trainer</option>
            <option value="create_session_note">create_session_note</option>
            <option value="user_created">user_created</option>
            <option value="password_reset">password_reset</option>
            <option value="password_changed">password_changed</option>
          </select>

          <select
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setPage(1);
            }}
            className="text-xs font-bold text-[#1C1B17] bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 cursor-pointer"
          >
            <option value="">All Entity Types</option>
            <option value="trainee">Trainee</option>
            <option value="session">Session</option>
            <option value="message">Message</option>
            <option value="user">User</option>
            <option value="batch">Batch</option>
            <option value="batch_trainer">Batch Trainer</option>
            <option value="module">Module</option>
            <option value="remediation">Remediation</option>
            <option value="goal">Goal</option>
          </select>
        </div>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white border border-[#F0E3D5] rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center space-y-3">
            <Spinner size="lg" />
            <span className="text-xs text-[#787063] font-medium">Loading audit history...</span>
          </div>
        ) : error ? (
          <div className="py-12 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <button
              onClick={() => fetchLogs()}
              className="px-4 py-1.5 bg-[#1C1B17] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#272520]"
            >
              Retry
            </button>
          </div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <FileText className="w-10 h-10 text-[#A2998A] mx-auto" />
            <p className="text-sm font-bold text-[#1C1B17]">No audit records found</p>
            <p className="text-xs text-[#787063]">Activity will appear here as administrative actions occur.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#F0E3D5] bg-[#FDF8F2] text-[#787063] font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4">Timestamp</th>
                  <th className="py-3.5 px-4">Action</th>
                  <th className="py-3.5 px-4">Entity</th>
                  <th className="py-3.5 px-4">Actor</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E3D5]/60">
                {logs.map((log) => {
                  const dateFormatted = log.created_at
                    ? new Date(log.created_at).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })
                    : "—";

                  const isExpanded = expandedId === log.id;

                  return (
                    <React.Fragment key={log.id}>
                      <tr className="hover:bg-[#FEF4E8]/40 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-[#787063] whitespace-nowrap">
                          {dateFormatted}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${getActionBadge(
                              log.action
                            )}`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#1C1B17]">
                          <span className="capitalize">{log.entity_type}</span>
                          {log.entity_id && (
                            <span className="text-[#A2998A] font-normal ml-1">#{log.entity_id}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#787063] font-mono text-[11px]">
                          {log.user_email || (log.user_id ? `User #${log.user_id}` : "System")}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {log.details ? (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : log.id)}
                              className="px-3 py-1 rounded-lg text-[10px] font-bold bg-[#FDF8F2] hover:bg-[#FEF4E8] text-[#1C1B17] border border-[#F0E3D5] transition-colors cursor-pointer"
                            >
                              {isExpanded ? "Hide" : "Inspect"}
                            </button>
                          ) : (
                            <span className="text-[#A2998A]">—</span>
                          )}
                        </td>
                      </tr>

                      {/* Expandable Details Row */}
                      {isExpanded && log.details && (
                        <tr className="bg-[#FDF8F2]">
                          <td colSpan={5} className="p-4">
                            <div className="bg-[#1C1B17] text-[#FDF8F2] p-4 rounded-xl font-mono text-[11px] overflow-x-auto shadow-inner border border-[#272520]">
                              <pre>{JSON.stringify(log.details, null, 2)}</pre>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {total > pageSize && (
          <div className="px-4 py-3 border-t border-[#F0E3D5] bg-[#FDF8F2]/50 flex items-center justify-between text-xs text-[#787063]">
            <span>
              Showing {logs.length} of {total} events
            </span>
            <div className="flex items-center space-x-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                className="p-1.5 rounded-lg border border-[#F0E3D5] bg-white disabled:opacity-40 hover:bg-[#FEF4E8] text-[#1C1B17] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-bold text-[#1C1B17]">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                className="p-1.5 rounded-lg border border-[#F0E3D5] bg-white disabled:opacity-40 hover:bg-[#FEF4E8] text-[#1C1B17] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AuditLogs;
