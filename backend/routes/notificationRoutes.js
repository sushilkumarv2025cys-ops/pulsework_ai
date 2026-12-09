const express = require("express");
const mongoose = require("mongoose");
const Notification = require("../model/notification");

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(100);
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      readAt: null,
    });
    res.json({ notifications, unreadCount });
  } catch (error) {
    next(error);
  }
});

router.patch("/read-all", async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    res.json({ updatedCount: result.modifiedCount ?? result.nModified ?? 0 });
  } catch (error) {
    next(error);
  }
});

router.patch("/:notificationId/read", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.notificationId)) {
      return res.status(400).json({ error: "Invalid notification ID" });
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, userId: req.user._id },
      { $set: { readAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!notification) return res.status(404).json({ error: "Notification not found" });
    res.json(notification);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
