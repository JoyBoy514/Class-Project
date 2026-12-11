const mongoose = require("mongoose");
const Task = require("../models/task");
const { TASK_STATUSES, TASK_PRIORITIES } = require("../models/task");
const Project = require("../models/project");
const Team = require("../models/team");
const User = require("../models/user");
const {
  isManagerOrAdmin,
  isAdmin,
  isTeamLead,
  isTeamMember,
  toIdString,
} = require("../utils/permissions");

const ALLOWED_ROLES = ["user", "manager", "admin"];

function ensureAuthorizedUser(req, res) {
  if (!req.user || !req.user.id) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return null;
  }

  if (!ALLOWED_ROLES.includes(req.user.role)) {
    res.status(403).json({
      success: false,
      message: "You do not have permission to access tasks",
    });
    return null;
  }

  return {
    userId: req.user.id,
    role: req.user.role,
    isAdmin: req.user.role === "admin",
    isManager: isManagerOrAdmin(req.user),
  };
}

function populateTaskQuery(query) {
  return query
    .populate("owner", "name email role")
    .populate("project", "name status priority deadline assignedTeam")
    .populate("team", "name status teamLead")
    .populate("assignedTo", "name email role");
}

async function buildTaskPayload(body, { isUpdate = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request payload" };
  }

  const payload = {};

  if (!isUpdate && body.title === undefined) {
    return { error: "Title is required" };
  }

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return { error: "Title must be a non-empty string" };
    }
    const trimmedTitle = body.title.trim();
    if (trimmedTitle.length > 150) {
      return { error: "Title must be at most 150 characters" };
    }
    payload.title = trimmedTitle;
  }

  if (body.description !== undefined) {
    if (typeof body.description !== "string") {
      return { error: "Description must be a string" };
    }
    const trimmedDescription = body.description.trim();
    if (trimmedDescription.length > 2000) {
      return { error: "Description must be at most 2000 characters" };
    }
    payload.description = trimmedDescription;
  }

  if (body.status !== undefined) {
    if (!TASK_STATUSES.includes(body.status)) {
      return {
        error: `Status must be one of: ${TASK_STATUSES.join(", ")}`,
      };
    }
    payload.status = body.status;
  }

  if (body.priority !== undefined) {
    if (!TASK_PRIORITIES.includes(body.priority)) {
      return {
        error: `Priority must be one of: ${TASK_PRIORITIES.join(", ")}`,
      };
    }
    payload.priority = body.priority;
  }

  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === "") {
      payload.dueDate = null;
    } else {
      const parsedDate = new Date(body.dueDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return { error: "Invalid due date" };
      }
      payload.dueDate = parsedDate;
    }
  }

  if (body.progress !== undefined) {
    const num = Number(body.progress);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      return { error: "Progress must be a number between 0 and 100" };
    }
    payload.progress = Math.round(num);
  } else if (payload.status === "completed") {
    payload.progress = 100;
  }

  if (body.project !== undefined) {
    if (body.project === null || body.project === "") {
      payload.project = null;
    } else {
      if (!mongoose.Types.ObjectId.isValid(body.project)) {
        return { error: "Invalid project ID" };
      }
      const projectDoc = await Project.findById(body.project);
      if (!projectDoc) {
        return { error: "Selected project not found" };
      }
      payload.project = projectDoc._id;
      if (projectDoc.assignedTeam && body.team === undefined) {
        payload.team = projectDoc.assignedTeam;
      }
    }
  }

  if (body.team !== undefined) {
    if (body.team === null || body.team === "") {
      payload.team = null;
    } else {
      if (!mongoose.Types.ObjectId.isValid(body.team)) {
        return { error: "Invalid team ID" };
      }
      const teamDoc = await Team.findById(body.team);
      if (!teamDoc) {
        return { error: "Selected team not found" };
      }
      payload.team = teamDoc._id;
    }
  }

  if (body.assignedTo !== undefined) {
    if (body.assignedTo === null || body.assignedTo === "") {
      payload.assignedTo = null;
    } else {
      if (!mongoose.Types.ObjectId.isValid(body.assignedTo)) {
        return { error: "Invalid assignee ID" };
      }
      const assignee = await User.findById(body.assignedTo).select("_id");
      if (!assignee) {
        return { error: "Assigned teammate not found" };
      }
      payload.assignedTo = assignee._id;
    }
  }

  if (body.isPrivate !== undefined) {
    payload.isPrivate = Boolean(body.isPrivate);
  }

  if (isUpdate && Object.keys(payload).length === 0) {
    return { error: "Provide at least one valid task field to update" };
  }

  return { payload };
}

