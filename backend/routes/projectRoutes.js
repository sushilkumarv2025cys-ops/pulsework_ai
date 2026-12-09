const express = require("express");
const mongoose = require("mongoose");
const Project = require("../model/project");
const Task = require("../model/task");
const Team = require("../model/team");
const normalizeUserIds = require("../utils/normalizeUserIds");
const requireAdmin = require("../middleware/requireAdmin");
const recordAuditLog = require("../utils/recordAuditLog");
const { notifyTaskAssignee, publishTask, recordTeamActivity } = require("../realtime/publish");

const router = express.Router();
const FIELDS = ["name", "description", "teamId", "members"];

function pick(source, keys) {
  const result = {};
  if (!source || typeof source !== "object") return result;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) result[key] = source[key];
  }
  return result;
}

function hasUnknownField(body, fields) {
  return Object.keys(body).find((field) => !fields.includes(field));
}

function membersBelongToTeam(members, team) {
  const teamMemberIds = new Set(team.members.map((memberId) => String(memberId)));
  return members.every((memberId) => teamMemberIds.has(String(memberId)));
}

router.get("/", async (req, res, next) => {
  try {
    let filter = {};
    if (req.user.role !== "admin") {
      const teams = await Team.find({ members: req.user._id }).select("_id");
      filter = {
        $or: [
          { members: req.user._id },
          { teamId: { $in: teams.map((team) => team._id) } },
        ],
      };
    }
    const projects = await Project.find(filter)
      .populate("teamId", "name")
      .populate("members", "name email")
      .sort({ name: 1 });
    res.json(projects);
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAdmin, async (req, res, next) => {
  try {
    const body = req.body || {};
    const unknownField = hasUnknownField(body, FIELDS);
    if (unknownField) return res.status(400).json({ error: `Unsupported project field: ${unknownField}` });
    const projectData = pick(body, FIELDS);
    if (!mongoose.isValidObjectId(projectData.teamId)) {
      return res.status(400).json({ error: "Select a valid team" });
    }
    const team = await Team.findById(projectData.teamId);
    if (!team) return res.status(400).json({ error: "Select a valid team" });

    if (Object.prototype.hasOwnProperty.call(projectData, "members")) {
      const result = await normalizeUserIds(projectData.members);
      if (result.error) return res.status(400).json({ error: result.error });
      if (!membersBelongToTeam(result.members, team)) {
        return res.status(400).json({ error: "Project members must belong to the selected team" });
      }
      projectData.members = result.members;
    } else {
      projectData.members = team.members;
    }

    const project = await Project.create({ ...projectData, createdBy: req.user._id });
    await recordAuditLog(req.user, {
      action: "project.created",
      entityType: "project",
      entityId: project.id,
      target: project.name,
      changedFields: Object.keys(projectData),
    });
    res.status(201).json(await project.populate([
      { path: "teamId", select: "name" },
      { path: "members", select: "name email" },
    ]));
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid project ID" });
    }
    const body = req.body || {};
    const unknownField = hasUnknownField(body, FIELDS);
    if (unknownField) return res.status(400).json({ error: `Unsupported project field: ${unknownField}` });
    const updates = pick(body, FIELDS);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid project fields provided" });
    }
    const currentProject = await Project.findById(req.params.id);
    if (!currentProject) return res.status(404).json({ error: "Project not found" });
    const teamId = updates.teamId ?? currentProject.teamId;
    if (!mongoose.isValidObjectId(teamId)) return res.status(400).json({ error: "Select a valid team" });
    const team = await Team.findById(teamId);
    if (!team) return res.status(400).json({ error: "Select a valid team" });

    if (Object.prototype.hasOwnProperty.call(updates, "members")) {
      const result = await normalizeUserIds(updates.members);
      if (result.error) return res.status(400).json({ error: result.error });
      if (!membersBelongToTeam(result.members, team)) {
        return res.status(400).json({ error: "Project members must belong to the selected team" });
      }
      updates.members = result.members;
    } else if (String(teamId) !== String(currentProject.teamId)) {
      updates.members = team.members;
    }
    if (!membersBelongToTeam(updates.members ?? currentProject.members, team)) {
      return res.status(409).json({ error: "Project members must remain members of the selected team" });
    }

    const project = await Project.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate("teamId", "name")
      .populate("members", "name email");
    await recordAuditLog(req.user, {
      action: "project.updated",
      entityType: "project",
      entityId: project.id,
      target: project.name,
      changedFields: Object.keys(updates),
    });
    if (String(currentProject.teamId) !== String(teamId)) {
      const io = req.app.get("io");
      const tasks = await Task.find({ projectId: project._id });
      for (const task of tasks) {
        const published = await publishTask(
          io,
          "task_updated",
          task,
          { changedFields: ["projectId"] },
          String(currentProject.teamId)
        );
        await recordTeamActivity(io, req.user, {
          teamId: published.teamId,
          taskId: task._id,
          action: "moved",
          target: task.title,
        });
        await notifyTaskAssignee(
          io,
          task,
          req.user,
          "task_details_updated",
          `${task.title} was moved to another team`,
          published.teamId
        );
      }
    }
    res.json(project);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid project ID" });
    }
    if (await Task.exists({ projectId: req.params.id })) {
      return res.status(409).json({ error: "Move or delete this project's tasks before deleting it" });
    }
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    await recordAuditLog(req.user, {
      action: "project.deleted",
      entityType: "project",
      entityId: project.id,
      target: project.name,
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

module.exports = router;
