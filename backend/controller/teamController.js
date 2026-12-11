const Team = require("../models/team");
const { TEAM_STATUSES, TEAM_MEMBER_ROLES } = require("../models/team");
const User = require("../models/user");
const Project = require("../models/project");
const ProjectAssignment = require("../models/projectAssignment");
const Task = require("../models/task");
const {
  isManagerOrAdmin,
  isAdmin,
  isTeamLead,
  toIdString,
  isValidObjectId,
} = require("../utils/permissions");

async function normalizeMembersList(rawMembers, teamLeadId) {
  const leadIdStr = toIdString(teamLeadId);
  const memberMap = new Map();

  if (Array.isArray(rawMembers)) {
    for (const item of rawMembers) {
      const uid =
        typeof item === "string" ? item : item && (item.user || item._id || item.id);
      if (!uid || !isValidObjectId(uid)) continue;
      const uidStr = toIdString(uid);
      const role =
        item && TEAM_MEMBER_ROLES.includes(item.role) ? item.role : "member";
      const canAccept =
        uidStr === leadIdStr ||
        role === "lead" ||
        Boolean(item && item.canAcceptAssignments);

      memberMap.set(uidStr, {
        user: uid,
        role: uidStr === leadIdStr ? "lead" : role,
        canAcceptAssignments: canAccept,
        joinedAt: item && item.joinedAt ? item.joinedAt : new Date(),
      });
    }
  }

  if (!memberMap.has(leadIdStr)) {
    memberMap.set(leadIdStr, {
      user: teamLeadId,
      role: "lead",
      canAcceptAssignments: true,
      joinedAt: new Date(),
    });
  } else {
    const existing = memberMap.get(leadIdStr);
    existing.role = "lead";
    existing.canAcceptAssignments = true;
  }

  const userIds = Array.from(memberMap.keys());
  const validUsers = await User.find({ _id: { $in: userIds } }).select("_id");
  const validSet = new Set(validUsers.map((u) => toIdString(u._id)));

  return Array.from(memberMap.entries())
    .filter(([uidStr]) => validSet.has(uidStr))
    .map(([, val]) => val);
}

const getTeams = async (req, res) => {
  try {
    const teams = await Team.find()
      .populate("teamLead", "name email role profilePhotoKey")
      .populate("members.user", "name email role profilePhotoKey")
      .sort({ createdAt: -1 })
      .lean();

    const teamIds = teams.map((t) => t._id);

    const [projects, pendingAssignments, tasks] = await Promise.all([
      Project.find({ assignedTeam: { $in: teamIds } })
        .select("name status priority deadline assignedTeam")
        .lean(),
      ProjectAssignment.find({
        team: { $in: teamIds },
        status: "Pending Acceptance",
      })
        .populate("project", "name description deadline priority status")
        .lean(),
      Task.find({ team: { $in: teamIds }, isPrivate: false })
        .select("team status")
        .lean(),
    ]);

    const enrichedTeams = teams.map((team) => {
      const tid = toIdString(team._id);
      const teamProjects = projects.filter(
        (p) => toIdString(p.assignedTeam) === tid
      );
      const teamPending = pendingAssignments.filter(
        (a) => toIdString(a.team) === tid
      );
      const teamTasks = tasks.filter((t) => toIdString(t.team) === tid);

      return {
        ...team,
        memberCount: Array.isArray(team.members) ? team.members.length : 0,
        assignedProjects: teamProjects,
        pendingAssignments: teamPending,
        pendingAssignmentsCount: teamPending.length,
        taskCount: teamTasks.length,
      };
    });

    return res.status(200).json({
      success: true,
      count: enrichedTeams.length,
      data: enrichedTeams,
    });
  } catch (error) {
    console.error("getTeams error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch teams",
    });
  }
};

