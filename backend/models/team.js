const mongoose = require("mongoose");

const TEAM_STATUSES = ["active", "inactive", "archived"];
const TEAM_MEMBER_ROLES = ["lead", "member"];

const teamMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: TEAM_MEMBER_ROLES,
      default: "member",
    },
    canAcceptAssignments: {
      type: Boolean,
      default: false,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Team name is required"],
      trim: true,
      minlength: [2, "Team name must be at least 2 characters"],
      maxlength: [100, "Team name must be at most 100 characters"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [1000, "Description must be at most 1000 characters"],
    },
    teamLead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Team lead is required"],
    },
    members: {
      type: [teamMemberSchema],
      default: [],
    },
    status: {
      type: String,
      enum: {
        values: TEAM_STATUSES,
        message: "Status must be active, inactive, or archived",
      },
      default: "active",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

teamSchema.index({ name: 1 }, { unique: true });
teamSchema.index({ teamLead: 1 });
teamSchema.index({ "members.user": 1 });

module.exports = mongoose.model("Team", teamSchema);
module.exports.TEAM_STATUSES = TEAM_STATUSES;
module.exports.TEAM_MEMBER_ROLES = TEAM_MEMBER_ROLES;
