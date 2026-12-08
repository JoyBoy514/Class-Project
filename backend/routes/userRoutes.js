const express = require("express")
const router = express.Router();

const {getUserbyId , uploadProfilePhoto, getProfilePhoto}=require("../controller/userController");
const authmiddleware=require("../middleware/authmiddleware");
const authorizedrole=require("../middleware/rolemiddleware");
const upload = require("../middleware/uploadmiddleware");
const errormiddleware = require("../middleware/errorhandlingmiddleware")
router.get("/getUserbyId",
    authmiddleware,
    authorizedrole("admin"),
    getUserbyId
)
router.post(
  "/upload-profile-photo",
  authmiddleware,
  upload.single("profilePhoto"),
  uploadProfilePhoto
);
router.get(
  "/get-profile-photo",
  authmiddleware,
  getProfilePhoto
);
module.exports = router;