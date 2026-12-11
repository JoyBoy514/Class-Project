const mongoose = require("mongoose");

function isManagerOrAdmin(user) {
  return Boolean(user && (user.role === "admin" || user.role === "manager"));
}

function isAdmin(user) {
  return Boolean(user && user.role === "admin");
}

function toIdString(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value._id) return String(value._id);
  return String(value);
}

function isTeamLead(team, userId) {
  if (!team || !userId) return false;
  const uid = toIdString(userId);
  if (toIdString(team.teamLead) === uid) return true;
  return Array.isArray(team.members) && team.members.some(
    (m) => toIdString(m.user) === uid && m.role === "lead"
  );
}

function isTeamMember(team, userId) {
  if (!team || !userId) return false;
  const uid = toIdString(userId);
  if (toIdString(team.teamLead) === uid) return true;
  return Array.isArray(team.members) && team.members.some(
    (m) => toIdString(m.user) === uid
  );
}

function canAcceptOrRejectAssignment(team, user) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  if (!team) return false;
  const uid = toIdString(user.id);
  if (isTeamLead(team, uid)) return true;
  return (
    Array.isArray(team.members) &&
    team.members.some(
      (m) => toIdString(m.user) === uid && m.canAcceptAssignments === true
    )
  );
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

module.exports = {
  isManagerOrAdmin,
  isAdmin,
  toIdString,
  isTeamLead,
  isTeamMember,
  canAcceptOrRejectAssignment,
  isValidObjectId,
};
