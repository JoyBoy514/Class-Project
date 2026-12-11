const User = require("../models/user");
const { PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const crypto = require("crypto");
const s3 = require("../config/s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const getUserbyId = async (req, res) => {
  try {
    const users = await User.find().select("-password");
    res.status(200).json({
      success: true,
      message: "data fetched",
      data: users,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getUserDirectory = async (req, res) => {
  try {
    const users = await User.find()
      .select("_id name email role profilePhotoKey")
      .sort({ name: 1 });
    res.status(200).json({
      success: true,
      message: "User directory fetched",
      data: users,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch user directory",
    });
  }
};

const uploadProfilePhoto = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload an image",
      });
    }

    const fileExtension = req.file.mimetype.split("/")[1];
    const fileName = `profile-photos/${req.user.id}/${crypto.randomUUID()}.${fileExtension}`;

    const command = new PutObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET_NAME,
      Key: fileName,
      Body: req.file.buffer,
      ContentType: req.file.mimetype,
    });

    await s3.send(command);
    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        profilePhotoKey: fileName,
      },
      {
        new: true,
      }
    );
    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Profile photo uploaded successfully",
      imageKey: fileName,
    });
  } catch (error) {
    console.error("Profile photo upload error:", error);
    next(error);
  }
};

const getProfilePhoto = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (!user.profilePhotoKey) {
      return res.status(404).json({
        success: false,
        message: "Profile photo not found",
      });
    }

    const command = new GetObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET_NAME,
      Key: user.profilePhotoKey,
    });

    const imageUrl = await getSignedUrl(s3, command, {
      expiresIn: 3600,
    });

    return res.status(200).json({
      success: true,
      message: "Profile photo retrieved successfully",
      imageUrl,
    });
  } catch (error) {
    console.error("Profile photo retrieval error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve profile photo",
    });
  }
};

module.exports = {
  getUserbyId,
  getUserDirectory,
  uploadProfilePhoto,
  getProfilePhoto,
};
