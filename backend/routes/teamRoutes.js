const express = require("express");
const router = express.Router();
const authmiddleware = require("../middleware/authmiddleware");
const {
  getTeams,
  getTeamById,
  createTeam,
  updateTeam,
  addTeamMember,
  removeTeamMember,
  deleteTeam,
} = require("../controller/teamController");

router.use(authmiddleware);

router.get("/", getTeams);
router.post("/", createTeam);
router.get("/:id", getTeamById);
router.put("/:id", updateTeam);
router.delete("/:id", deleteTeam);
router.post("/:id/members", addTeamMember);
router.delete("/:id/members/:userId", removeTeamMember);

module.exports = router;
