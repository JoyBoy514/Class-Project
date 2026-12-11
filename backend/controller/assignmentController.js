const ProjectAssignment = require("../models/projectAssignment");
const Project = require("../models/project");
const Team = require("../models/team");
const Task = require("../models/task");
const {
  canAcceptOrRejectAssignment,
  isValidObjectId,
} = require("../utils/permissions");

const getAssignments = async (req, res) => {
  try {
    const { teamId, projectId, status } = req.query;
    const filter = {};
    if (teamId && isValidObjectId(teamId)) filter.team = teamId;
    if (projectId && isValidObjectId(projectId)) filter.project = projectId;
    if (status) filter.status = status;

    const assignments = await ProjectAssignment.find(filter)
      .populate("project", "name description deadline priority status")
      .populate({
        path: "team",
        select: "name status teamLead members",
        populate: { path: "teamLead", select: "name email" },
      })
      .populate("requestedBy", "name email")
      .populate("respondedBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: assignments.length,
      data: assignments,
    });
  } catch (error) {
    console.error("getAssignments error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch project assignments",
    });
  }
};

const acceptAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID",
      });
    }

    const assignment = await ProjectAssignment.findById(id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment request not found",
      });
    }

    if (assignment.status !== "Pending Acceptance") {
      return res.status(400).json({
        success: false,
        message: `Assignment is already ${assignment.status}`,
      });
    }

    const team = await Team.findById(assignment.team);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Assigned team not found",
      });
    }

    if (!canAcceptOrRejectAssignment(team, req.user)) {
      return res.status(403).json({
        success: false,
        message:
          "Only the team lead, permitted team members, or an admin can accept this assignment",
      });
    }

    assignment.status = "Active";
    assignment.respondedBy = req.user.id;
    assignment.respondedAt = new Date();
    assignment.rejectionReason = "";
    await assignment.save();

    await Promise.all([
      Project.findByIdAndUpdate(assignment.project, {
        $set: { status: "Active", assignedTeam: assignment.team },
      }),
      Task.updateMany(
        { project: assignment.project },
        { $set: { team: assignment.team, isPrivate: false } }
      ),
    ]);

    const populated = await ProjectAssignment.findById(assignment._id)
      .populate("project", "name description deadline priority status")
      .populate("team", "name status")
      .populate("requestedBy", "name email")
      .populate("respondedBy", "name email")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Project assignment accepted and activated",
      data: populated,
    });
  } catch (error) {
    console.error("acceptAssignment error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to accept assignment",
    });
  }
};

const rejectAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason = "" } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment ID",
      });
    }

    const assignment = await ProjectAssignment.findById(id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment request not found",
      });
    }

    if (assignment.status !== "Pending Acceptance") {
      return res.status(400).json({
        success: false,
        message: `Assignment is already ${assignment.status}`,
      });
    }

    const team = await Team.findById(assignment.team);
    if (!team) {
      return res.status(404).json({
        success: false,
        message: "Assigned team not found",
      });
    }

    if (!canAcceptOrRejectAssignment(team, req.user)) {
      return res.status(403).json({
        success: false,
        message:
          "Only the team lead, permitted team members, or an admin can reject this assignment",
      });
    }

    const trimmedReason = typeof reason === "string" ? reason.trim() : "";

    assignment.status = "Rejected";
    assignment.rejectionReason = trimmedReason;
    assignment.respondedBy = req.user.id;
    assignment.respondedAt = new Date();
    await assignment.save();

    await Project.findByIdAndUpdate(assignment.project, {
      $set: { status: "Rejected", assignedTeam: null },
    });

    const populated = await ProjectAssignment.findById(assignment._id)
      .populate("project", "name description deadline priority status")
      .populate("team", "name status")
      .populate("requestedBy", "name email")
      .populate("respondedBy", "name email")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Project assignment rejected",
      data: populated,
    });
  } catch (error) {
    console.error("rejectAssignment error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to reject assignment",
    });
  }
};

module.exports = {
  getAssignments,
  acceptAssignment,
  rejectAssignment,
};
