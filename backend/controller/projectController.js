const Project = require("../models/project");
const { PROJECT_STATUSES, PROJECT_PRIORITIES } = require("../models/project");
const Team = require("../models/team");
const ProjectAssignment = require("../models/projectAssignment");
const Task = require("../models/task");
const {
  isManagerOrAdmin,
  isTeamLead,
  isTeamMember,
  toIdString,
  isValidObjectId,
} = require("../utils/permissions");

function computeProjectMetrics(project, tasks, latestAssignment) {
  const totalTasks = tasks.length;
  const completedTaskCount = tasks.filter((t) => t.status === "completed").length;
  const progress =
    totalTasks > 0
      ? Math.round((completedTaskCount / totalTasks) * 100)
      : project.status === "Completed"
        ? 100
        : 0;
  const now = new Date();
  const isOverdue =
    Boolean(project.deadline) &&
    new Date(project.deadline) < now &&
    project.status !== "Completed";

  return {
    ...project,
    taskCount: totalTasks,
    completedTaskCount,
    progress,
    isOverdue,
    latestAssignment: latestAssignment || null,
  };
}

const getProjects = async (req, res) => {
  try {
    const projects = await Project.find()
      .populate({
        path: "assignedTeam",
        select: "name status teamLead members",
        populate: { path: "teamLead", select: "name email" },
      })
      .populate("createdBy", "name email role")
      .sort({ createdAt: -1 })
      .lean();

    const projectIds = projects.map((p) => p._id);

    const [tasks, assignments] = await Promise.all([
      Task.find({ project: { $in: projectIds } })
        .select("project status")
        .lean(),
      ProjectAssignment.find({ project: { $in: projectIds } })
        .populate("team", "name")
        .populate("requestedBy", "name email")
        .populate("respondedBy", "name email")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const enriched = projects.map((project) => {
      const pid = toIdString(project._id);
      const projectTasks = tasks.filter((t) => toIdString(t.project) === pid);
      const latestAssignment = assignments.find(
        (a) => toIdString(a.project) === pid
      );
      return computeProjectMetrics(project, projectTasks, latestAssignment);
    });

    return res.status(200).json({
      success: true,
      count: enriched.length,
      data: enriched,
    });
  } catch (error) {
    console.error("getProjects error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch projects",
    });
  }
};

const getProjectById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID",
      });
    }

    const project = await Project.findById(id)
      .populate({
        path: "assignedTeam",
        populate: [
          { path: "teamLead", select: "name email role profilePhotoKey" },
          { path: "members.user", select: "name email role profilePhotoKey" },
        ],
      })
      .populate("createdBy", "name email role")
      .lean();

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    const [allTasks, assignments] = await Promise.all([
      Task.find({ project: id })
        .populate("assignedTo", "name email role")
        .populate("team", "name")
        .populate("owner", "name email")
        .sort({ createdAt: -1 })
        .lean(),
      ProjectAssignment.find({ project: id })
        .populate("team", "name status teamLead")
        .populate("requestedBy", "name email")
        .populate("respondedBy", "name email")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const latestAssignment = assignments[0] || null;
    const isCreator = toIdString(project.createdBy?._id || project.createdBy) === toIdString(req.user.id);
    const canSeeUnacceptedTasks =
      isManagerOrAdmin(req.user) ||
      isCreator ||
      project.status === "Active" ||
      project.status === "Completed";

    const visibleTasks = canSeeUnacceptedTasks ? allTasks : [];
    const metrics = computeProjectMetrics(project, allTasks, latestAssignment);

    return res.status(200).json({
      success: true,
      data: {
        ...metrics,
        tasks: visibleTasks,
        assignments,
        tasksHiddenUntilAccepted: !canSeeUnacceptedTasks && allTasks.length > 0,
      },
    });
  } catch (error) {
    console.error("getProjectById error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch project details",
    });
  }
};

