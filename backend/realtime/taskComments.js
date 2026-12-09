const mongoose = require("mongoose");
const Task = require("../model/task");
const TaskComment = require("../model/taskComment");
const canAccessTask = require("../utils/canAccessTask");
const recordAuditLog = require("../utils/recordAuditLog");

async function createTaskComment(taskId, user, text) {
  if (!mongoose.isValidObjectId(taskId)) {
    return { status: 400, error: "Invalid task ID" };
  }
  if (typeof text !== "string" || !text.trim() || text.trim().length > 2000) {
    return { status: 400, error: "Comment text must be between 1 and 2000 characters" };
  }

  const task = await Task.findById(taskId);
  if (!task) return { status: 404, error: "Task not found" };
  if (!await canAccessTask(task, user)) {
    return { status: 403, error: "You can only comment on tasks in your teams' projects" };
  }

  const comment = await TaskComment.create({
    taskId: task._id,
    authorId: user._id,
    authorName: user.name || "",
    authorEmail: user.email,
    text: text.trim(),
  });
  await recordAuditLog(user, {
    action: "task_comment.created",
    entityType: "task_comment",
    entityId: comment.id,
    target: task.title,
  });
  return { task, comment };
}

module.exports = createTaskComment;
