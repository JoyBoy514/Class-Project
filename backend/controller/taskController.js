const mongoose = require("mongoose");
const Task = require("../models/task");
const { TASK_STATUSES, TASK_PRIORITIES } = require("../models/task");

const ALLOWED_ROLES = ["user", "admin"];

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
    isAdmin: req.user.role === "admin",
  };
}

function buildTaskPayload(body, { isUpdate = false } = {}) {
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

  if (isUpdate && Object.keys(payload).length === 0) {
    return { error: "Provide at least one valid task field to update" };
  }

  return { payload };
}

function buildTaskFilter(taskId, auth) {
  return auth.isAdmin ? { _id: taskId } : { _id: taskId, owner: auth.userId };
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

const createTask = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const { payload, error } = buildTaskPayload(req.body, { isUpdate: false });
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    // Always bind owner from verified JWT user ID, ignoring any client-supplied owner/userId.
    const task = await Task.create({
      ...payload,
      owner: auth.userId,
    });

    if (auth.isAdmin) {
      await task.populate("owner", "name email role");
    }

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

const getMyTasks = async (req, res) => {
  try {
    const auth = ensureAuthorizedUser(req, res);
    if (!auth) return;

    const filter = auth.isAdmin ? {} : { owner: auth.userId };
    let query = Task.find(filter).sort({ createdAt: -1 });

    if (auth.isAdmin) {
      query = query.populate("owner", "name email role");
    }

    const tasks = await query;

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

    let query = Task.findOne(buildTaskFilter(id, auth));
    if (auth.isAdmin) {
      query = query.populate("owner", "name email role");
    }

    const task = await query;
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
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

    const { payload, error } = buildTaskPayload(req.body, { isUpdate: true });
    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    let query = Task.findOneAndUpdate(
      buildTaskFilter(id, auth),
      { $set: payload },
      { new: true, runValidators: true }
    );
    if (auth.isAdmin) {
      query = query.populate("owner", "name email role");
    }

    const updatedTask = await query;
    if (!updatedTask) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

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

    const deletedTask = await Task.findOneAndDelete(buildTaskFilter(id, auth));
    if (!deletedTask) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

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
