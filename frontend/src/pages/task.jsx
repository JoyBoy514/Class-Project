import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import API from "../components/formschema/api";

const INITIAL_FORM = {
  title: "",
  description: "",
  status: "pending",
  priority: "medium",
  dueDate: "",
};

const STATUS_BADGE_STYLES = {
  pending: "bg-slate-100 text-slate-700 border-slate-300",
  "in-progress": "bg-blue-100 text-blue-700 border-blue-300",
  completed: "bg-emerald-100 text-emerald-700 border-emerald-300",
};

const PRIORITY_BADGE_STYLES = {
  low: "bg-cyan-100 text-cyan-800 border-cyan-300",
  medium: "bg-amber-100 text-amber-800 border-amber-300",
  high: "bg-rose-100 text-rose-700 border-rose-300",
};

function getJwtRole() {
  const token = localStorage.getItem("token");
  if (!token) return null;
  try {
    const decoded = jwtDecode(token);
    return decoded?.role || null;
  } catch {
    return null;
  }
}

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

function Task() {
  const navigate = useNavigate();

  const [tasks, setTasks] = useState([]);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [isAdmin, setIsAdmin] = useState(() => getJwtRole() === "admin");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadTasks = useCallback(async () => {
    const response = await API.get("/api/tasks");
    if (response.data?.success) {
      setTasks(Array.isArray(response.data.data) ? response.data.data : []);
      if (typeof response.data.isAdmin === "boolean") {
        setIsAdmin(response.data.isAdmin);
      }
      setErrorMessage("");
    } else {
      setErrorMessage(response.data?.message || "Failed to load tasks");
    }
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      await loadTasks();
    } catch (error) {
      const status = error.response?.status;
      setErrorMessage(
        error.response?.data?.message || "Unable to load tasks right now."
      );
      if (status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/", { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/", { replace: true });
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await loadTasks();
      } catch (error) {
        if (cancelled) return;
        const status = error.response?.status;
        setErrorMessage(
          error.response?.data?.message || "Unable to load tasks right now."
        );
        if (status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/", { replace: true });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadTasks, navigate]);

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  function handleEditStart(task) {
    setEditingTaskId(task._id);
    setFormData({
      title: task.title || "",
      description: task.description || "",
      status: task.status || "pending",
      priority: task.priority || "medium",
      dueDate: formatDateInput(task.dueDate),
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

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const trimmedTitle = formData.title.trim();
    if (!trimmedTitle) {
      setErrorMessage("Task title is required.");
      return;
    }

    // Never send owner or userId from the client; backend derives ownership from JWT.
    const payload = {
      title: trimmedTitle,
      description: formData.description.trim(),
      status: formData.status,
      priority: formData.priority,
      dueDate: formData.dueDate ? formData.dueDate : null,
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
        error.response?.data?.message || "Failed to save task. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(taskId) {
    setErrorMessage("");
    setSuccessMessage("");
    setDeletingId(taskId);

    try {
      const response = await API.delete(`/api/tasks/${taskId}`);
      if (response.data?.success) {
        setTasks((prev) => prev.filter((item) => item._id !== taskId));
        if (editingTaskId === taskId) {
          setEditingTaskId(null);
          setFormData(INITIAL_FORM);
        }
        setSuccessMessage("Task deleted successfully.");
      } else {
        setErrorMessage(response.data?.message || "Failed to delete task.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to delete task."
      );
    } finally {
      setDeletingId(null);
    }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/", { replace: true });
  }

  return (
    <div className="min-h-screen bg-cyan-50 p-6">
      <nav className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-4 shadow">
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/dashboard" className="text-slate-700 hover:text-blue-600">
            Dashboard
          </Link>
          <Link to="/project" className="text-slate-700 hover:text-blue-600">
            Project
          </Link>
          <Link to="/task" className="font-semibold text-blue-600">
            Task
          </Link>
          <Link to="/client" className="text-slate-700 hover:text-blue-600">
            Client
          </Link>
          <Link to="/calendar" className="text-slate-700 hover:text-blue-600">
            Calendar
          </Link>
          <Link to="/team" className="text-slate-700 hover:text-blue-600">
            Team
          </Link>
          <Link to="/settings" className="text-slate-700 hover:text-blue-600">
            Settings
          </Link>
          {isAdmin && (
            <Link
              to="/admin/dashboard"
              className="font-semibold text-amber-700 hover:underline"
            >
              Admin Panel
            </Link>
          )}
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Logout
        </button>
      </nav>

      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-6 shadow">
          <div>
            <h1 className="text-2xl font-bold text-blue-600">
              {isAdmin ? "Task Management (Admin Mode)" : "My Private Tasks"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAdmin
                ? "Verified admin session: you can view, update, and delete tasks across all users."
                : "Your tasks are private and accessible only with your authenticated session."}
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
            Admin Mode Active — You are viewing and managing all users&apos; tasks.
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

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white p-6 shadow space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">
              {editingTaskId ? "Edit Task" : "Create New Task"}
            </h2>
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
                rows={3}
                maxLength={2000}
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter task details (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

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

        <section className="rounded-xl bg-white p-6 shadow">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-800">
              {isAdmin ? "All Users' Tasks" : "Your Tasks"} ({tasks.length})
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

          {loading ? (
            <div className="py-10 text-center text-slate-500">
              Loading tasks...
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-slate-500">
              No tasks found. Create your first task above.
            </div>
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => {
                const ownerDisplay =
                  task.owner && typeof task.owner === "object"
                    ? `${task.owner.name || "Unknown"} (${task.owner.email || task.owner._id})`
                    : null;

                return (
                  <article
                    key={task._id}
                    className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-base font-semibold text-slate-900">
                          {task.title}
                        </h3>
                        {task.description && (
                          <p className="text-sm text-slate-600 whitespace-pre-line">
                            {task.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                            STATUS_BADGE_STYLES[task.status] ||
                            "bg-slate-100 text-slate-700 border-slate-300"
                          }`}
                        >
                          {task.status}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                            PRIORITY_BADGE_STYLES[task.priority] ||
                            "bg-slate-100 text-slate-700 border-slate-300"
                          }`}
                        >
                          {task.priority} priority
                        </span>
                      </div>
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
                          disabled={deletingId === task._id}
                          onClick={() => handleDelete(task._id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {deletingId === task._id ? "Deleting..." : "Delete"}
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
    </div>
  );
}

export default Task;