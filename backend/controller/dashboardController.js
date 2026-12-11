const Project = require("../models/project");
const Team = require("../models/team");
const ProjectAssignment = require("../models/projectAssignment");
const Task = require("../models/task");
const { isAdmin, toIdString } = require("../utils/permissions");

const getDashboardSummary = async (req, res) => {
  try {
    const uid = toIdString(req.user.id);
    const admin = isAdmin(req.user);

    const [teams, projects, assignments, tasks] = await Promise.all([
      Team.find()
        .populate("teamLead", "name email")
        .populate("members.user", "name email")
        .lean(),
      Project.find()
        .populate("assignedTeam", "name status")
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 })
        .lean(),
      ProjectAssignment.find()
        .populate("project", "name description deadline priority status")
        .populate("team", "name status teamLead members")
        .populate("requestedBy", "name email")
        .populate("respondedBy", "name email")
        .sort({ createdAt: -1 })
        .lean(),
      Task.find(
        admin
          ? {}
          : {
              $or: [
                { owner: req.user.id },
                { isPrivate: false, assignedTo: req.user.id },
                { isPrivate: false },
              ],
            }
      )
        .populate("project", "name status")
        .populate("team", "name")
        .populate("assignedTo", "name email")
        .lean(),
    ]);

    const userTeams = admin
      ? teams
      : teams.filter(
          (t) =>
            toIdString(t.teamLead?._id || t.teamLead) === uid ||
            (t.members || []).some(
              (m) => toIdString(m.user?._id || m.user) === uid
            )
        );
    const userTeamIds = new Set(userTeams.map((t) => toIdString(t._id)));

    const visibleTasks = admin
      ? tasks
      : tasks.filter((t) => {
          if (toIdString(t.owner) === uid) return true;
          if (t.isPrivate) return false;
          if (toIdString(t.assignedTo?._id || t.assignedTo) === uid) return true;
          if (t.team && userTeamIds.has(toIdString(t.team._id || t.team))) {
            if (
              t.project &&
              !["Active", "Completed"].includes(t.project.status)
            ) {
              return false;
            }
            return true;
          }
          return false;
        });

    const uniqueMemberIds = new Set();
    for (const t of userTeams) {
      for (const m of t.members || []) {
        uniqueMemberIds.add(toIdString(m.user?._id || m.user));
      }
    }

    const now = new Date();
    const activeProjects = projects.filter((p) => p.status === "Active");
    const pendingRequests = assignments.filter(
      (a) =>
        a.status === "Pending Acceptance" &&
        (admin || userTeamIds.has(toIdString(a.team?._id || a.team)))
    );
    const rejectedAssignments = assignments.filter(
      (a) =>
        a.status === "Rejected" &&
        (admin ||
          toIdString(a.requestedBy?._id || a.requestedBy) === uid ||
          projects.some(
            (p) =>
              toIdString(p._id) === toIdString(a.project?._id || a.project) &&
              toIdString(p.createdBy?._id || p.createdBy) === uid
          ))
    );

    const openTasks = visibleTasks.filter((t) => t.status !== "completed");
    const completedTasks = visibleTasks.filter((t) => t.status === "completed");
    const overdueTasks = visibleTasks.filter(
      (t) =>
        t.status !== "completed" &&
        t.dueDate &&
        new Date(t.dueDate) < now
    );

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          activeProjects: activeProjects.length,
          totalProjects: projects.length,
          pendingTeamRequests: pendingRequests.length,
          teamMembers: uniqueMemberIds.size,
          totalTeams: teams.length,
          openTasks: openTasks.length,
          completedTasks: completedTasks.length,
          overdueTasks: overdueTasks.length,
        },
        pendingRequests,
        rejectedAssignments,
        recentProjects: projects.slice(0, 5),
        recentTasks: visibleTasks.slice(0, 6),
      },
    });
  } catch (error) {
    console.error("getDashboardSummary error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load dashboard summary",
    });
  }
};

module.exports = { getDashboardSummary };
