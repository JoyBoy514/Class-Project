const express = require("express")
const router = express.Router();

const { getUserbyId, uploadProfilePhoto, getProfilePhoto } = require("../controller/userController");
const { getusers } = require("../controller/authController");
const authmiddleware = require("../middleware/authmiddleware");
const authorizedrole = require("../middleware/rolemiddleware");
const upload = require("../middleware/uploadmiddleware");

router.get("/getUserbyId",
    authmiddleware,
    authorizedrole("admin"),
    getUserbyId
)
router.get("/getusers",
    authmiddleware,
    authorizedrole("admin"),
    getusers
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
