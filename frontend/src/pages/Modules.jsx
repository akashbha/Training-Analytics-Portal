// src/pages/Modules.jsx
// Curriculum Modules management portal (Admin / Staff).
// Supports module creation with score ceiling validation, updates, deletion, and preview resilience.

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "../components/Card.jsx";
import { Spinner } from "../components/Spinner.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { apiClient } from "../api/client.js";
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  X,
  Search,
  CheckCircle2,
  Award,
} from "lucide-react";

export function Modules() {
  const { isAdmin } = useAuth();

  const [modules, setModules] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [formData, setFormData] = useState({ name: "", max_score: "100" });
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const fetchModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/modules?page=1&page_size=100");
      const list = res.data?.items || res.data || [];
      setModules(list);
      setTotal(res.data?.total || list.length);
    } catch (err) {
      setModules([]);
      setTotal(0);
      setError(err.message || "Failed to load curriculum modules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  const filteredModules = modules.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  const handleOpenAdd = () => {
    setEditingModule(null);
    setFormData({ name: "", max_score: "100" });
    setFormError("");
    setModalOpen(true);
  };

  const handleOpenEdit = (mod, e) => {
    e.stopPropagation();
    setEditingModule(mod);
    setFormData({ name: mod.name, max_score: String(mod.max_score) });
    setFormError("");
    setModalOpen(true);
  };

  const handleOpenDelete = (mod, e) => {
    e.stopPropagation();
    setDeleteTarget(mod);
    setDeleteError("");
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const scoreNum = parseFloat(formData.max_score);
    if (!formData.name.trim()) {
      setFormError("Module title is required.");
      return;
    }
    if (isNaN(scoreNum) || scoreNum <= 0) {
      setFormError("Maximum score must be a positive number.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingModule) {
        await apiClient.put(`/modules/${editingModule.id}`, {
          name: formData.name.trim(),
          max_score: scoreNum,
        });
      } else {
        await apiClient.post("/modules", {
          name: formData.name.trim(),
          max_score: scoreNum,
        });
      }
      setModalOpen(false);
      fetchModules();
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message || "Failed to save module");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await apiClient.delete(`/modules/${deleteTarget.id}`);
      setDeleteTarget(null);
      fetchModules();
    } catch (err) {
      setDeleteError(err.response?.data?.error?.message || err.message || "Failed to delete module");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* White Hero Card */}
      <Card variant="white" className="border border-[#F0E3D5] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-[#FEF4E8] border border-[#FBD1A7] text-[#B45309] text-xs font-bold uppercase tracking-wider mb-2">
              <BookOpen className="w-3.5 h-3.5 text-[#B45309]" />
              <span>Curriculum Management</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#1C1B17]">
              Assessment Modules
            </h1>
            <p className="text-xs sm:text-sm text-[#787063] mt-1 max-w-xl">
              Configure curriculum evaluation benchmarks, positive maximum scores, and module specifications.
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={handleOpenAdd}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-[#F09A3E] hover:bg-[#D97718] text-white rounded-full text-xs font-extrabold shadow-sm transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Add Module</span>
            </button>
          )}
        </div>
      </Card>

      {/* Filter / Search Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-[#A2998A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search modules by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-[#F0E3D5] rounded-full text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:border-transparent transition-all"
          />
        </div>
        <div className="text-xs font-bold text-[#787063]">
          Total Modules: <span className="text-[#B45309]">{total}</span>
        </div>
      </div>

      {/* Modules List Grid */}
      {loading ? (
        <Card variant="white" className="p-12 flex justify-center">
          <Spinner size="lg" />
        </Card>
      ) : error ? (
        <Card variant="white" className="p-8 text-center border-rose-200 bg-rose-50/40">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
          <p className="text-xs font-bold text-rose-700">{error}</p>
          <button
            onClick={fetchModules}
            className="mt-3 px-4 py-1.5 bg-[#F09A3E] text-white rounded-full text-xs font-bold hover:bg-[#D97718]"
          >
            Retry
          </button>
        </Card>
      ) : filteredModules.length === 0 ? (
        <Card variant="white" className="p-12 text-center">
          <p className="text-sm font-bold text-[#1C1B17]">No assessment modules found.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredModules.map((mod) => (
            <Card
              key={mod.id}
              variant="white"
              className="p-5 flex flex-col justify-between hover:border-[#F09A3E]/40 transition-all border border-[#F0E3D5] group"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center space-x-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F09A3E]"></span>
                    <h3 className="font-extrabold text-sm text-[#1C1B17] group-hover:text-[#B45309] transition-colors">
                      {mod.name}
                    </h3>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        onClick={(e) => handleOpenEdit(mod, e)}
                        title="Edit Module"
                        className="p-1.5 rounded-full hover:bg-[#FEF4E8] text-[#A2998A] hover:text-[#B45309] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => handleOpenDelete(mod, e)}
                        title="Delete Module"
                        className="p-1.5 rounded-full hover:bg-rose-50 text-[#A2998A] hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 p-3 rounded-2xl bg-[#FDF8F2] border border-[#F0E3D5] flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-xs text-[#787063] font-semibold">
                    <Award className="w-3.5 h-3.5 text-[#B45309]" />
                    <span>Max Score</span>
                  </div>
                  <span className="text-sm font-black text-[#B45309]">{mod.max_score} pts</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#F0E3D5]/60 flex items-center justify-between text-[11px] text-[#A2998A] font-medium">
                <span>Module ID: #{mod.id}</span>
                <span>Active Curriculum</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <Card variant="white" className="w-full max-w-md p-6 shadow-xl border-[#F0E3D5] animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#F0E3D5]/60">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-4 h-4 text-[#B45309]" />
                <h3 className="text-sm font-extrabold text-[#1C1B17]">
                  {editingModule ? "Edit Assessment Module" : "New Curriculum Module"}
                </h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-[#A2998A] hover:text-[#787063] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center space-x-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1C1B17] uppercase tracking-wider mb-1">
                  Module Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Distributed Consensus Systems"
                  className="w-full px-3.5 py-2.5 bg-[#FDF8F2] border border-[#F0E3D5] rounded-2xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:bg-white transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1C1B17] uppercase tracking-wider mb-1">
                  Maximum Assessment Score *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.5"
                  value={formData.max_score}
                  onChange={(e) => setFormData({ ...formData, max_score: e.target.value })}
                  placeholder="100"
                  className="w-full px-3.5 py-2.5 bg-[#FDF8F2] border border-[#F0E3D5] rounded-2xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#F09A3E]/30 focus:bg-white transition-all"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-bold text-[#787063] hover:bg-[#FEF4E8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#F09A3E] hover:bg-[#D97718] text-white rounded-full text-xs font-bold transition-all shadow-sm flex items-center space-x-1 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? <Spinner size="sm" className="text-white" /> : <span>{editingModule ? "Save Changes" : "Create Module"}</span>}
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <Card variant="white" className="w-full max-w-sm p-6 shadow-xl border-[#F0E3D5] animate-in fade-in zoom-in-95">
            <div className="flex items-center space-x-2 text-rose-600 mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-extrabold text-[#1C1B17]">Delete Module</h3>
            </div>
            <p className="text-xs text-[#787063] mb-4 leading-relaxed">
              Are you sure you want to permanently delete module{" "}
              <strong className="text-[#1C1B17]">"{deleteTarget.name}"</strong>? This will cascade and delete associated evaluation sessions.
            </p>

            {deleteError && (
              <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {deleteError}
              </div>
            )}

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-full text-xs font-bold text-[#787063] hover:bg-[#FEF4E8] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-xs font-bold transition-colors shadow-xs flex items-center space-x-1 cursor-pointer disabled:opacity-60"
              >
                {deleting ? <Spinner size="sm" className="text-white" /> : <span>Delete</span>}
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export default Modules;
