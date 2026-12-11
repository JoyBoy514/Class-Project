import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API, { getStoredToken } from "../components/api";
import AppNav, { getAuthSession } from "../components/AppNav";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import ConfirmModal from "../components/ConfirmModal";

const INITIAL_PROJECT_FORM = {
  name: "",
  description: "",
  deadline: "",
  priority: "medium",
  assignedTeam: "",
};

function formatDate(value) {
  if (!value) return "No deadline";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleDateString();
}

function formatDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().split("T")[0];
}

function Project() {
  const navigate = useNavigate();
  const { user, isManager } = getAuthSession();

  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [formData, setFormData] = useState(INITIAL_PROJECT_FORM);
  const [editingProjectId, setEditingProjectId] = useState(null);

  // Per-project selected team for "Request for Team" or "Assign to Team"
  const [selectedTeamByProject, setSelectedTeamByProject] = useState({});
  const [assigningId, setAssigningId] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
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
      const [projectsRes, teamsRes] = await Promise.all([
        API.get("/api/projects"),
        API.get("/api/teams"),
      ]);
      if (projectsRes.data?.success) {
        setProjects(projectsRes.data.data || []);
      }
      if (teamsRes.data?.success) {
        setTeams(teamsRes.data.data || []);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to load projects."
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

  const myTeams = teams.filter((t) => {
    if (isManager) return true;
    const leadId = t.teamLead?._id || t.teamLead;
    if (leadId === user?.id) return true;
    return (t.members || []).some(
      (m) => (m.user?._id || m.user) === user?.id
    );
  });

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }

  function handleEditStart(project) {
    setEditingProjectId(project._id);
    setFormData({
      name: project.name || "",
      description: project.description || "",
      deadline: formatDateInput(project.deadline),
      priority: project.priority || "medium",
      assignedTeam: project.assignedTeam?._id || "",
    });
    setErrorMessage("");
    setSuccessMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelEdit() {
    setEditingProjectId(null);
    setFormData(INITIAL_PROJECT_FORM);
    setErrorMessage("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!formData.name.trim()) {
      setErrorMessage("Project name is required.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      description: formData.description.trim(),
      deadline: formData.deadline ? formData.deadline : null,
      priority: formData.priority,
    };
    if (!editingProjectId && formData.assignedTeam) {
      payload.assignedTeam = formData.assignedTeam;
    }

    setSubmitting(true);
    try {
      if (editingProjectId) {
        const res = await API.put(`/api/projects/${editingProjectId}`, payload);
        if (res.data?.success) {
          setSuccessMessage("Project updated successfully.");
          handleCancelEdit();
          await loadData();
        } else {
          setErrorMessage(res.data?.message || "Failed to update project.");
        }
      } else {
        const res = await API.post("/api/projects", payload);
        if (res.data?.success) {
          setSuccessMessage(res.data.message || "Project created successfully.");
          handleCancelEdit();
          await loadData();
        } else {
          setErrorMessage(res.data?.message || "Failed to create project.");
        }
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to save project."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignOrRequest(project, mode) {
    const teamId = selectedTeamByProject[project._id];
    if (!teamId) {
      setErrorMessage("Please select a team first.");
      return;
    }
    setAssigningId(project._id);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const endpoint =
        mode === "assign"
          ? `/api/projects/${project._id}/assign`
          : `/api/projects/${project._id}/request`;
      const res = await API.post(endpoint, { teamId });
      if (res.data?.success) {
        setSuccessMessage(res.data.message);
        await loadData();
      } else {
        setErrorMessage(res.data?.message || "Assignment request failed.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Could not assign project."
      );
    } finally {
      setAssigningId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const res = await API.delete(`/api/projects/${deleteTarget._id}`);
      if (res.data?.success) {
        setSuccessMessage(`Project "${deleteTarget.name}" deleted.`);
        setDeleteTarget(null);
        await loadData();
      } else {
        setErrorMessage(res.data?.message || "Failed to delete project.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to delete project."
      );
    } finally {
      setDeleting(false);
    }
  }

  const filteredProjects = projects.filter((p) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "Overdue") return p.isOverdue;
    return p.status === statusFilter;
  });

  return (
    <div className="min-h-screen bg-cyan-50 p-4 sm:p-6">
      <AppNav />

      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-6 shadow">
          <div>
            <h1 className="text-2xl font-bold text-blue-600">
              Project Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Create projects, browse available projects for your team, assign directly, and track progress.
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

        {/* Create / Edit Project Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white p-6 shadow space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">
              {editingProjectId ? "Edit Project" : "Create New Project"}
            </h2>
            {editingProjectId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-sm font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Project Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                name="name"
                required
                maxLength={150}
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g., Customer Portal Redesign"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Priority
                </label>
                <select
                  name="priority"
                  value={formData.priority}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Deadline
                </label>
                <input
                  type="date"
                  name="deadline"
                  value={formData.deadline}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Description
              </label>
              <textarea
                name="description"
                rows={2}
                maxLength={2000}
                value={formData.description}
                onChange={handleChange}
                placeholder="Project scope, goals, and deliverables..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            {!editingProjectId && (
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Assign to Team (Optional — sends Pending Acceptance request)
                </label>
                <select
                  name="assignedTeam"
                  value={formData.assignedTeam}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                >
                  <option value="">Leave Available for Teams</option>
                  {teams.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting
                ? editingProjectId
                  ? "Updating..."
                  : "Creating..."
                : editingProjectId
                  ? "Update Project"
                  : "Create Project"}
            </button>
            {editingProjectId && (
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

        {/* Projects List */}
        <section className="rounded-xl bg-white p-6 shadow space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-800">
              All Projects ({filteredProjects.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {[
                "all",
                "Available",
                "Pending Acceptance",
                "Active",
                "Rejected",
                "Completed",
                "Overdue",
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    statusFilter === st
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {st === "all" ? "All" : st}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-slate-500">
              Loading projects...
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-slate-500">
              No projects match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredProjects.map((project) => {
                const isCreator =
                  (project.createdBy?._id || project.createdBy) === user?.id;
                const canEditOrAssign = isManager || isCreator;
                const canSelectOrAssign =
                  project.status === "Available" || project.status === "Rejected";

                return (
                  <article
                    key={project._id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 p-5 transition hover:border-blue-300 space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/project/${project._id}`}
                            className="text-lg font-bold text-slate-900 hover:text-blue-600"
                          >
                            {project.name}
                          </Link>
                          <p className="text-xs text-slate-500">
                            Assigned Team:{" "}
                            <span className="font-medium text-slate-700">
                              {project.assignedTeam?.name || "Unassigned"}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={project.status} />
                          {project.isOverdue && <StatusBadge status="Overdue" />}
                          <PriorityBadge priority={project.priority} />
                        </div>
                      </div>

                      {project.description && (
                        <p className="text-sm text-slate-600 line-clamp-2">
                          {project.description}
                        </p>
                      )}

                      {project.status === "Rejected" &&
                        project.latestAssignment && (
                          <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                            <strong>Rejected</strong>
                            {project.latestAssignment.team?.name
                              ? ` by ${project.latestAssignment.team.name}`
                              : ""}
                            {project.latestAssignment.rejectionReason
                              ? `: "${project.latestAssignment.rejectionReason}"`
                              : " (no reason provided)"}
                          </div>
                        )}

                      {/* Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span>Progress ({project.completedTaskCount}/{project.taskCount} tasks)</span>
                          <span className="font-semibold">{project.progress}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-600 transition-all"
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                        <span>Deadline: {formatDate(project.deadline)}</span>
                        <span>Tasks: {project.taskCount}</span>
                      </div>

                      {/* Team Selection / Manager Assignment */}
                      {canSelectOrAssign && (teams.length > 0 || myTeams.length > 0) && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={selectedTeamByProject[project._id] || ""}
                              onChange={(e) =>
                                setSelectedTeamByProject((prev) => ({
                                  ...prev,
                                  [project._id]: e.target.value,
                                }))
                              }
                              className="min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500"
                            >
                              <option value="">Choose a team...</option>
                              {(canEditOrAssign ? teams : myTeams).map((t) => (
                                <option key={t._id} value={t._id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>

                            {canEditOrAssign ? (
                              <button
                                type="button"
                                disabled={assigningId === project._id}
                                onClick={() =>
                                  handleAssignOrRequest(project, "assign")
                                }
                                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                              >
                                {assigningId === project._id
                                  ? "Sending..."
                                  : "Assign to Team"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={assigningId === project._id}
                                onClick={() =>
                                  handleAssignOrRequest(project, "request")
                                }
                                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                              >
                                {assigningId === project._id
                                  ? "Requesting..."
                                  : "Select for Team"}
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Creates a Pending Acceptance request for the team.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <Link
                        to={`/project/${project._id}`}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        View Details
                      </Link>

                      {canEditOrAssign && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEditStart(project)}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(project)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Delete
                          </button>
                        </div>
                      )}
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
        title="Delete Project"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? Associated tasks will become private unassigned tasks.`}
        confirmLabel="Delete Project"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default Project;
