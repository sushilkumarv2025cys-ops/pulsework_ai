const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const Module = require("node:module");
const { after, before, beforeEach, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");

const userId = "64f000000000000000000001";
const otherUserId = "64f000000000000000000002";
const adminId = "64f000000000000000000003";
const ownTaskId = "64f000000000000000000011";
const otherTaskId = "64f000000000000000000012";
const privateTaskId = "64f000000000000000000013";
const privateProjectId = "64f000000000000000000021";
const teamId = "64f000000000000000000031";
const teamProjectId = "64f000000000000000000022";
const teamTaskId = "64f000000000000000000014";
const teamOwnTaskId = "64f000000000000000000015";
let recordId = 0x70;
let taskRecords;
let notificationRecords;
const socketEvents = [];

function nextMockId() {
  recordId += 1;
  return recordId.toString(16).padStart(24, "0");
}

function makeTask(id, assigneeUserId, projectId = null) {
  return {
    _id: id,
    id,
    title: `Task ${id.slice(-2)}`,
    description: "",
    status: "todo",
    priority: "medium",
    assignee: "Unassigned",
    assigneeUserId,
    projectId,
    completed: false,
  };
}

function matchesTaskFilter(task, filter) {
  if (filter.assigneeUserId && String(task.assigneeUserId) !== String(filter.assigneeUserId)) return false;
  if (
    filter.projectId?.$in &&
    !filter.projectId.$in.some((projectId) => String(projectId) === String(task.projectId))
  ) return false;
  if (filter.$or) {
    return filter.$or.some((condition) => {
      if (condition.projectId === null) {
        return task.projectId === null &&
          (!condition.assigneeUserId || String(task.assigneeUserId) === String(condition.assigneeUserId));
      }
      return condition.projectId?.$in?.some((projectId) => String(projectId) === String(task.projectId)) ?? false;
    });
  }
  return true;
}

const Task = {
  find(filter = {}) {
    const records = [...taskRecords.values()].filter((task) => matchesTaskFilter(task, filter));
    return {
      select() { return this; },
      sort: async () => records,
      then(resolve, reject) { return Promise.resolve(records).then(resolve, reject); },
    };
  },
  findById(id) {
    return taskRecords.get(String(id)) ?? null;
  },
  async findOneAndUpdate(filter, updates) {
    const task = taskRecords.get(String(filter._id));
    if (!task || (filter.assigneeUserId && String(task.assigneeUserId) !== String(filter.assigneeUserId))) return null;
    Object.assign(task, updates);
    return task;
  },
  async findByIdAndDelete(id) {
    const task = taskRecords.get(String(id)) ?? null;
    taskRecords.delete(String(id));
    return task;
  },
  async create(data) {
    const task = { ...data, id: ownTaskId, _id: ownTaskId };
    taskRecords.set(ownTaskId, task);
    return task;
  },
  async exists() {
    return false;
  },
  async updateMany() {
    return { modifiedCount: 0 };
  },
};

const Team = {
  async distinct(_field, filter) {
    return String(filter?.members) === userId ? [teamId] : [];
  },
  async exists(filter) {
    return String(filter?._id) === teamId && String(filter?.members) === userId;
  },
  findById(id) {
    return {
      select: async () => String(id) === teamId
        ? { _id: teamId, members: [userId] }
        : null,
    };
  },
  async create(data) {
    return { ...data, id: "64f000000000000000000051", populate: async function () { return this; } };
  },
};

const Project = {
  async distinct(_field, filter) {
   return filter?.teamId?.$in?.some((id) => String(id) === teamId)
      ? [teamProjectId]
      : [];
  },
  findById(id) {
    if (![privateProjectId, teamProjectId].includes(String(id))) return null;
    const project = String(id) === teamProjectId
      ? { _id: teamProjectId, teamId, members: [] }
      : { _id: privateProjectId, teamId: "64f000000000000000000032", members: [userId] };
    return {
      select: async () => project,
    };
  },
  async exists() {
    return true;
  },
  async countDocuments(filter) {
    return filter?.$or ? 1 : 4;
  },
};

const User = {
  async exists({ _id }) {
    return [userId, otherUserId, adminId].includes(String(_id));
  },
  async create(data) {
    return { ...data, id: "64f000000000000000000052" };
  },
  findById(id) {
    return {
      select: async () => [userId, otherUserId, adminId].includes(String(id))
        ? {
          _id: String(id),
          id: String(id),
          email: `${id}@example.test`,
          name: "Test User",
          role: String(id) === adminId ? "admin" : "user",
          isActive: true,
        }
        : null,
    };
  },
  async countDocuments() {
    return 3;
  },
  find(filter = {}) {
    const rows = filter.role === "admin"
      ? [{ _id: adminId }]
      : (filter._id?.$in ?? []).filter((id) => [userId, otherUserId].includes(String(id))).map((_id) => ({ _id }));
    return { select: async () => rows };
  },
};

const TeamMember = {};
const ActivityEntry = {
  async create(data) {
    const id = nextMockId();
    return { ...data, id, _id: id, toObject() { return { ...this }; } };
  },
};
const TaskComment = {
  find() {
    return { sort: async () => [] };
  },
  async create(data) {
    const id = "64f000000000000000000061";
    return { ...data, id, _id: id, toObject() { return { ...this }; } };
  },
};
const Notification = {
  async create(data) {
    const id = nextMockId();
    const notification = { ...data, id, _id: id, toObject() { return { ...this }; } };
    notificationRecords.set(id, notification);
    return notification;
  },
  find(filter) {
    const rows = [...notificationRecords.values()]
      .filter((entry) => String(entry.userId) === String(filter.userId))
      .sort((a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0));
    return {
      sort() { return this; },
      limit: async () => rows.slice(0, 100),
    };
  },
  async countDocuments(filter) {
    return [...notificationRecords.values()].filter((entry) =>
      String(entry.userId) === String(filter.userId) && entry.readAt === null
    ).length;
  },
  async findOneAndUpdate(filter, updates) {
    const row = notificationRecords.get(String(filter._id));
    if (!row || String(row.userId) !== String(filter.userId)) return null;
    Object.assign(row, updates.$set);
    return row;
  },
  async updateMany(filter, updates) {
    let modifiedCount = 0;
    for (const row of notificationRecords.values()) {
      if (String(row.userId) === String(filter.userId) && row.readAt === null) {
        Object.assign(row, updates.$set);
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  },
};
const mockedModules = new Map([
  [path.resolve(__dirname, "../model/task.js"), Task],
  [path.resolve(__dirname, "../model/team.js"), Team],
  [path.resolve(__dirname, "../model/project.js"), Project],
  [path.resolve(__dirname, "../model/user.js"), User],
  [path.resolve(__dirname, "../model/teamMember.js"), TeamMember],
  [path.resolve(__dirname, "../model/activityEntry.js"), ActivityEntry],
  [path.resolve(__dirname, "../model/taskComment.js"), TaskComment],
  [path.resolve(__dirname, "../model/notification.js"), Notification],
  [path.resolve(__dirname, "../utils/recordAuditLog.js"), async () => {}],
]);
const originalLoad = Module._load;
Module._load = function loadWithMocks(request, parent, isMain) {
  const resolved = Module._resolveFilename(request, parent, isMain);
  if (mockedModules.has(resolved)) return mockedModules.get(resolved);
  return originalLoad.call(this, request, parent, isMain);
};

const workspaceRoutes = require("../routes/workspaceRoutes");
const userRoutes = require("../routes/userRoutes");
const teamRoutes = require("../routes/teamRoutes");
const taskCommentRoutes = require("../routes/taskCommentRoutes");
const dashboardRoutes = require("../routes/dashboardRoutes");
const notificationRoutes = require("../routes/notificationRoutes");
const canAccessTask = require("../utils/canAccessTask");
const canAccessUpload = require("../utils/canAccessUpload");
Module._load = originalLoad;

const originalLoadForAuth = Module._load;
Module._load = function loadAuthWithUserMock(request, parent, isMain) {
  const resolved = Module._resolveFilename(request, parent, isMain);
  if (resolved === path.resolve(__dirname, "../model/user.js")) return User;
  return originalLoadForAuth.call(this, request, parent, isMain);
};
const authenticate = require("../middleware/authenticate");
Module._load = originalLoadForAuth;
const jwtSecret = "test-only-rbac-secret-that-is-long-enough";
process.env.JWT_SECRET = jwtSecret;

const app = express();
app.use(express.json());
app.set("io", {
  to(rooms) {
    return {
      emit(event, payload) {
        socketEvents.push({ rooms, event, payload });
      },
    };
  },
  in() {
    return {
      async socketsJoin() {},
      async socketsLeave() {},
      async disconnectSockets() {},
    };
  },
});
app.use((req, res, next) => {
  const role = req.get("x-test-role");
  if (!role) return res.status(401).json({ error: "Authentication required" });
  const id = role === "admin" ? adminId : userId;
  req.user = { _id: id, id, email: `${role}@example.test`, name: role, role };
  next();
});
app.use("/tasks", taskCommentRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/notifications", notificationRoutes);
app.use(workspaceRoutes);
app.use("/users", userRoutes);
app.use("/teams", teamRoutes);

let server;
let baseUrl;
let authServer;
let authBaseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const authApp = express();
  authApp.use(cookieParser());
  authApp.use(authenticate);
  authApp.get("/whoami", (req, res) => res.json({ id: req.user.id, role: req.user.role }));
  await new Promise((resolve) => {
    authServer = authApp.listen(0, "127.0.0.1", resolve);
  });
  authBaseUrl = `http://127.0.0.1:${authServer.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (authServer) await new Promise((resolve, reject) => authServer.close((error) => error ? reject(error) : resolve()));
});

beforeEach(() => {
  socketEvents.length = 0;
  taskRecords = new Map([
    [ownTaskId, makeTask(ownTaskId, userId)],
    [otherTaskId, makeTask(otherTaskId, otherUserId)],
    [privateTaskId, makeTask(privateTaskId, userId, privateProjectId)],
    [teamTaskId, makeTask(teamTaskId, otherUserId, teamProjectId)],
    [teamOwnTaskId, makeTask(teamOwnTaskId, userId, teamProjectId)],
  ]);
  notificationRecords = new Map([
    ["64f000000000000000000071", {
      id: "64f000000000000000000071",
      _id: "64f000000000000000000071",
      userId,
      type: "task_assigned",
      message: "Assigned a task",
      taskId: teamTaskId,
      teamId,
      actorUserId: adminId,
      readAt: null,
      createdAt: new Date().toISOString(),
    }],
    ["64f000000000000000000072", {
      id: "64f000000000000000000072",
      _id: "64f000000000000000000072",
      userId: otherUserId,
      type: "task_assigned",
      message: "Private notification",
      taskId: otherTaskId,
      teamId: null,
      actorUserId: adminId,
      readAt: null,
      createdAt: new Date().toISOString(),
    }],
  ]);
});

async function request(pathname, { role, method = "GET", body } = {}) {
  const headers = {};
  if (role) headers["x-test-role"] = role;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, data: response.status === 204 ? null : await response.json() };
}

test("unauthenticated requests are denied and users receive all tasks in their teams only", async () => {
  const unauthenticated = await request("/tasks");
  assert.equal(unauthenticated.response.status, 401);

  const ownTasks = await request("/tasks", { role: "user" });
  assert.equal(ownTasks.response.status, 200);
  assert.deepEqual(ownTasks.data.map((task) => task.id), [teamTaskId, teamOwnTaskId]);
  assert.equal(ownTasks.data[0].assigneeUserId, otherUserId);
  assert.equal((await request(`/tasks/${teamTaskId}`, { role: "user" })).response.status, 200);
  assert.equal((await request(`/tasks/${privateTaskId}`, { role: "user" })).response.status, 403);
  assert.equal((await request(`/tasks/${ownTaskId}`, { role: "user" })).response.status, 403);
});

test("JWT authentication ignores client role claims and loads the database role", async () => {
  const missing = await fetch(`${authBaseUrl}/whoami`);
  assert.equal(missing.status, 401);

  const token = jwt.sign({ sub: userId, role: "admin" }, jwtSecret, { expiresIn: "1m" });
  const authenticated = await fetch(`${authBaseUrl}/whoami`, { headers: { cookie: `pulsework_session=${token}` } });
  assert.equal(authenticated.status, 200);
  assert.deepEqual(await authenticated.json(), { id: userId, role: "user" });
});

test("dashboards count only authorized user tasks and all admin tasks", async () => {
  const userSummary = await request("/dashboard/summary", { role: "user" });
  assert.equal(userSummary.response.status, 200);
  assert.equal(userSummary.data.totalTasks, 2);
  assert.equal(userSummary.data.assignedTasks, 1);
  assert.equal(userSummary.data.totalUsers, undefined);

  const adminSummary = await request("/dashboard/summary", { role: "admin" });
  assert.equal(adminSummary.response.status, 200);
  assert.equal(adminSummary.data.totalTasks, 5);
  assert.equal(adminSummary.data.totalUsers, 3);
});

test("users cannot read or edit another user's task, assign tasks, create, or delete tasks", async () => {
  const readOther = await request(`/tasks/${otherTaskId}`, { role: "user" });
  assert.equal(readOther.response.status, 403);

  const editOther = await request(`/tasks/${otherTaskId}`, {
    role: "user",
    method: "PATCH",
    body: { status: "done" },
  });
  assert.equal(editOther.response.status, 403);

  const editTeamMemberStatus = await request(`/tasks/${teamTaskId}`, {
    role: "user",
    method: "PATCH",
    body: { status: "done" },
  });
  assert.equal(editTeamMemberStatus.response.status, 403);

  const editTeamMemberDetails = await request(`/tasks/${teamTaskId}`, {
    role: "user",
    method: "PATCH",
    body: { title: "Not allowed" },
  });
  assert.equal(editTeamMemberDetails.response.status, 403);

  assert.equal((await request(`/tasks/${teamTaskId}`, { role: "user", method: "DELETE" })).response.status, 403);

  const assignTask = await request(`/tasks/${ownTaskId}`, {
    role: "user",
    method: "PATCH",
    body: { assigneeUserId: otherUserId },
  });
  assert.equal(assignTask.response.status, 403);

  assert.equal((await request("/tasks", { role: "user", method: "POST", body: { title: "No" } })).response.status, 403);
  assert.equal((await request(`/tasks/${ownTaskId}`, { role: "user", method: "DELETE" })).response.status, 403);
});

test("users can change only the status of their assigned tasks", async () => {
  const result = await request(`/tasks/${teamOwnTaskId}`, {
    role: "user",
    method: "PATCH",
    body: { status: "done" },
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.data.status, "done");
  assert.equal(result.data.completed, true);
  assert.ok(socketEvents.some((event) =>
    event.event === "task_status_changed" && event.payload.task.id === teamOwnTaskId
  ));

  const editDetails = await request(`/tasks/${teamOwnTaskId}`, {
    role: "user",
    method: "PATCH",
    body: { title: "Changed by user" },
  });
  assert.equal(editDetails.response.status, 403);
});

test("admin assignments to regular users require a project in that user's team", async () => {
  const missingProject = await request("/tasks", {
    role: "admin",
    method: "POST",
    body: { title: "No team", assigneeUserId: userId },
  });
  assert.equal(missingProject.response.status, 400);

  const outsideTeam = await request("/tasks", {
    role: "admin",
    method: "POST",
    body: { title: "Wrong team", assigneeUserId: userId, projectId: privateProjectId },
  });
  assert.equal(outsideTeam.response.status, 400);

  const assigned = await request("/tasks", {
    role: "admin",
    method: "POST",
    body: { title: "Team task", assigneeUserId: userId, projectId: teamProjectId },
  });
  assert.equal(assigned.response.status, 201);
  assert.equal(assigned.data.assigneeUserId, userId);
  const assignmentEvent = socketEvents.find((event) =>
    event.event === "task_assigned" &&
    event.rooms.includes(`user:${userId}`)
  );
  assert.ok(assignmentEvent);
  assert.equal("assigneeUserEmail" in assignmentEvent.payload.task, false);
  assert.ok(socketEvents.some((event) =>
    event.event === "new_notification" && String(event.payload.userId) === userId
  ));

  const updated = await request(`/tasks/${ownTaskId}`, {
    role: "admin",
    method: "PATCH",
    body: { priority: "high" },
  });
  assert.equal(updated.response.status, 200);
  assert.ok(socketEvents.some((event) => event.event === "task_updated"));
  assert.ok([...notificationRecords.values()].some((notification) =>
    notification.type === "task_details_updated" && String(notification.userId) === userId
  ));
});

test("users cannot create or manage accounts, teams, or task comments for another user's task", async () => {
  assert.equal((await request("/users", { role: "user", method: "POST", body: { email: "new@example.test" } })).response.status, 403);
  assert.equal((await request("/users/64f000000000000000000041", { role: "user", method: "PATCH", body: { role: "admin" } })).response.status, 403);
  assert.equal((await request("/users/64f000000000000000000041", { role: "user", method: "DELETE" })).response.status, 403);
  assert.equal((await request("/teams", { role: "user", method: "POST", body: { name: "No" } })).response.status, 403);

  const comments = await request(`/tasks/${otherTaskId}/comments`, { role: "user" });
  assert.equal(comments.response.status, 403);
  const teamComments = await request(`/tasks/${teamTaskId}/comments`, { role: "user" });
  assert.equal(teamComments.response.status, 200);
  const newComment = await request(`/tasks/${teamTaskId}/comments`, {
    role: "user",
    method: "POST",
    body: { text: "Progress update" },
  });
  assert.equal(newComment.response.status, 201);
  assert.ok(socketEvents.some((event) =>
    event.event === "new_comment" && event.payload.taskId === teamTaskId
  ));
});

test("admins can view and manage workspace tasks", async () => {
  const allTasks = await request("/tasks", { role: "admin" });
  assert.equal(allTasks.response.status, 200);
  assert.equal(allTasks.data.length, 5);

  const edited = await request(`/tasks/${otherTaskId}`, {
    role: "admin",
    method: "PATCH",
    body: { title: "Admin update" },
  });
  assert.equal(edited.response.status, 200);
  assert.equal(edited.data.title, "Admin update");

  const deleted = await request(`/tasks/${otherTaskId}`, { role: "admin", method: "DELETE" });
  assert.equal(deleted.response.status, 200);

  const createdTeam = await request("/teams", {
    role: "admin",
    method: "POST",
    body: { name: "Engineering", description: "Product team", members: [userId] },
  });
  assert.equal(createdTeam.response.status, 201);
  assert.ok([...notificationRecords.values()].some((notification) =>
    notification.type === "team_member_added" && String(notification.userId) === userId
  ));

  const createdAccount = await request("/users", {
    role: "admin",
    method: "POST",
    body: { name: "New Admin", email: "new-admin@example.test", password: "password-123", role: "admin" },
  });
  assert.equal(createdAccount.response.status, 201);
  assert.equal(createdAccount.data.role, "admin");
  assert.equal("passwordHash" in createdAccount.data, false);
});

test("notifications persist per user and users cannot mark another account's notification as read", async () => {
  const inbox = await request("/notifications", { role: "user" });
  assert.equal(inbox.response.status, 200);
  assert.equal(inbox.data.unreadCount, 1);
  assert.equal(inbox.data.notifications.length, 1);

  const markAllRead = await request("/notifications/read-all", {
    role: "user",
    method: "PATCH",
  });
  assert.equal(markAllRead.response.status, 200);
  assert.equal(markAllRead.data.updatedCount, 1);

  const inboxAfterMarkAll = await request("/notifications", { role: "user" });
  assert.equal(inboxAfterMarkAll.response.status, 200);
  assert.equal(inboxAfterMarkAll.data.unreadCount, 0);
  assert.ok(inboxAfterMarkAll.data.notifications.every((notification) => notification.readAt !== null));

  const markOwnRead = await request("/notifications/64f000000000000000000071/read", {
    role: "user",
    method: "PATCH",
  });
  assert.equal(markOwnRead.response.status, 200);

  const markOtherRead = await request("/notifications/64f000000000000000000072/read", {
    role: "user",
    method: "PATCH",
  });
  assert.equal(markOtherRead.response.status, 404);
});

test("team membership is required for task and attached-file access", async () => {
  const privateTask = taskRecords.get(privateTaskId);
  const regularUser = { id: userId, _id: userId, role: "user" };
  const adminUser = { id: adminId, _id: adminId, role: "admin" };

  assert.equal(await canAccessTask(privateTask, regularUser), false);
  assert.equal(await canAccessTask(taskRecords.get(ownTaskId), regularUser), false);
  assert.equal(await canAccessTask(taskRecords.get(teamTaskId), regularUser), true);
  assert.equal(await canAccessUpload({ owner: otherUserId, taskId: privateTaskId }, regularUser), false);
  assert.equal(await canAccessUpload({ owner: otherUserId, taskId: ownTaskId }, regularUser), false);
  assert.equal(await canAccessUpload({ owner: otherUserId, taskId: teamTaskId }, regularUser), true);
  assert.equal(await canAccessUpload({ owner: otherUserId, taskId: privateTaskId }, adminUser), true);
});