const getTeamById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid team ID",
      });
    }

    const team = await Team.findById(id)
      .populate("teamLead", "name email role profilePhotoKey")
      .populate("members.user", "name email role profilePhotoKey")
      .populate("createdBy", "name email role")
      .lean();

    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    const [assignedProjects, assignments, teamTasks] = await Promise.all([
      Project.find({ assignedTeam: id })
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 })
        .lean(),
      ProjectAssignment.find({ team: id })
        .populate("project", "name description deadline priority status")
        .populate("requestedBy", "name email")
        .populate("respondedBy", "name email")
        .sort({ createdAt: -1 })
        .lean(),
      Task.find({ team: id, isPrivate: false })
        .populate("project", "name status")
        .populate("assignedTo", "name email role")
        .populate("owner", "name email")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const membersWithTasks = (team.members || []).map((member) => {
      const uid = toIdString(member.user?._id || member.user);
      const assignedTasks = teamTasks.filter(
        (t) => toIdString(t.assignedTo?._id || t.assignedTo) === uid
      );
      return {
        ...member,
        assignedTasks,
        assignedTaskCount: assignedTasks.length,
      };
    });

    const pendingAssignments = assignments.filter(
      (a) => a.status === "Pending Acceptance"
    );

    return res.status(200).json({
      success: true,
      data: {
        ...team,
        memberCount: membersWithTasks.length,
        members: membersWithTasks,
        assignedProjects,
        assignments,
        pendingAssignments,
        teamTasks,
      },
    });
  } catch (error) {
    console.error("getTeamById error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch team details",
    });
  }
};

const createTeam = async (req, res) => {
  try {
    const { name, description = "", status = "active", teamLead, members } =
      req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Team name is required",
      });
    }

    if (!TEAM_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${TEAM_STATUSES.join(", ")}`,
      });
    }

    const existing = await Team.findOne({
      name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A team with this name already exists",
      });
    }

    let resolvedLeadId = req.user.id;
    if (teamLead && isValidObjectId(teamLead)) {
      const leadUser = await User.findById(teamLead).select("_id");
      if (!leadUser) {
        return res.status(404).json({
          success: false,
          message: "Selected team lead user not found",
        });
      }
      resolvedLeadId = leadUser._id;
    }

    const normalizedMembers = await normalizeMembersList(members, resolvedLeadId);

    const team = await Team.create({
      name: name.trim(),
      description: typeof description === "string" ? description.trim() : "",
      status,
      teamLead: resolvedLeadId,
      members: normalizedMembers,
      createdBy: req.user.id,
    });

    const populated = await Team.findById(team._id)
      .populate("teamLead", "name email role profilePhotoKey")
      .populate("members.user", "name email role profilePhotoKey")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Team created successfully",
      data: {
        ...populated,
        memberCount: populated.members.length,
        assignedProjects: [],
        pendingAssignments: [],
        pendingAssignmentsCount: 0,
        taskCount: 0,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A team with this name already exists",
      });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    console.error("createTeam error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to create team",
    });
  }
};

const updateTeam = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid team ID",
      });
    }

    const team = await Team.findById(id);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    if (!isManagerOrAdmin(req.user) && !isTeamLead(team, req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "Only the team lead or an admin/manager can edit this team",
      });
    }

    const { name, description, status, teamLead, members } = req.body || {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Team name cannot be empty",
        });
      }
      const duplicate = await Team.findOne({
        _id: { $ne: id },
        name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "Another team with this name already exists",
        });
      }
      team.name = name.trim();
    }

    if (description !== undefined) {
      team.description = typeof description === "string" ? description.trim() : "";
    }

    if (status !== undefined) {
      if (!TEAM_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${TEAM_STATUSES.join(", ")}`,
        });
      }
      team.status = status;
    }

    if (teamLead !== undefined) {
      if (!isValidObjectId(teamLead)) {
        return res.status(400).json({
          success: false,
          message: "Invalid team lead ID",
        });
      }
      const leadUser = await User.findById(teamLead).select("_id");
      if (!leadUser) {
        return res.status(404).json({
          success: false,
          message: "Selected team lead user not found",
        });
      }
      team.teamLead = leadUser._id;
    }

    if (members !== undefined) {
      team.members = await normalizeMembersList(members, team.teamLead);
    } else {
      team.members = await normalizeMembersList(team.members, team.teamLead);
    }

    await team.save();

    const populated = await Team.findById(team._id)
      .populate("teamLead", "name email role profilePhotoKey")
      .populate("members.user", "name email role profilePhotoKey")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Team updated successfully",
      data: populated,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    console.error("updateTeam error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to update team",
    });
  }
};

