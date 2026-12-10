const express = require("express");
const router = express.Router();

const authmiddleware = require("../middleware/authmiddleware");
const authorizedrole = require("../middleware/rolemiddleware");
const {
  createTask,
  getMyTasks,
  getTaskById,
  updateTask,
  deleteTask,
} = require("../controller/taskController");

// Every task route requires a valid authenticated JWT.
router.use(authmiddleware);

router.post("/", createTask);
router.get("/", getMyTasks);
router.get("/admin/all", authorizedrole("admin"), getMyTasks);
router.get("/:id", getTaskById);
router.put("/:id", updateTask);
router.delete("/:id", deleteTask);

module.exports = router;