function handleControllerError(res, error) {
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: error.message || "Invalid task data",
    });
  }

  console.error("Task controller error:", error.message);
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
}

async function canAccessTask(task, user) {
  if (isAdmin(user)) return true;
  const uid = toIdString(user.id);
  if (toIdString(task.owner) === uid) return true;
  if (task.isPrivate) return false;
  if (toIdString(task.assignedTo) === uid) return true;
  if (task.team) {
    const team = await Team.findById(task.team).lean();
    if (team && isTeamMember(team, uid)) {
      if (task.project) {
        const project = await Project.findById(task.project).lean();
        if (project && !["Active", "Completed"].includes(project.status)) {
          return isManagerOrAdmin(user) || toIdString(project.createdBy) === uid;
        }
      }
      return true;
    }
  }
  return false;
}

const createTask = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const { payload, error } = await buildTaskPayload(req.body, {
      isUpdate: false,
    });
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    // Determine privacy: shared if attached to a project, team, or assignee
    if (payload.project || payload.team || payload.assignedTo) {
      payload.isPrivate = false;
    } else if (payload.isPrivate === undefined) {
      payload.isPrivate = true;
    }

    if (payload.team && payload.assignedTo) {
      const teamDoc = await Team.findById(payload.team).lean();
      if (teamDoc && !isTeamMember(teamDoc, payload.assignedTo)) {
        return res.status(400).json({
          success: false,
          message: "Assigned teammate must be a member of the selected team",
        });
      }
    }

    const task = await Task.create({
      ...payload,
      owner: auth.userId,
    });

    const populatedTask = await populateTaskQuery(Task.findById(task._id));

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: populatedTask,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getMyTasks = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const { projectId, teamId, assignedTo, status, priority, scope } =
      req.query || {};

    let baseFilter = {};

    if (!auth.isAdmin) {
      const userTeams = await Team.find({
        $or: [{ teamLead: auth.userId }, { "members.user": auth.userId }],
      })
        .select("_id")
        .lean();
      const userTeamIds = userTeams.map((t) => t._id);

      // Projects that are NOT yet Active or Completed should not expose tasks to regular team members
      const inactiveProjects = await Project.find({
        status: { $nin: ["Active", "Completed"] },
        createdBy: { $ne: auth.userId },
      })
        .select("_id")
        .lean();
      const hiddenProjectIds = inactiveProjects.map((p) => p._id);

      baseFilter = {
        $and: [
          {
            $or: [
              { owner: auth.userId },
              { isPrivate: false, assignedTo: auth.userId },
              { isPrivate: false, team: { $in: userTeamIds } },
            ],
          },
          ...(hiddenProjectIds.length > 0
            ? [
                {
                  $or: [
                    { project: null },
                    { project: { $nin: hiddenProjectIds } },
                    { owner: auth.userId },
                  ],
                },
              ]
            : []),
        ],
      };
    }

    const andConditions = [baseFilter];

    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      andConditions.push({ project: projectId });
    }
    if (teamId && mongoose.Types.ObjectId.isValid(teamId)) {
      andConditions.push({ team: teamId });
    }
    if (assignedTo === "unassigned") {
      andConditions.push({ assignedTo: null });
    } else if (assignedTo && mongoose.Types.ObjectId.isValid(assignedTo)) {
      andConditions.push({ assignedTo });
    }
    if (status && TASK_STATUSES.includes(status)) {
      andConditions.push({ status });
    }
    if (priority && TASK_PRIORITIES.includes(priority)) {
      andConditions.push({ priority });
    }
    if (scope === "private") {
      andConditions.push({ isPrivate: true, owner: auth.userId });
    } else if (scope === "my") {
      andConditions.push({
        $or: [{ owner: auth.userId }, { assignedTo: auth.userId }],
      });
    } else if (scope === "team") {
      andConditions.push({ isPrivate: false, team: { $ne: null } });
    } else if (scope === "project") {
      andConditions.push({ isPrivate: false, project: { $ne: null } });
    } else if (scope === "unassigned") {
      andConditions.push({
        isPrivate: false,
        assignedTo: null,
        $or: [{ project: { $ne: null } }, { team: { $ne: null } }],
      });
    }

    const finalFilter =
      andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

    const tasks = await populateTaskQuery(
      Task.find(finalFilter).sort({ createdAt: -1 })
    );

    return res.status(200).json({
      success: true,
      message: auth.isAdmin
        ? "All tasks fetched successfully"
        : "Tasks fetched successfully",
      isAdmin: auth.isAdmin,
      count: tasks.length,
      data: tasks,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getTaskById = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const task = await populateTaskQuery(Task.findById(id));
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    const allowed = await canAccessTask(task, req.user);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view this task",
      });
    }

    return res.status(200).json({
      success: true,
      data: task,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const updateTask = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const existingTask = await Task.findById(id);
    if (!existingTask) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    const uid = toIdString(auth.userId);
    const isOwner = toIdString(existingTask.owner) === uid;
    const isAssignee = toIdString(existingTask.assignedTo) === uid;
    let isLeadOfTaskTeam = false;
    if (existingTask.team) {
      const teamDoc = await Team.findById(existingTask.team).lean();
      isLeadOfTaskTeam = isTeamLead(teamDoc, uid);
    }

    if (
      !auth.isAdmin &&
      !auth.isManager &&
      !isOwner &&
      !isLeadOfTaskTeam &&
      !(isAssignee && !existingTask.isPrivate)
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this task",
      });
    }

    const { payload, error } = await buildTaskPayload(req.body, {
      isUpdate: true,
    });
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    // Only admin, manager, owner, or team lead can reassign tasks to another teammate
    if (
      payload.assignedTo !== undefined &&
      toIdString(payload.assignedTo) !== toIdString(existingTask.assignedTo) &&
      !auth.isAdmin &&
      !auth.isManager &&
      !isOwner &&
      !isLeadOfTaskTeam
    ) {
      return res.status(403).json({
        success: false,
        message: "Only the team lead, manager, or task owner can reassign tasks",
      });
    }

    const effectiveTeam =
      payload.team !== undefined ? payload.team : existingTask.team;
    const effectiveProject =
      payload.project !== undefined ? payload.project : existingTask.project;
    const effectiveAssignee =
      payload.assignedTo !== undefined
        ? payload.assignedTo
        : existingTask.assignedTo;

    if (effectiveTeam && effectiveAssignee) {
      const teamDoc = await Team.findById(effectiveTeam).lean();
      if (teamDoc && !isTeamMember(teamDoc, effectiveAssignee)) {
        return res.status(400).json({
          success: false,
          message: "Assigned teammate must be a member of the task's team",
        });
      }
    }

    if (effectiveProject || effectiveTeam || effectiveAssignee) {
      payload.isPrivate = false;
    } else if (
      payload.project === null &&
      payload.team === null &&
      payload.assignedTo === null
    ) {
      payload.isPrivate = true;
    }

    const updatedTask = await populateTaskQuery(
      Task.findByIdAndUpdate(
        id,
        { $set: payload },
        { new: true, runValidators: true }
      )
    );

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: updatedTask,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const deleteTask = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const existingTask = await Task.findById(id);
    if (!existingTask) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    const uid = toIdString(auth.userId);
    const isOwner = toIdString(existingTask.owner) === uid;
    let isLeadOfTaskTeam = false;
    if (existingTask.team) {
      const teamDoc = await Team.findById(existingTask.team).lean();
      isLeadOfTaskTeam = isTeamLead(teamDoc, uid);
    }

    if (!auth.isAdmin && !auth.isManager && !isOwner && !isLeadOfTaskTeam) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this task",
      });
    }

    const deletedTask = await Task.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
      data: deletedTask,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

module.exports = {
  createTask,
  getMyTasks,
  getTaskById,
  updateTask,
  deleteTask,
};
