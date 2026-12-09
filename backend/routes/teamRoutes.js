const express = require("express");
const mongoose = require("mongoose");
const Project = require("../model/project");
const Team = require("../model/team");
const normalizeUserIds = require("../utils/normalizeUserIds");
const requireAdmin = require("../middleware/requireAdmin");
const recordAuditLog = require("../utils/recordAuditLog");
const { notifyTeamMembership, teamRoom } = require("../realtime/publish");

const router = express.Router();
const FIELDS = ["name", "description", "members"];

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

router.get("/", async (req, res, next) => {
  try {
    const filter = req.user.role === "admin" ? {} : { members: req.user._id };
    const teams = await Team.find(filter)
      .populate("members", "name email")
      .sort({ name: 1 });
    res.json(teams);
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAdmin, async (req, res, next) => {
  try {
    const body = req.body || {};
    const unknownField = hasUnknownField(body, FIELDS);
    if (unknownField) return res.status(400).json({ error: `Unsupported team field: ${unknownField}` });

    const teamData = pick(body, FIELDS);
    if (Object.prototype.hasOwnProperty.call(teamData, "members")) {
      const result = await normalizeUserIds(teamData.members);
      if (result.error) return res.status(400).json({ error: result.error });
      teamData.members = result.members;
    } else {
      teamData.members = [];
    }

    const team = await Team.create({ ...teamData, createdBy: req.user._id });
    await recordAuditLog(req.user, {
      action: "team.created",
      entityType: "team",
      entityId: team.id,
      target: team.name,
      changedFields: Object.keys(teamData),
    });
    const populatedTeam = await team.populate("members", "name email");
    await notifyTeamMembership(req.app.get("io"), populatedTeam, [], req.user);
    res.status(201).json(populatedTeam);
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid team ID" });
    }
    const body = req.body || {};
    const unknownField = hasUnknownField(body, FIELDS);
    if (unknownField) return res.status(400).json({ error: `Unsupported team field: ${unknownField}` });
    const updates = pick(body, FIELDS);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid team fields provided" });
    }
    if (Object.prototype.hasOwnProperty.call(updates, "members")) {
      const result = await normalizeUserIds(updates.members);
      if (result.error) return res.status(400).json({ error: result.error });
      updates.members = result.members;
    }

    const currentTeam = await Team.findById(req.params.id);
    if (!currentTeam) return res.status(404).json({ error: "Team not found" });
    const previousMemberIds = currentTeam.members.map(String);
    const team = await Team.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).populate("members", "name email");
    if (Object.prototype.hasOwnProperty.call(updates, "members")) {
      await Project.updateMany(
        { teamId: team._id },
        { $pull: { members: { $nin: team.members.map((member) => member._id ?? member) } } }
      );
    }
    await recordAuditLog(req.user, {
      action: "team.updated",
      entityType: "team",
      entityId: team.id,
      target: team.name,
      changedFields: Object.keys(updates),
    });
    await notifyTeamMembership(req.app.get("io"), team, previousMemberIds, req.user);
    res.json(team);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid team ID" });
    }
    if (await Project.exists({ teamId: req.params.id })) {
      return res.status(409).json({ error: "Move or delete this team's projects before deleting the team" });
    }
    const team = await Team.findByIdAndDelete(req.params.id);
    if (!team) return res.status(404).json({ error: "Team not found" });
    await recordAuditLog(req.user, {
      action: "team.deleted",
      entityType: "team",
      entityId: team.id,
      target: team.name,
    });
    const io = req.app.get("io");
    if (io) {
      const teamId = String(team._id);
      io.to(["admins", teamRoom(teamId)]).emit("team_deleted", { teamId });
      await io.in(teamRoom(teamId)).socketsLeave(teamRoom(teamId));
    }
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

module.exports = router;
