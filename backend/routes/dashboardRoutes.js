const express = require("express");
const router = express.Router();
const authmiddleware = require("../middleware/authmiddleware");
const { getDashboardSummary } = require("../controller/dashboardController");

router.use(authmiddleware);
router.get("/summary", getDashboardSummary);

module.exports = router;
