const Project = require("../model/project");
const Team = require("../model/team");

async function taskAccessFilter(user) {
  if (user.role === "admin") return {};
  const teamIds = await Team.distinct("_id", { members: user._id });
  const projectIds = await Project.distinct("_id", { teamId: { $in: teamIds } });
  return {
    projectId: { $in: projectIds },
  };
}

module.exports = taskAccessFilter;
