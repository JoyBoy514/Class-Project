import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API, { getStoredToken } from "../components/api";
import AppNav, { getAuthSession } from "../components/AppNav";
import { StatusBadge } from "../components/StatusBadge";
import ConfirmModal from "../components/ConfirmModal";

const INITIAL_TEAM_FORM = {
  name: "",
  description: "",
  status: "active",
  teamLead: "",
  memberIds: [],
};

function getInitials(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function Team() {
  const navigate = useNavigate();
  const { user, isManager } = getAuthSession();

  const [teams, setTeams] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [formData, setFormData] = useState(INITIAL_TEAM_FORM);
  const [editingTeamId, setEditingTeamId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const [teamsRes, usersRes] = await Promise.all([
        API.get("/api/teams"),
        API.get("/api/users/directory"),
      ]);
      if (teamsRes.data?.success) {
        setTeams(teamsRes.data.data || []);
      }
      if (usersRes.data?.success) {
        setDirectory(usersRes.data.data || []);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to load teams."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getStoredToken()) {
      navigate("/", { replace: true });
      return;
    }
    loadData();
  }, [loadData, navigate]);

  useEffect(() => {
    if (!editingTeamId && user?.id && !formData.teamLead) {
      setFormData((prev) => ({
        ...prev,
        teamLead: user.id,
        memberIds: prev.memberIds.includes(user.id)
          ? prev.memberIds
          : [user.id, ...prev.memberIds],
      }));
    }
  }, [editingTeamId, formData.teamLead, user?.id]);

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }

  function handleToggleMember(userId) {
    setFormData((prev) => {
      if (userId === prev.teamLead) return prev; // teamLead is always a member
      const exists = prev.memberIds.includes(userId);
      return {
        ...prev,
        memberIds: exists
          ? prev.memberIds.filter((id) => id !== userId)
          : [...prev.memberIds, userId],
      };
    });
  }

  function handleEditStart(team) {
    setEditingTeamId(team._id);
    const leadId = team.teamLead?._id || team.teamLead || "";
    const memberIds = (team.members || []).map(
      (m) => m.user?._id || m.user
    );
    setFormData({
      name: team.name || "",
      description: team.description || "",
      status: team.status || "active",
      teamLead: leadId,
      memberIds: Array.from(new Set([leadId, ...memberIds].filter(Boolean))),
    });
    setErrorMessage("");
    setSuccessMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelEdit() {
    setEditingTeamId(null);
    setFormData({
      ...INITIAL_TEAM_FORM,
      teamLead: user?.id || "",
      memberIds: user?.id ? [user.id] : [],
    });
    setErrorMessage("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!formData.name.trim()) {
      setErrorMessage("Team name is required.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      description: formData.description.trim(),
      status: formData.status,
      teamLead: formData.teamLead || user?.id,
      members: formData.memberIds.map((uid) => ({
        user: uid,
        role: uid === (formData.teamLead || user?.id) ? "lead" : "member",
      })),
    };

    setSubmitting(true);
    try {
      if (editingTeamId) {
        const res = await API.put(`/api/teams/${editingTeamId}`, payload);
        if (res.data?.success) {
          setSuccessMessage("Team updated successfully.");
          handleCancelEdit();
          await loadData();
        } else {
          setErrorMessage(res.data?.message || "Failed to update team.");
        }
      } else {
        const res = await API.post("/api/teams", payload);
        if (res.data?.success) {
          setSuccessMessage("Team created successfully.");
          handleCancelEdit();
          await loadData();
        } else {
          setErrorMessage(res.data?.message || "Failed to create team.");
        }
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to save team."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const res = await API.delete(`/api/teams/${deleteTarget._id}`);
      if (res.data?.success) {
        setSuccessMessage(`Team "${deleteTarget.name}" deleted.`);
        setDeleteTarget(null);
        await loadData();
      } else {
        setErrorMessage(res.data?.message || "Failed to delete team.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to delete team."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-cyan-50 p-4 sm:p-6">
      <AppNav />

      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-6 shadow">
          <div>
            <h1 className="text-2xl font-bold text-blue-600">
              Team Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Create teams, manage teammates, review project assignment requests, and track team workload.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
          >
            {successMessage}
          </div>
        )}

        {/* Create / Edit Team Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white p-6 shadow space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">
              {editingTeamId ? "Edit Team" : "Create New Team"}
            </h2>
            {editingTeamId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-sm font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Team Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                name="name"
                required
                maxLength={100}
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g., Frontend Engineering"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Team Lead
              </label>
              <select
                name="teamLead"
                value={formData.teamLead}
                onChange={(e) => {
                  const newLead = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    teamLead: newLead,
                    memberIds: newLead
                      ? Array.from(new Set([newLead, ...prev.memberIds]))
                      : prev.memberIds,
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              >
                <option value="">Select Team Lead</option>
                {directory.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Status
              </label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                name="description"
                rows={2}
                maxLength={1000}
                value={formData.description}
                onChange={handleChange}
                placeholder="Describe this team's responsibilities..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Select Teammates ({formData.memberIds.length} selected)
              </label>
              {directory.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No users found in directory.
                </p>
              ) : (
                <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2 md:grid-cols-3">
                  {directory.map((u) => {
                    const isLead = u._id === formData.teamLead;
                    const checked =
                      isLead || formData.memberIds.includes(u._id);
                    return (
                      <label
                        key={u._id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm transition ${
                          checked
                            ? "border-blue-300 bg-blue-50"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isLead}
                          onChange={() => handleToggleMember(u._id)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-slate-800">
                            {u.name} {isLead && "(Lead)"}
                          </div>
                          <div className="truncate text-xs text-slate-500">
                            {u.email}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting
                ? editingTeamId
                  ? "Updating..."
                  : "Creating..."
                : editingTeamId
                  ? "Update Team"
                  : "Create Team"}
            </button>
            {editingTeamId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Teams List */}
        <section className="rounded-xl bg-white p-6 shadow space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">
              All Teams ({teams.length})
            </h2>
          </div>

          {loading ? (
            <div className="py-10 text-center text-slate-500">
              Loading teams...
            </div>
          ) : teams.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-slate-500">
              No teams found. Create your first team above.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {teams.map((team) => {
                const leadId = team.teamLead?._id || team.teamLead;
                const canManage = isManager || leadId === user?.id;

                return (
                  <article
                    key={team._id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 p-5 transition hover:border-blue-300 space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/team/${team._id}`}
                            className="text-lg font-bold text-slate-900 hover:text-blue-600"
                          >
                            {team.name}
                          </Link>
                          <p className="text-xs text-slate-500">
                            Lead:{" "}
                            <span className="font-medium text-slate-700">
                              {team.teamLead?.name || "Unassigned"}
                            </span>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={team.status} />
                          {team.pendingAssignmentsCount > 0 && (
                            <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                              {team.pendingAssignmentsCount} Pending Request
                              {team.pendingAssignmentsCount > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                      </div>

                      {team.description && (
                        <p className="text-sm text-slate-600 line-clamp-2">
                          {team.description}
                        </p>
                      )}

                      {/* Members Preview */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Members ({team.memberCount ?? team.members?.length ?? 0})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(team.members || []).slice(0, 6).map((m) => (
                            <span
                              key={m.user?._id || m.user}
                              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                            >
                              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                                {getInitials(m.user?.name)}
                              </span>
                              {m.user?.name || "Member"}
                              {m.role === "lead" && (
                                <span className="text-[10px] font-semibold text-blue-700">
                                  Lead
                                </span>
                              )}
                            </span>
                          ))}
                          {(team.members || []).length > 6 && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
                              +{team.members.length - 6} more
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Assigned Projects */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Assigned Projects ({team.assignedProjects?.length || 0})
                        </div>
                        {team.assignedProjects?.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {team.assignedProjects.map((proj) => (
                              <Link
                                key={proj._id}
                                to={`/project/${proj._id}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300"
                              >
                                {proj.name}
                                <StatusBadge status={proj.status} />
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            No projects assigned yet
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="text-xs text-slate-500">
                        {team.taskCount || 0} team task
                        {team.taskCount === 1 ? "" : "s"}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/team/${team._id}`}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          View Details
                        </Link>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEditStart(team)}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(team)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Team"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? Team tasks will remain but will no longer be linked to this team.`}
        confirmLabel="Delete Team"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default Team;