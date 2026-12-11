import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API, { getStoredToken } from "../components/api";
import AppNav, { getAuthSession } from "../components/AppNav";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import ConfirmModal from "../components/ConfirmModal";

function formatDate(value) {
  if (!value) return "No deadline";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleDateString();
}

function Dashboard() {
  const navigate = useNavigate();
  const { user, isManager } = getAuthSession();

  const [summaryData, setSummaryData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const [modalState, setModalState] = useState({
    open: false,
    type: null, // "accept" | "reject"
    assignment: null,
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await API.get("/api/dashboard/summary");
      if (response.data?.success) {
        setSummaryData(response.data.data);
      } else {
        setErrorMessage(response.data?.message || "Failed to load dashboard");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Unable to load dashboard summary."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      navigate("/", { replace: true });
      return;
    }
    loadDashboard();
  }, [loadDashboard, navigate]);

  const checkpoint = async () => {
    try {
      const response = await API.get("/api/get");
      setSuccessMessage(`API Status: ${response.data.message}`);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || error.message);
    }
  };

  async function handleConfirmAssignment(reason) {
    if (!modalState.assignment) return;
    setActionLoading(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const id = modalState.assignment._id;
      const endpoint =
        modalState.type === "accept"
          ? `/api/assignments/${id}/accept`
          : `/api/assignments/${id}/reject`;
      const payload = modalState.type === "reject" ? { reason } : {};
      const response = await API.post(endpoint, payload);
      if (response.data?.success) {
        setSuccessMessage(response.data.message);
        setModalState({ open: false, type: null, assignment: null });
        await loadDashboard();
      } else {
        setErrorMessage(response.data?.message || "Action failed");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to process assignment request"
      );
    } finally {
      setActionLoading(false);
    }
  }

  const summary = summaryData?.summary || {
    activeProjects: 0,
    pendingTeamRequests: 0,
    teamMembers: 0,
    openTasks: 0,
    completedTasks: 0,
    overdueTasks: 0,
  };
  const pendingRequests = summaryData?.pendingRequests || [];
  const rejectedAssignments = summaryData?.rejectedAssignments || [];
  const recentProjects = summaryData?.recentProjects || [];
  const recentTasks = summaryData?.recentTasks || [];

  return (
    <div className="min-h-screen bg-cyan-50 p-4 sm:p-6">
      <AppNav />

      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-6 shadow">
          <div>
            <h1 className="text-2xl font-bold text-blue-600">
              Welcome back, {user?.name || "User"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Overview of your teams, projects, pending assignment requests, and tasks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={checkpoint}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
            >
              Check API
            </button>
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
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

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active Projects
            </p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {loading ? "—" : summary.activeProjects}
            </p>
            <Link
              to="/project"
              className="mt-2 inline-block text-xs font-medium text-blue-600 hover:underline"
            >
              View projects →
            </Link>
          </div>

          <div className="rounded-xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pending Team Requests
            </p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {loading ? "—" : summary.pendingTeamRequests}
            </p>
            <span className="mt-2 inline-block text-xs text-slate-500">
              Awaiting team acceptance
            </span>
          </div>

          <div className="rounded-xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Team Members
            </p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {loading ? "—" : summary.teamMembers}
            </p>
            <Link
              to="/team"
              className="mt-2 inline-block text-xs font-medium text-blue-600 hover:underline"
            >
              Manage teams →
            </Link>
          </div>

          <div className="rounded-xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Open Tasks
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-800">
              {loading ? "—" : summary.openTasks}
            </p>
            {summary.overdueTasks > 0 && (
              <span className="mt-2 inline-block text-xs font-semibold text-rose-600">
                {summary.overdueTasks} overdue
              </span>
            )}
          </div>

          <div className="rounded-xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Completed Tasks
            </p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {loading ? "—" : summary.completedTasks}
            </p>
            <Link
              to="/task"
              className="mt-2 inline-block text-xs font-medium text-blue-600 hover:underline"
            >
              Go to tasks →
            </Link>
          </div>
        </div>

        {/* Pending Project Assignment Requests */}
        {pendingRequests.length > 0 && (
          <section className="rounded-xl border border-amber-200 bg-white p-6 shadow space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Pending Project Assignment Requests ({pendingRequests.length})
              </h2>
              <StatusBadge status="Pending Acceptance" />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {pendingRequests.map((req) => (
                <div
                  key={req._id}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {req.project?.name || "Untitled Project"}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Team: <span className="font-medium">{req.team?.name}</span>
                      </p>
                    </div>
                    <PriorityBadge priority={req.project?.priority} />
                  </div>

                  {req.project?.description && (
                    <p className="text-sm text-slate-600 line-clamp-2">
                      {req.project.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Deadline: {formatDate(req.project?.deadline)}</span>
                    <span>
                      Type:{" "}
                      {req.assignmentType === "team_request"
                        ? "Team Request"
                        : "Manager Assigned"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setModalState({
                          open: true,
                          type: "accept",
                          assignment: req,
                        })
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setModalState({
                          open: true,
                          type: "reject",
                          assignment: req,
                        })
                      }
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Reject
                    </button>
                    {req.project?._id && (
                      <Link
                        to={`/project/${req.project._id}`}
                        className="ml-auto text-xs font-medium text-blue-600 hover:underline"
                      >
                        Project Details →
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Rejected Assignment Notifications for Managers / Creators */}
        {rejectedAssignments.length > 0 && (
          <section className="rounded-xl border border-rose-200 bg-white p-6 shadow space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-rose-800">
                Rejected Project Assignments ({rejectedAssignments.length})
              </h2>
              <StatusBadge status="Rejected" />
            </div>
            <div className="space-y-2">
              {rejectedAssignments.slice(0, 5).map((item) => (
                <div
                  key={item._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/50 p-3 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {item.project?.name || "Project"}
                    </span>{" "}
                    <span className="text-slate-600">
                      was rejected by {item.team?.name || "team"}
                    </span>
                    {item.rejectionReason && (
                      <p className="mt-1 text-xs text-rose-700">
                        Reason: {item.rejectionReason}
                      </p>
                    )}
                  </div>
                  {item.project?._id && (
                    <Link
                      to={`/project/${item.project._id}`}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Review & Reassign →
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent Projects & Tasks */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl bg-white p-6 shadow space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-800">
                Recent Projects
              </h2>
              <Link
                to="/project"
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                All Projects
              </Link>
            </div>

            {loading ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Loading projects...
              </p>
            ) : recentProjects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No projects yet.{" "}
                <Link to="/project" className="text-blue-600 hover:underline">
                  Create one
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {recentProjects.map((project) => (
                  <Link
                    key={project._id}
                    to={`/project/${project._id}`}
                    className="block rounded-lg border border-slate-200 p-3 hover:border-blue-300 transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {project.name}
                      </span>
                      <StatusBadge status={project.status} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>
                        Team: {project.assignedTeam?.name || "Unassigned"}
                      </span>
                      <span>Deadline: {formatDate(project.deadline)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl bg-white p-6 shadow space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-800">
                Recent Tasks
              </h2>
              <Link
                to="/task"
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                All Tasks
              </Link>
            </div>

            {loading ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Loading tasks...
              </p>
            ) : recentTasks.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No tasks yet.{" "}
                <Link to="/task" className="text-blue-600 hover:underline">
                  Create a task
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {recentTasks.map((task) => (
                  <div
                    key={task._id}
                    className="rounded-lg border border-slate-200 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {task.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={task.status} />
                        <PriorityBadge priority={task.priority} />
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>
                        {task.isPrivate
                          ? "Private Task"
                          : task.project?.name || task.team?.name || "Shared"}
                      </span>
                      {task.assignedTo?.name && (
                        <span>Assignee: {task.assignedTo.name}</span>
                      )}
                      <span>Due: {formatDate(task.dueDate)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {isManager && (
          <div className="rounded-xl border border-blue-200 bg-white p-4 text-xs text-slate-600 shadow-xs">
            Manager/Admin privileges active: you can directly assign projects to teams and manage tasks across projects.
          </div>
        )}
      </div>

      <ConfirmModal
        open={modalState.open}
        title={
          modalState.type === "accept"
            ? "Accept Project Assignment"
            : "Reject Project Assignment"
        }
        description={
          modalState.type === "accept"
            ? `Accept "${modalState.assignment?.project?.name}" for team "${modalState.assignment?.team?.name}"? Its tasks will immediately become visible to the team.`
            : `Reject "${modalState.assignment?.project?.name}" for team "${modalState.assignment?.team?.name}"?`
        }
        confirmLabel={
          modalState.type === "accept" ? "Accept Project" : "Reject Project"
        }
        variant={modalState.type === "accept" ? "success" : "danger"}
        showReasonInput={modalState.type === "reject"}
        reasonLabel="Rejection Reason (optional)"
        reasonPlaceholder="Explain why the team is rejecting this project..."
        loading={actionLoading}
        onConfirm={handleConfirmAssignment}
        onCancel={() =>
          setModalState({ open: false, type: null, assignment: null })
        }
      />
    </div>
  );
}

export default Dashboard;
