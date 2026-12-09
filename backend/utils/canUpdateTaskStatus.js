const canAccessTask = require("./canAccessTask");

async function canUpdateTaskStatus(task, user) {
  if (!task || !user) return false;
  if (user.role === "admin") return true;
  return String(task.assigneeUserId) === user.id && await canAccessTask(task, user);
}

module.exports = canUpdateTaskStatus;
