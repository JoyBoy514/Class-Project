const express = require("express");
const router = express.Router();
const authmiddleware = require("../middleware/authmiddleware");
const {
  getAssignments,
  acceptAssignment,
  rejectAssignment,
} = require("../controller/assignmentController");

router.use(authmiddleware);

router.get("/", getAssignments);
router.post("/:id/accept", acceptAssignment);
router.post("/:id/reject", rejectAssignment);

module.exports = router;
