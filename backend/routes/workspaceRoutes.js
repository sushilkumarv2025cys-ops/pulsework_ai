const express = require("express");
const mongoose = require("mongoose");
const ActivityEntry = require("../model/activityEntry");
const Project = require("../model/project");
const Task = require("../model/task");
const Team = require("../model/team");
const TeamMember = require("../model/teamMember");
const User = require("../model/user");
const requireAdmin = require("../middleware/requireAdmin");
const recordAuditLog = require("../utils/recordAuditLog");
const canAccessTask = require("../utils/canAccessTask");
const canUpdateTaskStatus = require("../utils/canUpdateTaskStatus");
const taskAccessFilter = require("../utils/taskAccessFilter");
const {
  notifyTaskAssignee,
  notifyTeam,
  getTaskTeamId,
  publishTask,
  recordTeamActivity,
} = require("../realtime/publish");

const router = express.Router();

const TASK_FIELDS = [
  "title",
  "description",
  "status",
  "priority",
  "assignee",
  "due_date",
  "completed",
  "assigneeUserId",
  "projectId",
];
const USER_EDITABLE_TASK_FIELDS = ["status"];
const TEAM_MEMBER_FIELDS = ["name", "role", "color"];
const ACTIVITY_FIELDS = ["actor", "action", "target"];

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

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

async function serializeTask(task) {
  const populated = typeof task.populate === "function"
    ? await task.populate("assigneeUserId", "name email")
    : task;
  const result = typeof populated.toObject === "function" ? populated.toObject() : { ...populated };
  const assignee = result.assigneeUserId;
  if (assignee && typeof assignee === "object") {
    result.assigneeUserId = String(assignee._id ?? assignee.id);
    result.assigneeUserName = assignee.name || "";
    result.assigneeUserEmail = assignee.email || "";
  } else {
    result.assigneeUserId = assignee ? String(assignee) : null;
    result.assigneeUserName = result.assignee || "";
    result.assigneeUserEmail = "";
  }
  return result;
}

async function validateTaskAssignment(assigneeUserId, projectId) {
  if (!assigneeUserId) return null;
  const project = projectId ? await Project.findById(projectId).select("teamId") : null;
  if (projectId && !project) return "Select a valid project";
  const assignee = await User.findById(assigneeUserId).select("_id role isActive");
  if (!assignee || assignee.isActive === false) return "Select a valid account for this task";
  if (assignee.role === "admin") return null;
  if (!projectId) return "Select a project before assigning a task to a user";

  const isTeamMember = await Team.exists({ _id: project.teamId, members: assigneeUserId });
  return isTeamMember
    ? null
    : "The assignee must belong to the selected project team";
}

router.get(
  "/tasks",
  asyncHandler(async (req, res) => {
    const filter = await taskAccessFilter(req.user);
    const tasks = await Task.find(filter).sort({ created_at: -1 });
    res.json(await Promise.all(tasks.map(serializeTask)));
  })
);

router.get(
  "/tasks/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid task ID" });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    if (!await canAccessTask(task, req.user)) {
      return res.status(403).json({ error: "You can only view tasks in your teams' projects" });
    }
    res.json(await serializeTask(task));
  })
);

router.post(
  "/tasks",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const allowedFields = TASK_FIELDS;
    const taskData = pick(body, allowedFields);
    const unknownField = Object.keys(body).find((field) => !allowedFields.includes(field));
    if (unknownField) {
      return res.status(400).json({ error: `Unsupported task field: ${unknownField}` });
    }
    if (req.user.role === "admin") {
      const hasAssignee = Object.prototype.hasOwnProperty.call(body, "assigneeUserId");
      const assigneeUserId = hasAssignee ? body.assigneeUserId : null;
      if (assigneeUserId === null || assigneeUserId === "") {
        taskData.assigneeUserId = null;
      } else if (
        !mongoose.isValidObjectId(assigneeUserId) ||
        !(await User.exists({ _id: assigneeUserId, isActive: { $ne: false } }))
      ) {
        return res.status(400).json({ error: "Select a valid account for this task" });
      } else {
        taskData.assigneeUserId = assigneeUserId;
      }
    }
    if (taskData.projectId) {
      const project = await Project.findById(taskData.projectId);
      if (!project) {
        return res.status(400).json({ error: "Select a valid project" });
      }
    } else {
      taskData.projectId = null;
    }
    const assignmentError = await validateTaskAssignment(taskData.assigneeUserId, taskData.projectId);
    if (assignmentError) return res.status(400).json({ error: assignmentError });
    if (taskData.status === "done") taskData.completed = true;
    const task = await Task.create(taskData);
    await recordAuditLog(req.user, {
      action: "task.created",
      entityType: "task",
      entityId: task.id,
      target: task.title,
      changedFields: Object.keys(taskData),
    });
    const io = req.app.get("io");
    const published = await publishTask(io, "task_created", task, {
      changedFields: Object.keys(taskData),
    });
    await recordTeamActivity(io, req.user, {
      teamId: published.teamId,
      taskId: task._id,
      action: "created",
      target: task.title,
    });
    if (task.assigneeUserId) {
      await publishTask(io, "task_assigned", task, { changedFields: ["assigneeUserId"] });
      await notifyTaskAssignee(
        io,
        task,
        req.user,
        "task_assigned",
        `You were assigned ${task.title}`,
        published.teamId
      );
      await recordTeamActivity(io, req.user, {
        teamId: published.teamId,
        taskId: task._id,
        action: "assigned",
        target: task.title,
      });
    }
    res.status(201).json(await serializeTask(task));
  })
);