const createProject = async (req, res) => {
  try {
    const {
      name,
      description = "",
      deadline = null,
      priority = "medium",
      assignedTeam = null,
    } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Project name is required",
      });
    }

    if (!PROJECT_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: `Priority must be one of: ${PROJECT_PRIORITIES.join(", ")}`,
      });
    }

    let parsedDeadline = null;
    if (deadline) {
      parsedDeadline = new Date(deadline);
      if (Number.isNaN(parsedDeadline.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid project deadline",
        });
      }
    }

    let targetTeam = null;
    if (assignedTeam) {
      if (!isValidObjectId(assignedTeam)) {
        return res.status(400).json({
          success: false,
          message: "Invalid team ID",
        });
      }
      targetTeam = await Team.findById(assignedTeam);
      if (!targetTeam) {
        return res.status(404).json({
          success: false,
          message: "Selected team not found",
        });
      }
    }

    const project = await Project.create({
      name: name.trim(),
      description: typeof description === "string" ? description.trim() : "",
      deadline: parsedDeadline,
      priority,
      status: targetTeam ? "Pending Acceptance" : "Available",
      assignedTeam: targetTeam ? targetTeam._id : null,
      createdBy: req.user.id,
    });

    let latestAssignment = null;
    if (targetTeam) {
      latestAssignment = await ProjectAssignment.create({
        project: project._id,
        team: targetTeam._id,
        requestedBy: req.user.id,
        assignmentType: "manager_assigned",
        status: "Pending Acceptance",
      });
    }

    const populated = await Project.findById(project._id)
      .populate({
        path: "assignedTeam",
        select: "name status teamLead",
        populate: { path: "teamLead", select: "name email" },
      })
      .populate("createdBy", "name email role")
      .lean();

    return res.status(201).json({
      success: true,
      message: targetTeam
        ? "Project created and sent to team for acceptance"
        : "Project created successfully",
      data: computeProjectMetrics(populated, [], latestAssignment),
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    console.error("createProject error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to create project",
    });
  }
};

const updateProject = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID",
      });
    }

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    const isCreator = toIdString(project.createdBy) === toIdString(req.user.id);
    if (!isManagerOrAdmin(req.user) && !isCreator) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this project",
      });
    }

    const { name, description, deadline, priority, status } = req.body || {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Project name cannot be empty",
        });
      }
      project.name = name.trim();
    }

    if (description !== undefined) {
      project.description =
        typeof description === "string" ? description.trim() : "";
    }

    if (priority !== undefined) {
      if (!PROJECT_PRIORITIES.includes(priority)) {
        return res.status(400).json({
          success: false,
          message: `Priority must be one of: ${PROJECT_PRIORITIES.join(", ")}`,
        });
      }
      project.priority = priority;
    }

    if (deadline !== undefined) {
      if (deadline === null || deadline === "") {
        project.deadline = null;
      } else {
        const parsed = new Date(deadline);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid deadline",
          });
        }
        project.deadline = parsed;
      }
    }

    if (status !== undefined) {
      if (!PROJECT_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid project status",
        });
      }
      project.status = status;
      if (status === "Completed" && project.assignedTeam) {
        await ProjectAssignment.updateMany(
          { project: project._id, status: "Active" },
          { $set: { status: "Completed" } }
        );
      }
    }

    await project.save();

    const populated = await Project.findById(project._id)
      .populate("assignedTeam", "name status")
      .populate("createdBy", "name email role")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Project updated successfully",
      data: populated,
    });
  } catch (error) {
    console.error("updateProject error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to update project",
    });
  }
};

