const mongoose = require("mongoose");

const PROJECT_STATUSES = [
  "Available",
  "Pending Acceptance",
  "Active",
  "Rejected",
  "Completed",
];
const PROJECT_PRIORITIES = ["low", "medium", "high"];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Project name is required"],
      trim: true,
      minlength: [2, "Project name must be at least 2 characters"],
      maxlength: [150, "Project name must be at most 150 characters"],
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
        values: PROJECT_STATUSES,
        message: "Invalid project status",
      },
      default: "Available",
    },
    deadline: {
      type: Date,
      default: null,
    },
    priority: {
      type: String,
      enum: {
        values: PROJECT_PRIORITIES,
        message: "Priority must be low, medium, or high",
      },
      default: "medium",
    },
    assignedTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

projectSchema.index({ status: 1, createdAt: -1 });
projectSchema.index({ assignedTeam: 1 });

module.exports = mongoose.model("Project", projectSchema);
module.exports.PROJECT_STATUSES = PROJECT_STATUSES;
module.exports.PROJECT_PRIORITIES = PROJECT_PRIORITIES;
