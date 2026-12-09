const express = require("express");
const mongoose = require("mongoose");
const Task = require("../model/task");
const TaskComment = require("../model/taskComment");
const requireAdmin = require("../middleware/requireAdmin");
const recordAuditLog = require("../utils/recordAuditLog");
const canAccessTask = require("../utils/canAccessTask");
const createTaskComment = require("../realtime/taskComments");
const { getTaskTeamId, notifyTeam, recordTeamActivity, teamRoom } = require("../realtime/publish");

const router = express.Router();

async function findAccessibleTask(req, res) {
  if (!mongoose.isValidObjectId(req.params.taskId)) {
    res.status(400).json({ error: "Invalid task ID" });
    return null;
  }
  const task = await Task.findById(req.params.taskId);
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return null;
  }
  if (!await canAccessTask(task, req.user)) {
    res.status(403).json({ error: "You can only access comments on tasks in your teams' projects" });
    return null;
  }
  return task;
}

router.get("/:taskId/comments", async (req, res, next) => {
  try {
    const task = await findAccessibleTask(req, res);
    if (!task) return;
    res.json(await TaskComment.find({ taskId: task._id }).sort({ createdAt: 1 }));
  } catch (error) {
    next(error);
  }
});

router.post("/:taskId/comments", async (req, res, next) => {
  try {
    const body = req.body || {};
    if (Object.keys(body).some((key) => key !== "text")) {
      return res.status(400).json({ error: "Only comment text is accepted" });
    }
    const result = await createTaskComment(req.params.taskId, req.user, body.text);
    if (result.error) return res.status(result.status).json({ error: result.error });

    const teamId = await getTaskTeamId(result.task);
    const payload = {
      taskId: String(result.task._id),
      teamId,
      comment: result.comment.toObject({ virtuals: true }),
    };
    payload.comment.id = String(result.comment._id);
    const io = req.app.get("io");
    const rooms = ["admins", `task:${payload.taskId}`];
    if (teamId) rooms.push(teamRoom(teamId));
    if (io) io.to(rooms).emit("new_comment", payload);
    await recordTeamActivity(io, req.user, {
      teamId,
      taskId: result.task._id,
      action: "commented on",
      target: result.task.title,
    });
    await notifyTeam(io, teamId, req.user, {
      type: "new_comment",
      message: `${req.user.name || req.user.email} commented on ${result.task.title}`,
      taskId: result.task._id,
    });
    res.status(201).json(result.comment);
  } catch (error) {
    next(error);
  }
});

router.delete("/:taskId/comments/:commentId", requireAdmin, async (req, res, next) => {
  try {
    const task = await findAccessibleTask(req, res);
    if (!task) return;
    if (!mongoose.isValidObjectId(req.params.commentId)) {
      return res.status(400).json({ error: "Invalid comment ID" });
    }
    const comment = await TaskComment.findOneAndDelete({
      _id: req.params.commentId,
      taskId: task._id,
    });
    if (!comment) return res.status(404).json({ error: "Comment not found" });
    await recordAuditLog(req.user, {
      action: "task_comment.deleted",
      entityType: "task_comment",
      entityId: comment.id,
      target: task.title,
    });
    const teamId = await getTaskTeamId(task);
    const io = req.app.get("io");
    const rooms = ["admins", `task:${task.id}`];
    if (teamId) rooms.push(teamRoom(teamId));
    if (io) io.to(rooms).emit("comment_deleted", {
      taskId: String(task._id),
      commentId: String(comment._id),
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

module.exports = router;
