// src/pages/Users.jsx
// Administrative user lifecycle management portal.
// Supports user creation with auto-generated temporary credentials, role mutations, activations, and self-protection guards.

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "../components/Card.jsx";
import { Spinner } from "../components/Spinner.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { apiClient } from "../api/client.js";
import {
  Users as UsersIcon,
  UserPlus,
  Search,
  Filter,
  Shield,
  KeyRound,
  Check,
  Copy,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  UserX,
  RefreshCw,
} from "lucide-react";

export function Users() {
  const { user: currentAdmin } = useAuth();

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");

  // Modal: Add User
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    email: "",
    role: "trainer",
    trainee_id: "",
    password: "",
  });
  const [addError, setAddError] = useState("");
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [traineeOptions, setTraineeOptions] = useState([]);

  // Modal: Temporary Credentials Reveal
  const [revealModal, setRevealModal] = useState(null); // { email, tempPassword, title }
  const [copied, setCopied] = useState(false);

  // Fetch Trainee options for dropdown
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

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.append("page", String(page));
      params.append("page_size", String(pageSize));
      if (search.trim()) params.append("search", search.trim());
      if (roleFilter) params.append("role", roleFilter);

      const res = await apiClient.get(`/admin/users?${params.toString()}`);
      setUsers(res.data?.items || []);
      setTotal(res.data?.total || 0);
    } catch (err) {
      setUsers([]);
      setTotal(0);
      setError(err.message || "Failed to load user accounts");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, roleFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setAddError("");
    setAddSubmitting(true);
    try {
      const payload = {
        email: addForm.email.trim(),
        role: addForm.role,
        trainee_id: addForm.role === "trainee" && addForm.trainee_id ? Number(addForm.trainee_id) : null,
        password: addForm.password.trim() || undefined,
      };

      const res = await apiClient.post("/admin/users", payload);
      setAddModalOpen(false);
      setAddForm({ email: "", role: "trainer", trainee_id: "", password: "" });
      fetchUsers();

      // Show temporary password modal when returned or supplied
      const revealedPassword = res.data?.temporary_password || payload.password || "";
      if (revealedPassword) {
        setRevealModal({
          title: "User Account Provisioned",
          email: payload.email,
          tempPassword: revealedPassword,
        });
      }
    } catch (err) {
      setAddError(err.message || "Failed to create user account");
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleToggleActive = async (targetUser) => {
    const nextActive = !targetUser.is_active;
    if (targetUser.id === currentAdmin?.id && !nextActive) {
      setActionError("You cannot deactivate your own administrative account.");
      return;
    }
    setActionError("");
    try {
      await apiClient.patch(`/admin/users/${targetUser.id}`, { is_active: nextActive });
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, is_active: nextActive } : u))
      );
    } catch (err) {
      setActionError(err.message || "Failed to update user status");
    }
  };

  const handleRoleChange = async (targetUser, newRole) => {
    if (targetUser.id === currentAdmin?.id && newRole !== "admin") {
      setActionError("You cannot demote your own administrative account.");
      return;
    }
    setActionError("");
    try {
      await apiClient.patch(`/admin/users/${targetUser.id}`, { role: newRole });
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, role: newRole } : u))
      );
    } catch (err) {
      setActionError(err.message || "Failed to update user role");
    }
  };

  const handleResetPassword = async (targetUser) => {
    if (!window.confirm(`Reset password for ${targetUser.email}? A new temporary password will be generated.`)) {
      return;
    }
    setActionError("");
    try {
      const res = await apiClient.post(`/admin/users/${targetUser.id}/reset-password`);
      if (!res.data?.temporary_password) {
        setActionError("Password reset succeeded on server, but no temporary password was returned.");
        return;
      }
      setRevealModal({
        title: "Password Reset Completed",
        email: targetUser.email,
        tempPassword: res.data.temporary_password,
      });
    } catch (err) {
      setActionError(err.message || "Failed to reset password");
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F09A3E]"></span>
            <span className="text-xs font-bold uppercase tracking-wider text-[#B45309]">System Administration</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1C1B17] tracking-tight mt-1">User Directory</h1>
          <p className="text-xs text-[#787063] mt-0.5">
            Manage authentication identities, role capabilities, account activation, and credential resets.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => fetchUsers()}
            className="p-2.5 rounded-xl bg-white border border-[#F0E3D5] hover:bg-[#FEF4E8] text-[#1C1B17] hover:text-[#B45309] transition-colors cursor-pointer shadow-xs"
            title="Refresh list"
          >
            <RefreshCw className="w-4 h-4 text-[#F09A3E]" />
          </button>
          <button
            onClick={() => {
              setAddError("");
              setAddModalOpen(true);
            }}
            className="px-5 py-2.5 bg-[#1C1B17] hover:bg-[#272520] text-white rounded-xl font-bold text-xs shadow-xs flex items-center space-x-2 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#F09A3E]" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 bg-white border border-[#F0E3D5] rounded-2xl shadow-xs">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A2998A]" />
            <input
              type="text"
              placeholder="Search by email or trainee name..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium text-[#1C1B17] placeholder:text-[#A2998A] focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:bg-white transition-all"
            />
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
            <Filter className="w-3.5 h-3.5 text-[#F09A3E]" />
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="text-xs font-bold text-[#1C1B17] bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 cursor-pointer"
            >
              <option value="">All Roles</option>
              <option value="admin">Administrators</option>
              <option value="trainer">Trainers</option>
              <option value="trainee">Trainees</option>
            </select>
          </div>
        </div>
      </div>

      {/* Action Error Alert */}
      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center justify-between gap-3"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError("")}
            className="text-rose-700 hover:text-rose-900 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white border border-[#F0E3D5] rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center space-y-3">
            <Spinner size="lg" />
            <span className="text-xs text-[#787063] font-medium">Loading user accounts...</span>
          </div>
        ) : error ? (
          <div className="py-12 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-semibold text-rose-600">{error}</p>
            <button
              onClick={() => fetchUsers()}
              className="px-4 py-1.5 bg-[#1C1B17] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#272520]"
            >
              Retry
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <UsersIcon className="w-10 h-10 text-[#A2998A] mx-auto" />
            <p className="text-sm font-bold text-[#1C1B17]">No users found</p>
            <p className="text-xs text-[#787063]">Try adjusting your search query or role filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#F0E3D5] bg-[#FDF8F2] text-[#787063] font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Linked Trainee</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E3D5]/60">
                {users.map((u) => {
                  const isSelf = u.id === currentAdmin?.id;
                  const roleBadgeClass =
                    u.role === "admin"
                      ? "bg-[#1C1B17] text-white"
                      : u.role === "trainer"
                      ? "bg-[#FEF4E8] text-[#B45309] border border-[#FBD1A7]"
                      : "bg-[#FDF8F2] text-[#787063] border border-[#F0E3D5]";

                  return (
                    <tr key={u.id} className="hover:bg-[#FEF4E8]/30 transition-colors">
                      {/* Email & Self Tag */}
                      <td className="py-3.5 px-4 font-semibold text-[#1C1B17]">
                        <div className="flex items-center space-x-2">
                          <span>{u.email}</span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF4E8] text-[#B45309] border border-[#FBD1A7] text-[10px] font-extrabold">
                              You
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Role Selector */}
                      <td className="py-3.5 px-4">
                        {isSelf ? (
                          <span
                            title="You cannot demote your own account"
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${roleBadgeClass} cursor-not-allowed inline-flex items-center space-x-1`}
                          >
                            <Shield className="w-3 h-3 inline mr-1" />
                            {u.role}
                          </span>
                        ) : (
                          <select
                            value={u.role}
                            onChange={(e) => handleRoleChange(u, e.target.value)}
                            aria-label={`Change role for ${u.email}`}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${roleBadgeClass} border-none focus:outline-none focus:ring-2 focus:ring-brand cursor-pointer`}
                          >
                            <option value="admin" className="text-[#1C1B17] bg-white">Admin</option>
                            <option value="trainer" className="text-[#1C1B17] bg-white">Trainer</option>
                            <option value="trainee" className="text-[#1C1B17] bg-white">Trainee</option>
                          </select>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            u.is_active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.is_active ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          ></span>
                          <span>{u.is_active ? "Active" : "Deactivated"}</span>
                        </span>
                      </td>

                      {/* Linked Trainee */}
                      <td className="py-3.5 px-4 text-[#787063]">
                        {u.role === "trainee" ? (
                          u.trainee_name ? (
                            <span className="font-semibold text-[#1C1B17]">{u.trainee_name} (ID: {u.trainee_id})</span>
                          ) : (
                            <span className="text-amber-600 font-medium">Linked ID #{u.trainee_id}</span>
                          )
                        ) : (
                          <span className="text-[#A2998A]">—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          {/* Toggle Active */}
                          {isSelf ? (
                            <button
                              disabled
                              title="You cannot deactivate your own account"
                              className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FEF4E8] text-[#A2998A] cursor-not-allowed opacity-60"
                            >
                              Lock
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer flex items-center space-x-1 ${
                                u.is_active
                                  ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                                  : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                              }`}
                            >
                              {u.is_active ? (
                                <>
                                  <UserX className="w-3 h-3" />
                                  <span>Deactivate</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3 h-3" />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* Reset Password */}
                          <button
                            type="button"
                            onClick={() => handleResetPassword(u)}
                            className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FEF4E8] text-[#1C1B17] hover:bg-[#FBD1A7]/50 border border-[#F0E3D5] transition-colors cursor-pointer flex items-center space-x-1"
                            title="Generate a new temporary password"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Pwd</span>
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

        {/* Pagination Footer */}
        {total > pageSize && (
          <div className="px-4 py-3 border-t border-[#F0E3D5] bg-[#FDF8F2]/50 flex items-center justify-between text-xs text-[#787063]">
            <span>
              Showing {users.length} of {total} accounts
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

      {/* Add User Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1C1B17]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <Card variant="white" className="w-full max-w-md p-6 shadow-xl border-[#F0E3D5] animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#F0E3D5]">
              <h2 className="text-base font-extrabold text-[#1C1B17] tracking-tight">Provision User Account</h2>
              <button
                onClick={() => setAddModalOpen(false)}
                className="text-[#A2998A] hover:text-[#1C1B17] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1C1B17] uppercase tracking-wider mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="colleague@example.com"
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:bg-white transition-all text-[#1C1B17]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1C1B17] uppercase tracking-wider mb-1">
                  Account Role *
                </label>
                <select
                  value={addForm.role}
                  onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#F0E3D5] rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 cursor-pointer text-[#1C1B17]"
                >
                  <option value="trainer">Trainer (Analytics & Session Grading)</option>
                  <option value="admin">Administrator (Full System & User Control)</option>
                  <option value="trainee">Trainee (Personal Dashboard View)</option>
                </select>
              </div>

              {addForm.role === "trainee" && (
                <div>
                  <label className="block text-xs font-bold text-[#1C1B17] uppercase tracking-wider mb-1">
                    Link Trainee Profile *
                  </label>
                  <select
                    required
                    value={addForm.trainee_id}
                    onChange={(e) => setAddForm({ ...addForm, trainee_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#F0E3D5] rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 cursor-pointer text-[#1C1B17]"
                  >
                    <option value="">-- Select enrolled trainee --</option>
                    {traineeOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.email})
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-[#787063] mt-1">
                    Each trainee record must map to exactly one login account.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#1C1B17] uppercase tracking-wider mb-1">
                  Initial Password (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to auto-generate secure password"
                  value={addForm.password}
                  onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FDF8F2] border border-[#F0E3D5] rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:bg-white transition-all text-[#1C1B17]"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#787063] hover:bg-[#FEF4E8] border border-[#F0E3D5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addSubmitting}
                  className="px-5 py-2 bg-[#1C1B17] hover:bg-[#272520] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer disabled:opacity-60"
                >
                  {addSubmitting ? <Spinner size="sm" className="text-white" /> : <span>Create Account</span>}
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Temporary Password Reveal Modal */}
      {revealModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <Card variant="white" className="w-full max-w-md p-6 shadow-2xl border-[#F0E3D5] animate-in fade-in zoom-in-95 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center text-xl font-black mb-3">
              ✓
            </div>
            <h3 className="text-base font-extrabold text-[#1C1B17] tracking-tight">{revealModal.title}</h3>
            <p className="text-xs text-[#787063] mt-1 mb-4">
              Credentials for <strong className="text-[#1C1B17]">{revealModal.email}</strong>. Copy and share these credentials now; temporary passwords are not shown again.
            </p>

            <div className="p-3.5 bg-[#FEF4E8] border border-[#FBD1A7] rounded-xl flex items-center justify-between font-mono text-sm font-bold text-[#1C1B17] mb-6">
              <span>{revealModal.tempPassword}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(revealModal.tempPassword)}
                className="px-3 py-1 bg-[#1C1B17] text-white text-xs font-sans font-bold rounded-lg hover:bg-[#272520] transition-colors flex items-center space-x-1 cursor-pointer shadow-xs"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#F09A3E]" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRevealModal(null)}
              className="w-full py-2.5 bg-[#1C1B17] hover:bg-[#272520] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
            >
              Done & Dismiss
            </button>
          </Card>
        </div>
      )}
    </div>
  );
}

export default Users;
