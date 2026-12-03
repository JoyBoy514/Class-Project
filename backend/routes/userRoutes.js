const express = require("express")
const router = express.Router();

const {getUserbyId}=require("../controller/userController");
const authmiddleware=require("../middleware/authmiddleware");
const authorizedrole=require("../middleware/rolemiddleware");

router.get("/getUserbyId",
    authmiddleware,
    authorizedrole("admin"),
    getUserbyId
)
module.exports = router;