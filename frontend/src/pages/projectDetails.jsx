import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import API, { getStoredToken } from "../components/api";
import AppNav, { getAuthSession } from "../components/AppNav";
import { PriorityBadge, StatusBadge } from "../components/StatusBadge";
import ConfirmModal from "../components/ConfirmModal";

function formatDate(value) {
  if (!value) return "No date";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleDateString();
}

function ProjectDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, isManager } = getAuthSession();

  const [project, setProject] = useState(null);
  const [teams, setTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // New project task form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskPriority, setTaskPriority] = useState("medium");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);

  // Confirm modal for Accept / Reject assignment
  const [modalState, setModalState] = useState({
    open: false,
    type: null, // "accept" | "reject"
    assignment: null,
  });
  const [modalLoading, setModalLoading] = useState(false);

  const loadProjectDetails = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const [projRes, teamsRes] = await Promise.all([
        API.get(`/api/projects/${id}`),
        API.get("/api/teams"),
      ]);
      if (projRes.data?.success) {
        setProject(projRes.data.data);
      } else {
        setErrorMessage(projRes.data?.message || "Project not found");
      }
      if (teamsRes.data?.success) {
        setTeams(teamsRes.data.data || []);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to load project details."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!getStoredToken()) {
      navigate("/", { replace: true });
      return;
    }
    loadProjectDetails();
  }, [loadProjectDetails, navigate]);

  const assignedTeam = project?.assignedTeam;
  const teamMembers = assignedTeam?.members || [];
  const teamLeadId = assignedTeam?.teamLead?._id || assignedTeam?.teamLead;
  const isCreator =
    (project?.createdBy?._id || project?.createdBy) === user?.id;
  const isLeadOfTeam = Boolean(user?.id && teamLeadId === user.id);
  const memberRecord = teamMembers.find(
    (m) => (m.user?._id || m.user) === user?.id
  );
  const canAcceptOrReject =
    isAdmin || isLeadOfTeam || Boolean(memberRecord?.canAcceptAssignments);
  const canAssignTasks = isManager || isCreator || isLeadOfTeam;

  const pendingAssignment = (project?.assignments || []).find(
    (a) => a.status === "Pending Acceptance"
  );

  async function handleAssignTeam(e) {
    e.preventDefault();
    if (!selectedTeamId) return;
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const endpoint =
        isManager || isCreator
          ? `/api/projects/${id}/assign`
          : `/api/projects/${id}/request`;
      const res = await API.post(endpoint, { teamId: selectedTeamId });
      if (res.data?.success) {
        setSuccessMessage(res.data.message);
        setSelectedTeamId("");
        await loadProjectDetails();
      } else {
        setErrorMessage(res.data?.message || "Assignment failed.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to assign team."
      );
    }
  }

  async function handleConfirmAssignment(reason) {
    if (!modalState.assignment) return;
    setModalLoading(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const endpoint =
        modalState.type === "accept"
          ? `/api/assignments/${modalState.assignment._id}/accept`
          : `/api/assignments/${modalState.assignment._id}/reject`;
      const res = await API.post(
        endpoint,
        modalState.type === "reject" ? { reason } : {}
      );
      if (res.data?.success) {
        setSuccessMessage(res.data.message);
        setModalState({ open: false, type: null, assignment: null });
        await loadProjectDetails();
      } else {
        setErrorMessage(res.data?.message || "Action failed.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to update assignment."
      );
    } finally {
      setModalLoading(false);
    }
  }

  async function handleCreateProjectTask(e) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setCreatingTask(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const res = await API.post("/api/tasks", {
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        priority: taskPriority,
        dueDate: taskDueDate || null,
        project: id,
        team: assignedTeam?._id || null,
        assignedTo: taskAssignee || null,
        isPrivate: false,
      });
      if (res.data?.success) {
        setSuccessMessage("Project task added.");
        setTaskTitle("");
        setTaskDesc("");
        setTaskPriority("medium");
        setTaskDueDate("");
        setTaskAssignee("");
        await loadProjectDetails();
      } else {
        setErrorMessage(res.data?.message || "Failed to create task.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to create project task."
      );
    } finally {
      setCreatingTask(false);
    }
  }

  async function handleQuickTaskUpdate(taskId, updates) {
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const res = await API.put(`/api/tasks/${taskId}`, updates);
      if (res.data?.success) {
        setSuccessMessage("Task updated.");
        await loadProjectDetails();
      } else {
        setErrorMessage(res.data?.message || "Failed to update task.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to update task."
      );
    }
  }

  return (
    <div className="min-h-screen bg-cyan-50 p-4 sm:p-6">
      <AppNav />

      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/project"
            className="text-sm font-semibold text-blue-600 hover:underline"
          >
            ← Back to Projects
          </Link>
          <button
            type="button"
            onClick={loadProjectDetails}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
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

        {loading ? (
          <div className="rounded-xl bg-white p-10 text-center text-slate-500 shadow">
            Loading project details...
          </div>
        ) : !project ? (
          <div className="rounded-xl bg-white p-10 text-center text-slate-500 shadow">
            Project not found.
          </div>
        ) : (
          <>
            {/* Project Overview */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl font-bold text-blue-600">
                      {project.name}
                    </h1>
                    <StatusBadge status={project.status} />
                    {project.isOverdue && <StatusBadge status="Overdue" />}
                    <PriorityBadge priority={project.priority} />
                  </div>
                  {project.description && (
                    <p className="mt-2 text-sm text-slate-600 whitespace-pre-line">
                      {project.description}
                    </p>
                  )}
                </div>

                <div className="text-right text-xs text-slate-500">
                  <p>Deadline: {formatDate(project.deadline)}</p>
                  <p>Created by: {project.createdBy?.name || "User"}</p>
                </div>
              </div>

              {/* Progress */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span>
                    Overall Progress ({project.completedTaskCount}/
                    {project.taskCount} tasks completed)
                  </span>
                  <span className="font-bold text-slate-900">
                    {project.progress}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${project.progress}%` }}
                  />
                </div>
              </div>

              {/* Pending Acceptance Banner */}
              {pendingAssignment && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-amber-900">
                      Pending Acceptance by {assignedTeam?.name || "Team"}
                    </p>
                    <p className="text-xs text-amber-800">
                      Project tasks will become active for the team once accepted.
                    </p>
                  </div>
                  {canAcceptOrReject && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setModalState({
                            open: true,
                            type: "accept",
                            assignment: pendingAssignment,
                          })
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Accept Assignment
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setModalState({
                            open: true,
                            type: "reject",
                            assignment: pendingAssignment,
                          })
                        }
                        className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Reject Assignment
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Assign / Request Team if Available or Rejected */}
              {(project.status === "Available" ||
                project.status === "Rejected") &&
                teams.length > 0 && (
                  <form
                    onSubmit={handleAssignTeam}
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <select
                      value={selectedTeamId}
                      onChange={(e) => setSelectedTeamId(e.target.value)}
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                    >
                      <option value="">Select a team...</option>
                      {teams.map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!selectedTeamId}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {isManager || isCreator
                        ? "Assign to Team"
                        : "Request for Team"}
                    </button>
                  </form>
                )}
            </section>

            {/* Assigned Team & Members */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-800">
                  Assigned Team &amp; Members
                </h2>
                {assignedTeam && (
                  <Link
                    to={`/team/${assignedTeam._id}`}
                    className="text-sm font-medium text-blue-600 hover:underline"
                  >
                    View {assignedTeam.name} →
                  </Link>
                )}
              </div>

              {!assignedTeam ? (
                <p className="text-sm text-slate-500">
                  No team currently assigned to this project.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="font-bold text-slate-900">
                      {assignedTeam.name}
                    </span>
                    <StatusBadge status={assignedTeam.status} />
                    <span className="text-xs text-slate-500">
                      Lead: {assignedTeam.teamLead?.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                    {teamMembers.map((m) => (
                      <div
                        key={m.user?._id || m.user}
                        className="rounded-lg border border-slate-200 p-3 text-sm"
                      >
                        <div className="font-semibold text-slate-800">
                          {m.user?.name || "Member"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {m.user?.email} •{" "}
                          <span className="capitalize">{m.role}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Project Tasks */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">
                  Project Tasks ({project.tasks?.length || 0})
                </h2>
                <Link
                  to="/task"
                  className="text-sm font-medium text-blue-600 hover:underline"
                >
                  Open Task Board →
                </Link>
              </div>

              {(canAssignTasks || isManager || isCreator) && (
                <form
                  onSubmit={handleCreateProjectTask}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
                >
                  <h3 className="text-sm font-semibold text-slate-800">
                    Add Project Task
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                    <input
                      type="text"
                      required
                      placeholder="Task title"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="low">Low Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="high">High Priority</option>
                    </select>
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Description (optional)"
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <select
                      value={taskAssignee}
                      onChange={(e) => setTaskAssignee(e.target.value)}
                      disabled={!assignedTeam || project.status !== "Active"}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                    >
                      <option value="">Unassigned</option>
                      {teamMembers.map((m) => (
                        <option
                          key={m.user?._id || m.user}
                          value={m.user?._id || m.user}
                        >
                          {m.user?.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={creatingTask}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {creatingTask ? "Adding..." : "Add Task"}
                    </button>
                  </div>
                </form>
              )}

              {project.tasksHiddenUntilAccepted ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
                  This project has tasks that will become visible once the assigned team accepts the project.
                </div>
              ) : !project.tasks || project.tasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No tasks in this project yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {project.tasks.map((task) => (
                    <div
                      key={task._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {task.title}
                          </span>
                          <StatusBadge status={task.status} />
                          <PriorityBadge priority={task.priority} />
                        </div>
                        {task.description && (
                          <p className="text-xs text-slate-600">
                            {task.description}
                          </p>
                        )}
                        <p className="text-xs text-slate-500">
                          Assignee:{" "}
                          <strong>
                            {task.assignedTo?.name || "Unassigned"}
                          </strong>{" "}
                          • Progress: {task.progress ?? 0}% • Due:{" "}
                          {formatDate(task.dueDate)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {canAssignTasks && project.status === "Active" && (
                          <select
                            value={task.assignedTo?._id || ""}
                            onChange={(e) =>
                              handleQuickTaskUpdate(task._id, {
                                assignedTo: e.target.value || null,
                              })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {teamMembers.map((m) => (
                              <option
                                key={m.user?._id || m.user}
                                value={m.user?._id || m.user}
                              >
                                {m.user?.name}
                              </option>
                            ))}
                          </select>
                        )}

                        <select
                          value={task.status}
                          onChange={(e) =>
                            handleQuickTaskUpdate(task._id, {
                              status: e.target.value,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="pending">Pending</option>
                          <option value="in-progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Assignment History */}
            {project.assignments?.length > 0 && (
              <section className="rounded-xl bg-white p-6 shadow space-y-3">
                <h2 className="text-lg font-semibold text-slate-800">
                  Assignment History
                </h2>
                <div className="space-y-2">
                  {project.assignments.map((a) => (
                    <div
                      key={a._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">
                          {a.team?.name || "Team"}
                        </span>{" "}
                        •{" "}
                        {a.assignmentType === "team_request"
                          ? "Team Request"
                          : "Manager Assigned"}{" "}
                        by {a.requestedBy?.name || "User"}
                        {a.rejectionReason && (
                          <p className="mt-1 text-rose-700">
                            Rejection reason: {a.rejectionReason}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={a.status} />
                        <span className="text-slate-400">
                          {formatDate(a.updatedAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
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
            ? `Accept "${project?.name}" for team "${assignedTeam?.name}"?`
            : `Reject "${project?.name}" for team "${assignedTeam?.name}"?`
        }
        confirmLabel={modalState.type === "accept" ? "Accept" : "Reject"}
        variant={modalState.type === "accept" ? "success" : "danger"}
        showReasonInput={modalState.type === "reject"}
        reasonLabel="Rejection Reason (optional)"
        loading={modalLoading}
        onConfirm={handleConfirmAssignment}
        onCancel={() =>
          setModalState({ open: false, type: null, assignment: null })
        }
      />
    </div>
  );
}

export default ProjectDetails;
