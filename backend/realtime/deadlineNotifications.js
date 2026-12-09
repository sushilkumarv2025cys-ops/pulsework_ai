const Task = require("../model/task");
const logger = require("../utils/logger");
const { createNotification, getTaskTeamId } = require("./publish");

async function notifyUpcomingDeadlines(io) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tasks = await Task.find({
    assigneeUserId: { $ne: null },
    due_date: { $gt: now, $lte: cutoff },
  }).populate("assigneeUserId", "name email");

  for (const task of tasks) {
    const assignee = task.assigneeUserId;
    if (!assignee) continue;
    const teamId = await getTaskTeamId(task);
    await createNotification(io, {
      userId: assignee._id,
      type: "deadline_approaching",
      message: `Task deadline approaching: ${task.title}`,
      taskId: task._id,
      teamId,
      dedupeKey: `deadline:${task._id}:${assignee._id}:${task.due_date.toISOString()}`,
    });
  }
}

function startDeadlineNotifications(io, intervalMs = 15 * 60 * 1000) {
  const check = () => {
    notifyUpcomingDeadlines(io).catch((error) => {
      logger.error("Could not create deadline notifications", {
        error: error.message,
        stack: error.stack,
      });
    });
  };
  check();
  const timer = setInterval(check, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}

module.exports = { notifyUpcomingDeadlines, startDeadlineNotifications };
