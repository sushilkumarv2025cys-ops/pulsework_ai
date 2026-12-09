const Task = require("../model/task");
const canAccessTask = require("./canAccessTask");

async function canAccessUpload(file, user) {
  if (!file || !user) return false;
  if (user.role === "admin" || String(file.owner) === user.id) return true;
  if (!file.taskId) return false;
  const task = await Task.findById(file.taskId);
  return canAccessTask(task, user);
}

module.exports = canAccessUpload;