const assignProjectToTeam = async (req, res) => {
  try {
    const { id } = req.params;
    const { teamId } = req.body || {};

    if (!isValidObjectId(id) || !isValidObjectId(teamId)) {
      return res.status(400).json({
        success: false,
        message: "Valid project ID and team ID are required",
      });
    }

    const [project, team] = await Promise.all([
      Project.findById(id),
      Team.findById(teamId),
    ]);

    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!team) {
      return res.status(404).json({ success: false, message: "Team not found" });
    }

    const isCreator = toIdString(project.createdBy) === toIdString(req.user.id);
    if (!isManagerOrAdmin(req.user) && !isCreator) {
      return res.status(403).json({
        success: false,
        message: "Only an admin, manager, or project creator can assign a project",
      });
    }

    const existingOpenAssignment = await ProjectAssignment.findOne({
      project: id,
      status: { $in: ["Pending Acceptance", "Active"] },
    });

    if (existingOpenAssignment) {
      return res.status(409).json({
        success: false,
        message:
          existingOpenAssignment.status === "Pending Acceptance"
            ? "This project already has a pending assignment awaiting acceptance"
            : "This project is already actively assigned to a team",
      });
    }

    const assignment = await ProjectAssignment.create({
      project: project._id,
      team: team._id,
      requestedBy: req.user.id,
      assignmentType: "manager_assigned",
      status: "Pending Acceptance",
    });

    project.assignedTeam = team._id;
    project.status = "Pending Acceptance";
    await project.save();

    const populated = await ProjectAssignment.findById(assignment._id)
      .populate("project", "name description deadline priority status")
      .populate("team", "name status")
      .populate("requestedBy", "name email")
      .lean();

    return res.status(201).json({
      success: true,
      message: `Project assigned to ${team.name} (Pending Acceptance)`,
      data: populated,
    });
  } catch (error) {
    console.error("assignProjectToTeam error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to assign project",
    });
  }
};

const requestProjectForTeam = async (req, res) => {
  try {
    const { id } = req.params;
    const { teamId } = req.body || {};

    if (!isValidObjectId(id) || !isValidObjectId(teamId)) {
      return res.status(400).json({
        success: false,
        message: "Valid project ID and team ID are required",
      });
    }

    const [project, team] = await Promise.all([
      Project.findById(id),
      Team.findById(teamId),
    ]);

    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!team) {
      return res.status(404).json({ success: false, message: "Team not found" });
    }

    if (
      !isManagerOrAdmin(req.user) &&
      !isTeamLead(team, req.user.id) &&
      !isTeamMember(team, req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You must belong to the selected team to request a project",
      });
    }

    const existingOpenAssignment = await ProjectAssignment.findOne({
      project: id,
      status: { $in: ["Pending Acceptance", "Active"] },
    });

    if (existingOpenAssignment) {
      return res.status(409).json({
        success: false,
        message:
          existingOpenAssignment.status === "Pending Acceptance"
            ? "This project already has a pending assignment request"
            : "This project is already active with a team",
      });
    }

    const assignment = await ProjectAssignment.create({
      project: project._id,
      team: team._id,
      requestedBy: req.user.id,
      assignmentType: "team_request",
      status: "Pending Acceptance",
    });

    project.assignedTeam = team._id;
    project.status = "Pending Acceptance";
    await project.save();

    const populated = await ProjectAssignment.findById(assignment._id)
      .populate("project", "name description deadline priority status")
      .populate("team", "name status")
      .populate("requestedBy", "name email")
      .lean();

    return res.status(201).json({
      success: true,
      message: `Project selection submitted for ${team.name} (Pending Acceptance)`,
      data: populated,
    });
  } catch (error) {
    console.error("requestProjectForTeam error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to request project",
    });
  }
};

const deleteProject = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID",
      });
    }

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    const isCreator = toIdString(project.createdBy) === toIdString(req.user.id);
    if (!isManagerOrAdmin(req.user) && !isCreator) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this project",
      });
    }

    await Promise.all([
      ProjectAssignment.deleteMany({ project: id }),
      Task.updateMany(
        { project: id },
        { $set: { project: null, team: null, assignedTo: null, isPrivate: true } }
      ),
      Project.findByIdAndDelete(id),
    ]);

    return res.status(200).json({
      success: true,
      message: "Project deleted successfully",
    });
  } catch (error) {
    console.error("deleteProject error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to delete project",
    });
  }
};

module.exports = {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  assignProjectToTeam,
  requestProjectForTeam,
  deleteProject,
};
