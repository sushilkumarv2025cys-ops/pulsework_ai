const express = require("express");
const Project = require("../model/project");
const Task = require("../model/task");
const Team = require("../model/team");
const User = require("../model/user");
const taskAccessFilter = require("../utils/taskAccessFilter");

const router = express.Router();

router.get("/summary", async (req, res, next) => {
  try {
    const isAdmin = req.user.role === "admin";
    const taskFilter = await taskAccessFilter(req.user);
    const [tasks, teamIds, userCount] = await Promise.all([
      Task.find(taskFilter).select("status assigneeUserId"),
      isAdmin ? Team.distinct("_id") : Team.distinct("_id", { members: req.user._id }),
      isAdmin ? User.countDocuments({ isActive: { $ne: false } }) : Promise.resolve(undefined),
    ]);
    const projectFilter = isAdmin ? {} : { teamId: { $in: teamIds } };
    const projectCount = await Project.countDocuments(projectFilter);

    const counts = {
      totalTasks: tasks.length,
      completedTasks: tasks.filter((task) => task.status === "done").length,
      pendingTasks: tasks.filter((task) => task.status === "todo").length,
      inProgressTasks: tasks.filter((task) => task.status === "in_progress" || task.status === "review").length,
    };
    res.json({
      ...counts,
      totalTeams: teamIds.length,
      totalProjects: projectCount,
      progress: counts.totalTasks === 0 ? 0 : Math.round((counts.completedTasks / counts.totalTasks) * 100),
      ...(isAdmin ? { totalUsers: userCount } : {}),
      ...(!isAdmin ? {
        assignedTasks: tasks.filter((task) => String(task.assigneeUserId) === req.user.id).length,
      } : {}),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