router.patch(
  "/tasks/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid task ID" });
    }
    const body = req.body || {};
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    if (!await canUpdateTaskStatus(task, req.user)) {
      return res.status(403).json({
        error: "You can only update tasks assigned to your account and in your teams' projects",
      });
    }
    const allowedFields = req.user.role === "admin" ? TASK_FIELDS : USER_EDITABLE_TASK_FIELDS;
    const disallowedField = Object.keys(body).find((field) => !allowedFields.includes(field));
    if (disallowedField) {
      return res.status(403).json({
        error: req.user.role === "admin"
          ? `Unsupported task field: ${disallowedField}`
          : "Users can only update task status",
      });
    }
    const previousStatus = task.status;
    const previousAssigneeId = task.assigneeUserId ? String(task.assigneeUserId) : null;
    const previousTeamId = await getTaskTeamId(task);
    const updates = pick(body, allowedFields);
    if (req.user.role === "admin" && Object.prototype.hasOwnProperty.call(updates, "assigneeUserId")) {
      const assigneeUserId = updates.assigneeUserId;
      if (
        assigneeUserId !== null &&
        (!mongoose.isValidObjectId(assigneeUserId) ||
          !(await User.exists({ _id: assigneeUserId, isActive: { $ne: false } })))
      ) {
        return res.status(400).json({ error: "Select a valid account for this task" });
      }
    }
    if (
      req.user.role === "admin" &&
      (Object.prototype.hasOwnProperty.call(updates, "assigneeUserId") ||
        Object.prototype.hasOwnProperty.call(updates, "projectId"))
    ) {
      if (updates.projectId === "") updates.projectId = null;
      const nextAssigneeUserId = Object.prototype.hasOwnProperty.call(updates, "assigneeUserId")
        ? updates.assigneeUserId
        : task.assigneeUserId;
      const nextProjectId = Object.prototype.hasOwnProperty.call(updates, "projectId")
        ? updates.projectId
        : task.projectId;
      if (nextProjectId && !mongoose.isValidObjectId(nextProjectId)) {
        return res.status(400).json({ error: "Select a valid project" });
      }
      if (nextProjectId && !(await Project.exists({ _id: nextProjectId }))) {
        return res.status(400).json({ error: "Select a valid project" });
      }
      const assignmentError = await validateTaskAssignment(nextAssigneeUserId, nextProjectId);
      if (assignmentError) return res.status(400).json({ error: assignmentError });
    }
    if (Object.prototype.hasOwnProperty.call(updates, "status")) {
      updates.completed = updates.status === "done";
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields provided for update" });
    }
    const filter = { _id: req.params.id };
    if (req.user.role !== "admin") filter.assigneeUserId = req.user.id;
    const updatedTask = await Task.findOneAndUpdate(filter, updates, {
      new: true,
      runValidators: true,
    });
    if (!updatedTask) {
      return res.status(403).json({
        error: "You can only update tasks assigned to your account and in your teams' projects",
      });
    }
    await recordAuditLog(req.user, {
      action: "task.updated",
      entityType: "task",
      entityId: updatedTask.id,
      target: updatedTask.title,
      changedFields: Object.keys(updates).map((field) =>
        field === "assigneeUserId" ? "assigned account" : field
      ),
    });
    const changedFields = Object.keys(updates);
    const statusChanged = previousStatus !== updatedTask.status;
    const assigneeChanged = previousAssigneeId !==
      (updatedTask.assigneeUserId ? String(updatedTask.assigneeUserId) : null);
    const io = req.app.get("io");
    const published = await publishTask(
      io,
      statusChanged ? "task_status_changed" : "task_updated",
      updatedTask,
      { changedFields },
      previousTeamId
    );
    if (assigneeChanged) {
      await publishTask(io, "task_assigned", updatedTask, { changedFields: ["assigneeUserId"] });
      if (updatedTask.assigneeUserId) {
        await notifyTaskAssignee(
          io,
          updatedTask,
          req.user,
          "task_assigned",
          `You were assigned ${updatedTask.title}`,
          published.teamId
        );
        await recordTeamActivity(io, req.user, {
          teamId: published.teamId,
          taskId: updatedTask._id,
          action: "assigned",
          target: updatedTask.title,
        });
      } else if (previousAssigneeId) {
        const oldAssigneeTask = { ...updatedTask.toObject(), assigneeUserId: previousAssigneeId };
        await notifyTaskAssignee(
          io,
          oldAssigneeTask,
          req.user,
          "task_details_updated",
          `You are no longer assigned to ${updatedTask.title}`,
          published.teamId
        );
      }
    }
    if (statusChanged) {
      const action = {
        done: "completed",
        in_progress: "started working on",
        review: "sent to review",
        todo: "moved back to",
      }[updatedTask.status];
      await recordTeamActivity(io, req.user, {
        teamId: published.teamId,
        taskId: updatedTask._id,
        action,
        target: updatedTask.title,
      });
      await notifyTeam(io, published.teamId, req.user, {
        type: "task_status_changed",
        message: `${req.user.name || req.user.email} ${action} ${updatedTask.title}`,
        taskId: updatedTask._id,
      });
    }
    if (changedFields.some((field) => !["assigneeUserId", "status", "completed"].includes(field))) {
      await recordTeamActivity(io, req.user, {
        teamId: published.teamId,
        taskId: updatedTask._id,
        action: "updated",
        target: updatedTask.title,
      });
      await notifyTeam(
        io,
        published.teamId,
        req.user,
        {
          type: "task_details_updated",
          message: `Details were updated for ${updatedTask.title}`,
          taskId: updatedTask._id,
        },
        assigneeChanged && updatedTask.assigneeUserId
          ? [updatedTask.assigneeUserId]
          : []
      );
    }
    res.json(await serializeTask(updatedTask));
  })
);