const addTeamMember = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, role = "member", canAcceptAssignments = false } = req.body || {};

    if (!isValidObjectId(id) || !isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid team or user ID",
      });
    }

    const team = await Team.findById(id);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    if (!isManagerOrAdmin(req.user) && !isTeamLead(team, req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "Only the team lead or an admin/manager can add members",
      });
    }

    const user = await User.findById(userId).select("_id name email");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const alreadyMember = team.members.some(
      (m) => toIdString(m.user) === toIdString(userId)
    );
    if (alreadyMember) {
      return res.status(409).json({
        success: false,
        message: "User is already a member of this team",
      });
    }

    const safeRole = TEAM_MEMBER_ROLES.includes(role) ? role : "member";
    team.members.push({
      user: user._id,
      role: safeRole,
      canAcceptAssignments: safeRole === "lead" || Boolean(canAcceptAssignments),
      joinedAt: new Date(),
    });

    await team.save();

    const populated = await Team.findById(team._id)
      .populate("teamLead", "name email role profilePhotoKey")
      .populate("members.user", "name email role profilePhotoKey")
      .lean();

    return res.status(200).json({
      success: true,
      message: `${user.name} added to team`,
      data: populated,
    });
  } catch (error) {
    console.error("addTeamMember error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to add team member",
    });
  }
};

const removeTeamMember = async (req, res) => {
  try {
    const { id, userId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid team or user ID",
      });
    }

    const team = await Team.findById(id);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    if (!isManagerOrAdmin(req.user) && !isTeamLead(team, req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "Only the team lead or an admin/manager can remove members",
      });
    }

    if (toIdString(team.teamLead) === toIdString(userId)) {
      return res.status(400).json({
        success: false,
        message: "Cannot remove the team lead. Reassign the team lead first.",
      });
    }

    const beforeCount = team.members.length;
    team.members = team.members.filter(
      (m) => toIdString(m.user) !== toIdString(userId)
    );

    if (team.members.length === beforeCount) {
      return res.status(404).json({
        success: false,
        message: "Member not found in this team",
      });
    }

    await team.save();

    // Clear assignedTo for tasks on this team assigned to the removed member
    await Task.updateMany(
      { team: id, assignedTo: userId },
      { $set: { assignedTo: null } }
    );

    const populated = await Team.findById(team._id)
      .populate("teamLead", "name email role profilePhotoKey")
      .populate("members.user", "name email role profilePhotoKey")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Member removed from team",
      data: populated,
    });
  } catch (error) {
    console.error("removeTeamMember error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to remove team member",
    });
  }
};

const deleteTeam = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid team ID",
      });
    }

    const team = await Team.findById(id);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Team not found",
      });
    }

    if (!isAdmin(req.user) && !isTeamLead(team, req.user.id)) {
      return res.status(403).json({
        success: false,
        message: "Only the team lead or an admin can delete this team",
      });
    }

    const activeProjects = await Project.countDocuments({
      assignedTeam: id,
      status: { $in: ["Active", "Pending Acceptance"] },
    });
    if (activeProjects > 0) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot delete a team with active or pending acceptance projects",
      });
    }

    await Promise.all([
      Project.updateMany({ assignedTeam: id }, { $set: { assignedTeam: null } }),
      ProjectAssignment.deleteMany({ team: id }),
      Task.updateMany({ team: id }, { $set: { team: null, assignedTo: null } }),
      Team.findByIdAndDelete(id),
    ]);

    return res.status(200).json({
      success: true,
      message: "Team deleted successfully",
    });
  } catch (error) {
    console.error("deleteTeam error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to delete team",
    });
  }
};

module.exports = {
  getTeams,
  getTeamById,
  createTeam,
  updateTeam,
  addTeamMember,
  removeTeamMember,
  deleteTeam,
};
