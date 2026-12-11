const mongoose = require("mongoose");

const ASSIGNMENT_STATUSES = [
  "Pending Acceptance",
  "Active",
  "Rejected",
  "Completed",
];
const ASSIGNMENT_TYPES = ["team_request", "manager_assigned"];

const projectAssignmentSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    assignmentType: {
      type: String,
      enum: ASSIGNMENT_TYPES,
      default: "manager_assigned",
    },
    status: {
      type: String,
      enum: ASSIGNMENT_STATUSES,
      default: "Pending Acceptance",
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: "",
      maxlength: [1000, "Rejection reason must be at most 1000 characters"],
    },
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

projectAssignmentSchema.index({ project: 1, team: 1, status: 1 });
projectAssignmentSchema.index({ team: 1, status: 1 });

module.exports = mongoose.model("ProjectAssignment", projectAssignmentSchema);
module.exports.ASSIGNMENT_STATUSES = ASSIGNMENT_STATUSES;
module.exports.ASSIGNMENT_TYPES = ASSIGNMENT_TYPES;
