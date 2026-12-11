const express = require("express");
const router = express.Router();
const authmiddleware = require("../middleware/authmiddleware");
const {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  assignProjectToTeam,
  requestProjectForTeam,
  deleteProject,
} = require("../controller/projectController");

router.use(authmiddleware);

router.get("/", getProjects);
router.post("/", createProject);
router.get("/:id", getProjectById);
router.put("/:id", updateProject);
router.delete("/:id", deleteProject);
router.post("/:id/assign", assignProjectToTeam);
router.post("/:id/request", requestProjectForTeam);

module.exports = router;