router.delete(
  "/tasks/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid task ID" });
    }
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    const io = req.app.get("io");
    const published = await publishTask(io, "task_deleted", task);
    await recordTeamActivity(io, req.user, {
      teamId: published.teamId,
      taskId: task._id,
      action: "deleted",
      target: task.title,
    });
    await notifyTaskAssignee(
      io,
      task,
      req.user,
      "task_details_updated",
      `${task.title} was deleted`,
      published.teamId
    );
    await recordAuditLog(req.user, {
      action: "task.deleted",
      entityType: "task",
      entityId: task.id,
      target: task.title,
    });
    res.json(task);
  })
);

router.get(
  "/team",
  asyncHandler(async (_req, res) => {
    res.json(await TeamMember.find().sort({ name: 1 }));
  })
);

router.post(
  "/team",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const member = await TeamMember.create({
      ...pick(req.body, TEAM_MEMBER_FIELDS),
      createdBy: req.user._id,
    });
    await recordAuditLog(req.user, {
      action: "team_member.created",
      entityType: "team_member",
      entityId: member.id,
      target: member.name,
      changedFields: Object.keys(pick(req.body, TEAM_MEMBER_FIELDS)),
    });
    res.status(201).json(member);
  })
);

router.patch(
  "/team/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid team member ID" });
    }
    const member = await TeamMember.findById(req.params.id);
    if (!member) return res.status(404).json({ error: "Team member not found" });
    const updates = pick(req.body, TEAM_MEMBER_FIELDS);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields provided for update" });
    }
    const filter = { _id: req.params.id };
    const updatedMember = await TeamMember.findOneAndUpdate(filter, updates, {
      new: true,
      runValidators: true,
    });
    if (!updatedMember) return res.status(404).json({ error: "Team member not found" });
    await recordAuditLog(req.user, {
      action: "team_member.updated",
      entityType: "team_member",
      entityId: updatedMember.id,
      target: updatedMember.name,
      changedFields: Object.keys(updates),
    });
    res.json(updatedMember);
  })
);

router.delete(
  "/team/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid team member ID" });
    }
    const member = await TeamMember.findById(req.params.id);
    if (!member) return res.status(404).json({ error: "Team member not found" });
    const filter = { _id: req.params.id };
    const deletedMember = await TeamMember.findOneAndDelete(filter);
    if (!deletedMember) return res.status(404).json({ error: "Team member not found" });
    await recordAuditLog(req.user, {
      action: "team_member.deleted",
      entityType: "team_member",
      entityId: deletedMember.id,
      target: deletedMember.name,
    });
    res.json(deletedMember);
  })
);

router.get(
  "/activity",
  asyncHandler(async (req, res) => {
    let filter = {};
    if (req.user.role !== "admin") {
      const teamIds = await Team.distinct("_id", { members: req.user._id });
      filter = {
        $or: [
          { actorUserId: req.user._id },
          { teamId: { $in: teamIds } },
        ],
      };
    }
    res.json(await ActivityEntry.find(filter).sort({ created_at: -1 }).limit(12));
  })
);

router.post(
  "/activity",
  asyncHandler(async (req, res) => {
    const details = pick(req.body, ACTIVITY_FIELDS);
    const entry = await ActivityEntry.create({
      ...details,
      actor: req.user.name || req.user.email,
      actorUserId: req.user._id,
    });
    res.status(201).json(entry);
  })
);

module.exports = router;
