const Project = require("../model/project");
const Team = require("../model/team");

async function canAccessTask(task, user) {
  if (!task || !user) return false;
  if (user.role === "admin") return true;
  if (!task.projectId) return false;

  const project = await Project.findById(task.projectId).select("teamId");
  if (!project) return false;
  return Boolean(await Team.exists({ _id: project.teamId, members: user._id ?? user.id }));
}

module.exports = canAccessTask;
