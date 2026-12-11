const mongoose = require("mongoose");

const TASK_STATUSES = ["pending", "in-progress", "completed"];
const TASK_PRIORITIES = ["low", "medium", "high"];

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      minlength: [1, "Title cannot be empty"],
      maxlength: [150, "Title must be at most 150 characters"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [2000, "Description must be at most 2000 characters"],
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUSES,
        message: "Status must be pending, in-progress, or completed",
      },
      default: "pending",
    },
    priority: {
      type: String,
      enum: {
        values: TASK_PRIORITIES,
        message: "Priority must be low, medium, or high",
      },
      default: "medium",
    },
    dueDate: {
      type: Date,
      default: null,
    },
    progress: {
      type: Number,
      min: [0, "Progress must be between 0 and 100"],
      max: [100, "Progress must be between 0 and 100"],
      default: 0,
    },
    isPrivate: {
      type: Boolean,
      default: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Task owner is required"],
    },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ owner: 1, createdAt: -1 });
taskSchema.index({ project: 1, createdAt: -1 });
taskSchema.index({ team: 1, createdAt: -1 });
taskSchema.index({ assignedTo: 1, createdAt: -1 });

module.exports = mongoose.model("Task", taskSchema);
module.exports.TASK_STATUSES = TASK_STATUSES;
module.exports.TASK_PRIORITIES = TASK_PRIORITIES;
