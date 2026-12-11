import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API, { getStoredToken } from "../components/api";
import AppNav, { getAuthSession } from "../components/AppNav";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import ConfirmModal from "../components/ConfirmModal";

const INITIAL_FORM = {
  title: "",
  description: "",
  status: "pending",
  priority: "medium",
  dueDate: "",
  progress: 0,
  taskMode: "private", // "private" | "shared"
  project: "",
  team: "",
  assignedTo: "",
};

const TABS = [
  { key: "all", label: "All Visible" },
  { key: "my", label: "My Tasks" },
  { key: "team", label: "Team Tasks" },
  { key: "project", label: "Project Tasks" },
  { key: "unassigned", label: "Unassigned Tasks" },
  { key: "private", label: "Private Personal Tasks" },
];

function formatDateInput(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().split("T")[0];
}

function formatDisplayDate(value) {
  if (!value) return "No due date";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Invalid date";
  return parsed.toLocaleDateString();
}

function isTaskOverdue(task) {
  if (!task.dueDate || task.status === "completed") return false;
  return new Date(task.dueDate) < new Date();
}

function Task() {
  const navigate = useNavigate();
  const { user, isAdmin } = getAuthSession();

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [directory, setDirectory] = useState([]);

  const [formData, setFormData] = useState(INITIAL_FORM);
  const [editingTaskId, setEditingTaskId] = useState(null);

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState("all");
  const [filterProject, setFilterProject] = useState("");
  const [filterTeam, setFilterTeam] = useState("");
  const [filterAssignee, setFilterAssignee] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterPriority, setFilterPriority] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    const [tasksRes, projectsRes, teamsRes, usersRes] = await Promise.all([
      API.get("/api/tasks"),
      API.get("/api/projects"),
      API.get("/api/teams"),
      API.get("/api/users/directory"),
    ]);

    if (tasksRes.data?.success) {
      setTasks(Array.isArray(tasksRes.data.data) ? tasksRes.data.data : []);
      setErrorMessage("");
    } else {
      setErrorMessage(tasksRes.data?.message || "Failed to load tasks");
    }

    if (projectsRes.data?.success) {
      setProjects(projectsRes.data.data || []);
    }
    if (teamsRes.data?.success) {
      setTeams(teamsRes.data.data || []);
    }
    if (usersRes.data?.success) {
      setDirectory(usersRes.data.data || []);
    }
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      await loadAll();
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Unable to load tasks right now."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      navigate("/", { replace: true });
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await loadAll();
      } catch (error) {
        if (cancelled) return;
        setErrorMessage(
          error.response?.data?.message || "Unable to load tasks right now."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadAll, navigate]);

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "project" && value) {
        const proj = projects.find((p) => p._id === value);
        if (proj?.assignedTeam?._id) {
          next.team = proj.assignedTeam._id;
        }
      }
      if (name === "team") {
        next.assignedTo = "";
      }
      if (name === "status" && value === "completed") {
        next.progress = 100;
      }
      return next;
    });
  }

  function handleEditStart(task) {
    setEditingTaskId(task._id);
    const isShared = Boolean(
      !task.isPrivate || task.project || task.team || task.assignedTo
    );
    setFormData({
      title: task.title || "",
      description: task.description || "",
      status: task.status || "pending",
      priority: task.priority || "medium",
      dueDate: formatDateInput(task.dueDate),
      progress: task.progress ?? (task.status === "completed" ? 100 : 0),
      taskMode: isShared ? "shared" : "private",
      project: task.project?._id || task.project || "",
      team: task.team?._id || task.team || "",
      assignedTo: task.assignedTo?._id || task.assignedTo || "",
    });
    setErrorMessage("");
    setSuccessMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelEdit() {
    setEditingTaskId(null);
    setFormData(INITIAL_FORM);
    setErrorMessage("");
  }

  // Determine available assignees based on selected team in form
  const formAssigneeOptions = useMemo(() => {
    if (!formData.team) return directory;
    const selectedTeam = teams.find((t) => t._id === formData.team);
    if (!selectedTeam) return directory;
    return (selectedTeam.members || [])
      .map((m) => m.user)
      .filter((u) => u && u._id);
  }, [directory, formData.team, teams]);

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const trimmedTitle = formData.title.trim();
    if (!trimmedTitle) {
      setErrorMessage("Task title is required.");
      return;
    }

    const isPrivate = formData.taskMode === "private";
    const payload = {
      title: trimmedTitle,
      description: formData.description.trim(),
      status: formData.status,
      priority: formData.priority,
      dueDate: formData.dueDate ? formData.dueDate : null,
      progress: Number(formData.progress) || 0,
      isPrivate,
      project: isPrivate ? null : formData.project || null,
      team: isPrivate ? null : formData.team || null,
      assignedTo: isPrivate ? null : formData.assignedTo || null,
    };

    setSubmitting(true);
    try {
      if (editingTaskId) {
        const response = await API.put(`/api/tasks/${editingTaskId}`, payload);
        if (response.data?.success) {
          const updated = response.data.data;
          setTasks((prev) =>
            prev.map((item) => (item._id === editingTaskId ? updated : item))
          );
          setEditingTaskId(null);
          setFormData(INITIAL_FORM);
          setSuccessMessage("Task updated successfully.");
        } else {
          setErrorMessage(response.data?.message || "Failed to update task.");
        }
      } else {
        const response = await API.post("/api/tasks", payload);
        if (response.data?.success) {
          const created = response.data.data;
          setTasks((prev) => [created, ...prev]);
          setFormData(INITIAL_FORM);
          setSuccessMessage("Task created successfully.");
        } else {
          setErrorMessage(response.data?.message || "Failed to create task.");
        }
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Failed to save task. Please try again."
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
      const response = await API.delete(`/api/tasks/${deleteTarget._id}`);
      if (response.data?.success) {
        setTasks((prev) =>
          prev.filter((item) => item._id !== deleteTarget._id)
        );
        if (editingTaskId === deleteTarget._id) {
          setEditingTaskId(null);
          setFormData(INITIAL_FORM);
        }
        setDeleteTarget(null);
        setSuccessMessage("Task deleted successfully.");
      } else {
        setErrorMessage(response.data?.message || "Failed to delete task.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to delete task."
      );
    } finally {
      setDeleting(false);
    }
  }

  const tabCounts = useMemo(() => {
    const uid = user?.id;
    return {
      all: tasks.length,
      my: tasks.filter(
        (t) =>
          (t.owner?._id || t.owner) === uid ||
          (t.assignedTo?._id || t.assignedTo) === uid
      ).length,
      team: tasks.filter((t) => !t.isPrivate && Boolean(t.team)).length,
      project: tasks.filter((t) => !t.isPrivate && Boolean(t.project)).length,
      unassigned: tasks.filter(
        (t) => !t.isPrivate && !t.assignedTo && (t.project || t.team)
      ).length,
      private: tasks.filter((t) => Boolean(t.isPrivate)).length,
    };
  }, [tasks, user?.id]);

  const filteredTasks = useMemo(() => {
    const uid = user?.id;
    return tasks.filter((task) => {
      if (activeTab === "my") {
        const isMine =
          (task.owner?._id || task.owner) === uid ||
          (task.assignedTo?._id || task.assignedTo) === uid;
        if (!isMine) return false;
      } else if (activeTab === "team") {
        if (task.isPrivate || !task.team) return false;
      } else if (activeTab === "project") {
        if (task.isPrivate || !task.project) return false;
      } else if (activeTab === "unassigned") {
        if (task.isPrivate || task.assignedTo || (!task.project && !task.team))
          return false;
      } else if (activeTab === "private") {
        if (!task.isPrivate) return false;
      }

      if (filterProject && (task.project?._id || task.project) !== filterProject)
        return false;
      if (filterTeam && (task.team?._id || task.team) !== filterTeam)
        return false;
      if (filterAssignee === "unassigned") {
        if (task.assignedTo) return false;
      } else if (
        filterAssignee &&
        (task.assignedTo?._id || task.assignedTo) !== filterAssignee
      ) {
        return false;
      }
      if (filterStatus && task.status !== filterStatus) return false;
      if (filterPriority && task.priority !== filterPriority) return false;

      return true;
    });
  }, [
    activeTab,
    filterAssignee,
    filterPriority,
    filterProject,
    filterStatus,
    filterTeam,
    tasks,
    user?.id,
  ]);

  function clearFilters() {
    setFilterProject("");
    setFilterTeam("");
    setFilterAssignee("");
    setFilterStatus("");
    setFilterPriority("");
  }

  return (
    <div className="min-h-screen bg-cyan-50 p-4 sm:p-6">
      <AppNav />

      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-6 shadow">
          <div>
            <h1 className="text-2xl font-bold text-blue-600">
              {isAdmin ? "Task Management (Admin Mode)" : "Task Management"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAdmin
                ? "Verified admin session: manage private tasks, team tasks, and project tasks across all users."
                : "Manage your private personal tasks alongside shared team and project tasks."}
            </p>
          </div>
          {isAdmin && (
            <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
              Admin Mode
            </span>
          )}
        </div>

        {isAdmin && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Admin Mode Active — You are viewing and managing all users&apos;
            tasks.
          </div>
        )}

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

        {/* Create / Edit Task Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white p-6 shadow space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-800">
              {editingTaskId ? "Edit Task" : "Create New Task"}
            </h2>
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      taskMode: "private",
                      project: "",
                      team: "",
                      assignedTo: "",
                    }))
                  }
                  className={`rounded-md px-3 py-1 transition ${
                    formData.taskMode === "private"
                      ? "bg-white text-blue-600 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  Private Personal Task
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({ ...prev, taskMode: "shared" }))
                  }
                  className={`rounded-md px-3 py-1 transition ${
                    formData.taskMode === "shared"
                      ? "bg-white text-blue-600 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  Team / Project Task
                </button>
              </div>
              {editingTaskId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-sm font-medium text-slate-600 hover:text-slate-900 underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label
                htmlFor="task-title"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Title <span className="text-rose-600">*</span>
              </label>
              <input
                id="task-title"
                name="title"
                type="text"
                required
                maxLength={150}
                value={formData.title}
                onChange={handleChange}
                placeholder="Enter task title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="task-description"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="task-description"
                name="description"
                rows={2}
                maxLength={2000}
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter task details (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            {formData.taskMode === "shared" && (
              <>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Project (Optional)
                  </label>
                  <select
                    name="project"
                    value={formData.project}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  >
                    <option value="">No Project</option>
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} ({p.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Assigned Team
                  </label>
                  <select
                    name="team"
                    value={formData.team}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  >
                    <option value="">No Team</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Assign To Teammate
                  </label>
                  <select
                    name="assignedTo"
                    value={formData.assignedTo}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  >
                    <option value="">Unassigned</option>
                    {formAssigneeOptions.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="task-status"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Status
              </label>
              <select
                id="task-status"
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              >
                <option value="pending">Pending</option>
                <option value="in-progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="task-priority"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Priority
              </label>
              <select
                id="task-priority"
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
              <label
                htmlFor="task-due-date"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Due Date
              </label>
              <input
                id="task-due-date"
                name="dueDate"
                type="date"
                value={formData.dueDate}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Progress ({formData.progress}%)
              </label>
              <input
                type="range"
                name="progress"
                min={0}
                max={100}
                step={5}
                value={formData.progress}
                onChange={handleChange}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white shadow hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? editingTaskId
                  ? "Updating..."
                  : "Creating..."
                : editingTaskId
                  ? "Update Task"
                  : "Create Task"}
            </button>
            {editingTaskId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="rounded-lg border border-slate-300 px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Task Views & Filters */}
        <section className="rounded-xl bg-white p-6 shadow space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-800">
              Tasks ({filteredTasks.length})
            </h2>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {/* Separation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeTab === tab.key
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label} ({tabCounts[tab.key] || 0})
              </button>
            ))}
          </div>

          {/* Multi-criteria Filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={filterTeam}
              onChange={(e) => setFilterTeam(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              <option value="">All Teams</option>
              {teams.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              <option value="">All Assignees</option>
              <option value="unassigned">Unassigned Only</option>
              {directory.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in-progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>

            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              <option value="">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>

            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Clear Filters
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center text-slate-500">
              Loading tasks...
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-slate-500">
              No tasks match your current view or filters.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTasks.map((task) => {
                const ownerDisplay =
                  task.owner && typeof task.owner === "object"
                    ? `${task.owner.name || "Unknown"} (${task.owner.email || task.owner._id})`
                    : null;
                const overdue = isTaskOverdue(task);
                const progressValue =
                  task.progress ?? (task.status === "completed" ? 100 : 0);

                return (
                  <article
                    key={task._id}
                    className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900">
                            {task.title}
                          </h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              task.isPrivate
                                ? "bg-slate-100 text-slate-600"
                                : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {task.isPrivate ? "Private" : "Shared"}
                          </span>
                        </div>
                        {task.description && (
                          <p className="text-sm text-slate-600 whitespace-pre-line">
                            {task.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={task.status} />
                        {overdue && <StatusBadge status="Overdue" />}
                        <PriorityBadge priority={task.priority} />
                      </div>
                    </div>

                    {/* Integration metadata */}
                    {!task.isPrivate && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        {task.project && (
                          <Link
                            to={`/project/${task.project._id || task.project}`}
                            className="rounded bg-slate-100 px-2 py-1 font-medium text-blue-700 hover:underline"
                          >
                            Project: {task.project.name || "Project"}
                          </Link>
                        )}
                        {task.team && (
                          <Link
                            to={`/team/${task.team._id || task.team}`}
                            className="rounded bg-slate-100 px-2 py-1 font-medium text-slate-700 hover:underline"
                          >
                            Team: {task.team.name || "Team"}
                          </Link>
                        )}
                        <span className="rounded bg-slate-100 px-2 py-1">
                          Assignee:{" "}
                          <strong>
                            {task.assignedTo?.name || "Unassigned"}
                          </strong>
                        </span>
                      </div>
                    )}

                    {/* Progress bar */}
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{ width: `${progressValue}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-600">
                        {progressValue}%
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-4">
                        <span>Due: {formatDisplayDate(task.dueDate)}</span>
                        <span>
                          Created: {formatDisplayDate(task.createdAt)}
                        </span>
                        {isAdmin && ownerDisplay && (
                          <span className="font-medium text-amber-800">
                            Owner: {ownerDisplay}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditStart(task)}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(task)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Delete
                        </button>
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
        title="Delete Task"
        description={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete Task"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default Task;