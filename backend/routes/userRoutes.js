const bcrypt = require("bcryptjs");
const express = require("express");
const mongoose = require("mongoose");
const Project = require("../model/project");
const Task = require("../model/task");
const Team = require("../model/team");
const User = require("../model/user");
const requireAdmin = require("../middleware/requireAdmin");
const recordAuditLog = require("../utils/recordAuditLog");

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROFILE_FIELDS = ["name", "email", "role", "password"];

function pick(source, keys) {
  const result = {};
  if (!source || typeof source !== "object") return result;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

function publicUser(user, includeRole = true) {
  return {
    id: user.id,
    name: user.name || "",
    email: user.email,
    ...(includeRole ? { role: user.role } : {}),
  };
}

function validPassword(password) {
  return typeof password === "string" &&
    password.length >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72;
}

async function isLastActiveAdmin(user) {
  if (user.role !== "admin") return false;
  return await User.countDocuments({ role: "admin", isActive: { $ne: false } }) <= 1;
}

router.get("/", async (req, res, next) => {
  try {
    let users;
    if (req.user.role === "admin") {
      users = await User.find({ isActive: { $ne: false } })
        .select("_id name email role")
        .sort({ name: 1, email: 1 });
    } else {
      const teams = await Team.find({ members: req.user._id }).select("members").lean();
      const memberIds = [...new Set(teams.flatMap((team) =>
        team.members.map((memberId) => String(memberId))
      ))];
      users = await User.find({
        _id: { $in: memberIds },
        isActive: { $ne: false },
      }).select("_id name email").sort({ name: 1, email: 1 });
    }
    res.json(users.map((user) => publicUser(user, req.user.role === "admin")));
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAdmin, async (req, res, next) => {
  try {
    const body = req.body || {};
    const unknownField = Object.keys(body).find((field) => !["name", "email", "password", "role"].includes(field));
    if (unknownField) return res.status(400).json({ error: `Unsupported account field: ${unknownField}` });
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password = body.password;
    const role = body.role === undefined ? "user" : body.role;

    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address" });
    }
    if (!validPassword(password)) {
      return res.status(400).json({ error: "Password must be 8–72 bytes long" });
    }
    if (name.length > 120 || !["user", "admin"].includes(role)) {
      return res.status(400).json({ error: "Enter a valid name and role" });
    }

    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role,
    });
    await recordAuditLog(req.user, {
      action: "account.created",
      entityType: "account",
      entityId: user.id,
      target: user.email,
      changedFields: ["name", "email", "role"],
    });
    res.status(201).json(publicUser(user));
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    next(error);
  }
});

router.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID" });
    }
    const body = req.body || {};
    const unknownField = Object.keys(body).find((field) => !PROFILE_FIELDS.includes(field));
    if (unknownField) return res.status(400).json({ error: `Unsupported account field: ${unknownField}` });
    const updates = pick(body, PROFILE_FIELDS);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid user fields provided" });
    }

    if (Object.prototype.hasOwnProperty.call(updates, "name")) {
      if (typeof updates.name !== "string" || updates.name.trim().length > 120) {
        return res.status(400).json({ error: "Name must be 120 characters or fewer" });
      }
      updates.name = updates.name.trim();
    }
    if (Object.prototype.hasOwnProperty.call(updates, "email")) {
      if (typeof updates.email !== "string" || !EMAIL_RE.test(updates.email.trim())) {
        return res.status(400).json({ error: "Enter a valid email address" });
      }
      updates.email = updates.email.trim().toLowerCase();
    }
    if (Object.prototype.hasOwnProperty.call(updates, "role") && !["user", "admin"].includes(updates.role)) {
      return res.status(400).json({ error: "Role must be admin or user" });
    }
    if (Object.prototype.hasOwnProperty.call(updates, "password")) {
      if (!validPassword(updates.password)) {
        return res.status(400).json({ error: "Password must be 8–72 bytes long" });
      }
      updates.passwordHash = await bcrypt.hash(updates.password, 12);
      delete updates.password;
    }

    const user = await User.findById(req.params.id);
    if (!user || user.isActive === false) return res.status(404).json({ error: "User not found" });
    if (updates.role === "user" && await isLastActiveAdmin(user)) {
      return res.status(409).json({ error: "The last active admin cannot be demoted" });
    }

    const changedFields = Object.keys(updates).map((field) =>
      field === "passwordHash" ? "password" : field
    );
    user.set(updates);
    await user.save();
    await recordAuditLog(req.user, {
      action: "account.updated",
      entityType: "account",
      entityId: user.id,
      target: user.email,
      changedFields,
    });
    if (Object.prototype.hasOwnProperty.call(updates, "role")) {
      req.app.get("io")?.in(`user:${user.id}`).disconnectSockets(true);
    }
    res.json(publicUser(user));
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }
    next(error);
  }
});

router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID" });
    }
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: "You cannot delete your own signed-in account" });
    }
    const user = await User.findById(req.params.id);
    if (!user || user.isActive === false) return res.status(404).json({ error: "User not found" });
    if (await isLastActiveAdmin(user)) {
      return res.status(409).json({ error: "The last active admin cannot be deleted" });
    }

    await Promise.all([
      Team.updateMany({ members: user._id }, { $pull: { members: user._id } }),
      Project.updateMany({ members: user._id }, { $pull: { members: user._id } }),
      Task.updateMany({ assigneeUserId: user._id }, { $set: { assigneeUserId: null } }),
    ]);
    await User.deleteOne({ _id: user._id });
    req.app.get("io")?.in(`user:${user.id}`).disconnectSockets(true);
    await recordAuditLog(req.user, {
      action: "account.deleted",
      entityType: "account",
      entityId: user.id,
      target: user.email,
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

module.exports = router;
