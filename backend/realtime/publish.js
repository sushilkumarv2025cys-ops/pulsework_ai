const ActivityEntry = require("../model/activityEntry");
const Notification = require("../model/notification");
const Project = require("../model/project");
const Team = require("../model/team");
const User = require("../model/user");

const userRoom = (userId) => `user:${userId}`;
const teamRoom = (teamId) => `team:${teamId}`;

function emit(io, rooms, eventName, payload) {
  if (io) io.to(rooms).emit(eventName, payload);
}

async function getTaskTeamId(task) {
  if (!task?.projectId) return null;
  const project = await Project.findById(task.projectId).select("teamId");
  return project ? String(project.teamId) : null;
}

async function serializeRealtimeTask(task) {
  const populated = typeof task.populate === "function"
    ? await task.populate("assigneeUserId", "name")
    : task;
  const result = typeof populated.toObject === "function"
    ? populated.toObject({ virtuals: true })
    : { ...populated };
  const assignee = result.assigneeUserId;
  result.id = String(result._id ?? result.id);
  if (assignee && typeof assignee === "object") {
    result.assigneeUserId = String(assignee._id ?? assignee.id);
    result.assigneeUserName = assignee.name || "";
  } else {
    result.assigneeUserId = assignee ? String(assignee) : null;
    result.assigneeUserName = result.assignee || "";
  }
  delete result.assigneeUserEmail;
  return result;
}

async function publishTask(io, eventName, task, extra = {}, previousTeamId = null) {
  const [teamId, serializedTask] = await Promise.all([
    getTaskTeamId(task),
    serializeRealtimeTask(task),
  ]);
  const rooms = ["admins"];
  if (teamId) rooms.push(teamRoom(teamId));
  if (eventName === "task_assigned" && serializedTask.assigneeUserId) {
    rooms.push(userRoom(serializedTask.assigneeUserId));
  }
  emit(io, rooms, eventName, {
    task: serializedTask,
    taskId: serializedTask.id,
    teamId,
    ...extra,
  });
  if (previousTeamId && previousTeamId !== teamId) {
    emit(io, teamRoom(previousTeamId), "task_removed", {
      taskId: serializedTask.id,
      teamId: previousTeamId,
    });
  }
  return { teamId, task: serializedTask };
}

async function recordTeamActivity(io, actor, { teamId, taskId, action, target }) {
  const entry = await ActivityEntry.create({
    actor: actor.name || actor.email,
    actorUserId: actor._id,
    teamId,
    taskId,
    action,
    target,
  });
  const rooms = ["admins"];
  if (teamId) rooms.push(teamRoom(teamId));
  const payload = typeof entry.toObject === "function" ? entry.toObject({ virtuals: true }) : entry;
  payload.id = String(entry._id ?? entry.id);
  emit(io, rooms, "team_activity", payload);
  return entry;
}

async function createNotification(io, notification) {
  try {
    const saved = await Notification.create(notification);
    const payload = typeof saved.toObject === "function" ? saved.toObject({ virtuals: true }) : saved;
    payload.id = String(saved._id ?? saved.id);
    emit(io, userRoom(saved.userId), "new_notification", payload);
    return saved;
  } catch (error) {
    if (error.code === 11000 && notification.dedupeKey) return null;
    throw error;
  }
}

async function notifyTeam(io, teamId, actor, notification, excludedUserIds = []) {
  if (!teamId) return;
  const [team, admins] = await Promise.all([
    Team.findById(teamId).select("members"),
    User.find({ role: "admin", isActive: { $ne: false } }).select("_id"),
  ]);
  const excludedId = actor?._id ? String(actor._id) : null;
  const recipients = new Set([
    ...(team?.members ?? []).map(String),
    ...admins.map((admin) => String(admin._id)),
  ]);
  recipients.delete(excludedId);
  for (const excludedUserId of excludedUserIds) recipients.delete(String(excludedUserId));
  await Promise.all([...recipients].map((recipientId) => createNotification(io, {
    ...notification,
    userId: recipientId,
    teamId,
    actorUserId: actor?._id ?? null,
  })));
}

async function notifyTaskAssignee(io, task, actor, type, message, teamId) {
  if (!task.assigneeUserId) return;
  const recipientId = String(task.assigneeUserId._id ?? task.assigneeUserId);
  if (actor?._id && recipientId === String(actor._id)) return;
  await createNotification(io, {
    userId: recipientId,
    type,
    message,
    taskId: task._id ?? task.id,
    teamId,
    actorUserId: actor?._id ?? null,
  });
}

async function notifyTeamMembership(io, team, previousMemberIds, actor) {
  const teamId = String(team._id ?? team.id);
  const room = teamRoom(teamId);
  const previous = new Set(previousMemberIds.map(String));
  const current = new Set((team.members ?? []).map((member) => String(member._id ?? member)));
  const added = [...current].filter((memberId) => !previous.has(memberId));
  const removed = [...previous].filter((memberId) => !current.has(memberId));

  if (io) {
    await Promise.all(added.map((memberId) => io.in(userRoom(memberId)).socketsJoin(room)));
    const payload = { teamId, name: team.name, memberIds: [...current] };
    emit(io, ["admins", ...[...current, ...previous].map(userRoom)], "team_membership_updated", payload);
    await Promise.all(removed.map((memberId) =>
      io.in(userRoom(memberId)).socketsLeave(room)
    ));
  }

  for (const userId of added) {
    await createNotification(io, {
      userId,
      type: "team_member_added",
      message: `You were added to ${team.name}`,
      teamId,
      actorUserId: actor?._id ?? null,
    });
  }

  if (added.length > 0) {
    await recordTeamActivity(io, actor, {
      teamId,
      action: "added a member to",
      target: team.name,
    });
  }
}

module.exports = {
  createNotification,
  getTaskTeamId,
  notifyTaskAssignee,
  notifyTeam,
  notifyTeamMembership,
  publishTask,
  recordTeamActivity,
  teamRoom,
  userRoom,
};
