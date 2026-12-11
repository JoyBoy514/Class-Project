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

function getInitials(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function TeamDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, isManager } = getAuthSession();

  const [team, setTeam] = useState(null);
  const [directory, setDirectory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Add member state
  const [newMemberId, setNewMemberId] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("member");
  const [newMemberCanAccept, setNewMemberCanAccept] = useState(false);
  const [addingMember, setAddingMember] = useState(false);

  // Confirm modal state
  const [modalState, setModalState] = useState({
    open: false,
    type: null, // "accept" | "reject" | "removeMember"
    payload: null,
  });
  const [modalLoading, setModalLoading] = useState(false);

  const loadTeamDetails = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const [teamRes, usersRes] = await Promise.all([
        API.get(`/api/teams/${id}`),
        API.get("/api/users/directory"),
      ]);
      if (teamRes.data?.success) {
        setTeam(teamRes.data.data);
      } else {
        setErrorMessage(teamRes.data?.message || "Team not found");
      }
      if (usersRes.data?.success) {
        setDirectory(usersRes.data.data || []);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to load team details."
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
    loadTeamDetails();
  }, [loadTeamDetails, navigate]);

  const leadId = team?.teamLead?._id || team?.teamLead;
  const isLead = Boolean(user?.id && leadId === user.id);
  const canManageTeam = isManager || isLead;
  const currentMemberRecord = (team?.members || []).find(
    (m) => (m.user?._id || m.user) === user?.id
  );
  const canAcceptOrReject =
    isAdmin || isLead || Boolean(currentMemberRecord?.canAcceptAssignments);

  const existingMemberIds = new Set(
    (team?.members || []).map((m) => m.user?._id || m.user)
  );
  const availableUsers = directory.filter((u) => !existingMemberIds.has(u._id));

  async function handleAddMember(e) {
    e.preventDefault();
    if (!newMemberId) return;
    setAddingMember(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const res = await API.post(`/api/teams/${id}/members`, {
        userId: newMemberId,
        role: newMemberRole,
        canAcceptAssignments: newMemberCanAccept,
      });
      if (res.data?.success) {
        setSuccessMessage(res.data.message);
        setNewMemberId("");
        setNewMemberRole("member");
        setNewMemberCanAccept(false);
        await loadTeamDetails();
      } else {
        setErrorMessage(res.data?.message || "Failed to add teammate.");
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to add teammate."
      );
    } finally {
      setAddingMember(false);
    }
  }

  async function handleConfirmModal(reason) {
    if (!modalState.payload) return;
    setModalLoading(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      if (
        modalState.type === "accept" ||
        modalState.type === "reject"
      ) {
        const endpoint =
          modalState.type === "accept"
            ? `/api/assignments/${modalState.payload._id}/accept`
            : `/api/assignments/${modalState.payload._id}/reject`;
        const res = await API.post(
          endpoint,
          modalState.type === "reject" ? { reason } : {}
        );
        if (res.data?.success) {
          setSuccessMessage(res.data.message);
          setModalState({ open: false, type: null, payload: null });
          await loadTeamDetails();
        } else {
          setErrorMessage(res.data?.message || "Action failed.");
        }
      } else if (modalState.type === "removeMember") {
        const uid = modalState.payload.user?._id || modalState.payload.user;
        const res = await API.delete(`/api/teams/${id}/members/${uid}`);
        if (res.data?.success) {
          setSuccessMessage(res.data.message);
          setModalState({ open: false, type: null, payload: null });
          await loadTeamDetails();
        } else {
          setErrorMessage(res.data?.message || "Failed to remove member.");
        }
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Action could not be completed."
      );
    } finally {
      setModalLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-cyan-50 p-4 sm:p-6">
      <AppNav />

      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/team"
            className="text-sm font-semibold text-blue-600 hover:underline"
          >
            ← Back to Teams
          </Link>
          <button
            type="button"
            onClick={loadTeamDetails}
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
            Loading team details...
          </div>
        ) : !team ? (
          <div className="rounded-xl bg-white p-10 text-center text-slate-500 shadow">
            Team not found.
          </div>
        ) : (
          <>
            {/* Team Header */}
            <section className="rounded-xl bg-white p-6 shadow space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-bold text-blue-600">
                      {team.name}
                    </h1>
                    <StatusBadge status={team.status} />
                  </div>
                  {team.description && (
                    <p className="mt-2 text-sm text-slate-600 whitespace-pre-line">
                      {team.description}
                    </p>
                  )}
                </div>

                <Link
                  to="/project"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Browse Available Projects
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-6 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  Team Lead:{" "}
                  <strong className="text-slate-800">
                    {team.teamLead?.name} ({team.teamLead?.email})
                  </strong>
                </span>
                <span>Members: {team.memberCount}</span>
                <span>Assigned Projects: {team.assignedProjects?.length || 0}</span>
                <span>Team Tasks: {team.teamTasks?.length || 0}</span>
                <span>Created: {formatDate(team.createdAt)}</span>
              </div>
            </section>

            {/* Pending Assignment Requests */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-800">
                  Pending Project Assignments / Requests (
                  {team.pendingAssignments?.length || 0})
                </h2>
                {!canAcceptOrReject &&
                  (team.pendingAssignments?.length || 0) > 0 && (
                    <span className="text-xs text-slate-500">
                      Only the Team Lead or permitted members can accept/reject.
                    </span>
                  )}
              </div>

              {!team.pendingAssignments || team.pendingAssignments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No pending project assignment requests for this team.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {team.pendingAssignments.map((req) => (
                    <div
                      key={req._id}
                      className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900">
                            {req.project?.name || "Project"}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {req.assignmentType === "team_request"
                              ? "Requested by team"
                              : "Assigned by manager"}{" "}
                            • Requested by {req.requestedBy?.name || "User"}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={req.status} />
                          <PriorityBadge priority={req.project?.priority} />
                        </div>
                      </div>

                      {req.project?.description && (
                        <p className="text-sm text-slate-600">
                          {req.project.description}
                        </p>
                      )}

                      <div className="text-xs text-slate-500">
                        Deadline: {formatDate(req.project?.deadline)}
                      </div>

                      {canAcceptOrReject && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({
                                open: true,
                                type: "accept",
                                payload: req,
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
                                payload: req,
                              })
                            }
                            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Team Members & Assigned Tasks */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <h2 className="text-lg font-semibold text-slate-800">
                Team Members ({team.members?.length || 0})
              </h2>

              {canManageTeam && availableUsers.length > 0 && (
                <form
                  onSubmit={handleAddMember}
                  className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="min-w-[200px] flex-1">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Add Teammate
                    </label>
                    <select
                      value={newMemberId}
                      onChange={(e) => setNewMemberId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                    >
                      <option value="">Select a user...</option>
                      {availableUsers.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Team Role
                    </label>
                    <select
                      value={newMemberRole}
                      onChange={(e) => setNewMemberRole(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500"
                    >
                      <option value="member">Member</option>
                      <option value="lead">Co-Lead</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2 pb-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={newMemberCanAccept}
                      onChange={(e) => setNewMemberCanAccept(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Can Accept Projects
                  </label>

                  <button
                    type="submit"
                    disabled={!newMemberId || addingMember}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {addingMember ? "Adding..." : "Add Member"}
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {(team.members || []).map((member) => {
                  const mUser = member.user || {};
                  const isThisLead = (mUser._id || member.user) === leadId;
                  return (
                    <div
                      key={mUser._id || member.user}
                      className="rounded-xl border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                            {getInitials(mUser.name)}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">
                                {mUser.name || "Unknown"}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                                {isThisLead ? "Team Lead" : member.role}
                              </span>
                              {member.canAcceptAssignments && !isThisLead && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                  Can Accept
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {mUser.email}
                            </p>
                          </div>
                        </div>

                        {canManageTeam && !isThisLead && (
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({
                                open: true,
                                type: "removeMember",
                                payload: member,
                              })
                            }
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-2">
                        <p className="text-xs font-semibold text-slate-600 mb-1.5">
                          Assigned Tasks ({member.assignedTaskCount || 0})
                        </p>
                        {member.assignedTasks?.length > 0 ? (
                          <ul className="space-y-1">
                            {member.assignedTasks.map((t) => (
                              <li
                                key={t._id}
                                className="flex items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1 text-xs"
                              >
                                <span className="truncate font-medium text-slate-800">
                                  {t.title}
                                </span>
                                <StatusBadge status={t.status} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-400">
                            No tasks assigned yet.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Assigned Projects */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <h2 className="text-lg font-semibold text-slate-800">
                Assigned Projects ({team.assignedProjects?.length || 0})
              </h2>

              {!team.assignedProjects || team.assignedProjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No projects assigned to this team yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {team.assignedProjects.map((project) => (
                    <Link
                      key={project._id}
                      to={`/project/${project._id}`}
                      className="block rounded-xl border border-slate-200 p-4 hover:border-blue-300 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {project.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={project.status} />
                          <PriorityBadge priority={project.priority} />
                        </div>
                      </div>
                      {project.description && (
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                          {project.description}
                        </p>
                      )}
                      <p className="mt-2 text-xs text-slate-500">
                        Deadline: {formatDate(project.deadline)}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Team Tasks */}
            <section className="rounded-xl bg-white p-6 shadow space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">
                  Team Tasks ({team.teamTasks?.length || 0})
                </h2>
                <Link
                  to="/task"
                  className="text-sm font-medium text-blue-600 hover:underline"
                >
                  Manage in Task Page →
                </Link>
              </div>

              {!team.teamTasks || team.teamTasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No team tasks yet. Accept a project or create a team task on the Task page.
                </div>
              ) : (
                <div className="space-y-3">
                  {team.teamTasks.map((task) => (
                    <div
                      key={task._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          Project: {task.project?.name || "Team-only"} • Assignee:{" "}
                          {task.assignedTo?.name || "Unassigned"} • Due:{" "}
                          {formatDate(task.dueDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={task.status} />
                        <PriorityBadge priority={task.priority} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <ConfirmModal
        open={modalState.open}
        title={
          modalState.type === "accept"
            ? "Accept Project Assignment"
            : modalState.type === "reject"
              ? "Reject Project Assignment"
              : "Remove Team Member"
        }
        description={
          modalState.type === "accept"
            ? `Accept "${modalState.payload?.project?.name}"? The project will become Active and its tasks will be visible to the team.`
            : modalState.type === "reject"
              ? `Reject "${modalState.payload?.project?.name}"?`
              : `Remove "${modalState.payload?.user?.name}" from "${team?.name}"? Any tasks assigned to them in this team will become unassigned.`
        }
        confirmLabel={
          modalState.type === "accept"
            ? "Accept"
            : modalState.type === "reject"
              ? "Reject"
              : "Remove Member"
        }
        variant={modalState.type === "accept" ? "success" : "danger"}
        showReasonInput={modalState.type === "reject"}
        reasonLabel="Rejection Reason (optional)"
        reasonPlaceholder="Explain why this assignment is being rejected..."
        loading={modalLoading}
        onConfirm={handleConfirmModal}
        onCancel={() =>
          setModalState({ open: false, type: null, payload: null })
        }
      />
    </div>
  );
}

export default TeamDetails;
