const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const Module = require("node:module");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const { io: connectSocket } = require("socket.io-client");

const userId = "64f000000000000000000001";
const secondUserId = "64f000000000000000000002";
const adminId = "64f000000000000000000003";
const teamId = "64f000000000000000000031";
const otherTeamId = "64f000000000000000000032";
const teamProjectId = "64f000000000000000000022";
const privateProjectId = "64f000000000000000000023";
const teamTaskId = "64f000000000000000000014";
const privateTaskId = "64f000000000000000000015";
const jwtSecret = "socket-test-secret-with-at-least-thirty-two-characters";
process.env.JWT_SECRET = jwtSecret;

const user = {
  _id: userId,
  id: userId,
  name: "Team User",
  email: "team@example.test",
  role: "user",
  isActive: true,
};
const secondUser = {
  ...user,
  _id: secondUserId,
  id: secondUserId,
  email: "second@example.test",
  name: "Second User",
};
let savedComments = 0;

const User = {
  findById(id) {
    return {
      select: async () => String(id) === userId
        ? user
        : String(id) === secondUserId
          ? secondUser
          : null,
    };
  },
  find() {
    return { select: async () => [{ _id: adminId }] };
  },
};

const Team = {
  async distinct(_field, filter) {
    return [userId, secondUserId].includes(String(filter?.members)) ? [teamId] : [];
  },
  async exists(filter) {
    return String(filter?._id) === teamId &&
      [userId, secondUserId].includes(String(filter?.members));
  },
  findById(id) {
    return {
      select: async () => String(id) === teamId
        ? { _id: teamId, members: [userId, secondUserId] }
        : null,
    };
  },
};

const tasks = new Map([
  [teamTaskId, { _id: teamTaskId, projectId: teamProjectId, title: "Team task" }],
  [privateTaskId, { _id: privateTaskId, projectId: privateProjectId, title: "Private task" }],
]);
const Task = { async findById(id) { return tasks.get(String(id)) ?? null; } };
const Project = {
  findById(id) {
    const project = String(id) === teamProjectId
      ? { _id: teamProjectId, teamId }
      : { _id: privateProjectId, teamId: otherTeamId };
    return { select: async () => project };
  },
};
const TaskComment = {
  async create(data) {
    const id = `64f0000000000000000000${String(++savedComments).padStart(2, "0")}`;
    return {
      ...data,
      _id: id,
      id,
      createdAt: new Date(),
      toObject() { return { ...this }; },
    };
  },
};
const ActivityEntry = {
  async create(data) {
    const id = "64f000000000000000000081";
    return { ...data, _id: id, id, toObject() { return { ...this }; } };
  },
};
const Notification = {
  async create(data) {
    const id = "64f000000000000000000082";
    return { ...data, _id: id, id, toObject() { return { ...this }; } };
  },
};
const mockModels = new Map([
  [path.resolve(__dirname, "../model/user.js"), User],
  [path.resolve(__dirname, "../model/team.js"), Team],
  [path.resolve(__dirname, "../model/task.js"), Task],
  [path.resolve(__dirname, "../model/project.js"), Project],
  [path.resolve(__dirname, "../model/taskComment.js"), TaskComment],
  [path.resolve(__dirname, "../model/activityEntry.js"), ActivityEntry],
  [path.resolve(__dirname, "../model/notification.js"), Notification],
  [path.resolve(__dirname, "../utils/recordAuditLog.js"), async () => {}],
]);
const originalLoad = Module._load;
Module._load = function loadSocketModels(request, parent, isMain) {
  const resolved = Module._resolveFilename(request, parent, isMain);
  if (mockModels.has(resolved)) return mockModels.get(resolved);
  return originalLoad.call(this, request, parent, isMain);
};
const configureSocketServer = require("../realtime/socketServer");
Module._load = originalLoad;

let server;
let ioServer;
let origin;
let client;
let secondClient;

before(async () => {
  server = http.createServer();
  ioServer = configureSocketServer(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  client?.disconnect();
  secondClient?.disconnect();
  await new Promise((resolve) => ioServer.close(resolve));
});

function waitForConnection(socket) {
  return new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
}

function emitAck(socket, event, input) {
  return new Promise((resolve) => socket.emit(event, input, resolve));
}

test("socket connections authenticate with the session cookie and enforce team/task room membership", async () => {
  const token = jwt.sign({ sub: userId }, jwtSecret, { expiresIn: "1m" });
  client = connectSocket(origin, {
    autoConnect: false,
    reconnection: false,
    extraHeaders: { Cookie: `pulsework_session=${token}` },
  });
  const connected = waitForConnection(client);
  client.connect();
  await connected;
  secondClient = connectSocket(origin, {
    autoConnect: false,
    reconnection: false,
    extraHeaders: {
      Cookie: `pulsework_session=${jwt.sign({ sub: secondUserId }, jwtSecret, { expiresIn: "1m" })}`,
    },
  });
  const secondConnected = waitForConnection(secondClient);
  secondClient.connect();
  await secondConnected;

  const unauthorizedTeam = await emitAck(client, "join_team", { teamId: otherTeamId });
  assert.deepEqual(unauthorizedTeam, { ok: false, error: "Team access denied" });

  const authorizedTeam = await emitAck(client, "join_team", { teamId });
  assert.deepEqual(authorizedTeam, { ok: true });

  const unauthorizedTask = await emitAck(client, "join_task", { taskId: privateTaskId });
  assert.deepEqual(unauthorizedTask, { ok: false, error: "Task access denied" });

  const authorizedTask = await emitAck(client, "join_task", { taskId: teamTaskId });
  assert.deepEqual(authorizedTask, { ok: true });

  const forbiddenComment = await emitAck(client, "send_comment", {
    taskId: privateTaskId,
    text: "Not allowed",
  });
  assert.deepEqual(forbiddenComment, {
    ok: false,
    error: "You can only comment on tasks in your teams' projects",
  });

  const receivedComment = new Promise((resolve) => client.once("new_comment", resolve));
  const teamMemberReceivesComment = new Promise((resolve) =>
    secondClient.once("new_comment", resolve)
  );
  const commentResult = await emitAck(client, "send_comment", {
    taskId: teamTaskId,
    text: "Progress update",
  });
  assert.equal(commentResult.ok, true);
  assert.equal((await receivedComment).comment.text, "Progress update");
  assert.equal((await teamMemberReceivesComment).comment.text, "Progress update");
});

test("socket connections without the JWT cookie are rejected", async () => {
  const unauthenticated = connectSocket(origin, {
    autoConnect: false,
    reconnection: false,
    transports: ["websocket"],
  });
  const rejected = new Promise((resolve) => {
    unauthenticated.once("connect_error", (error) => resolve(error));
  });
  unauthenticated.connect();
  const error = await rejected;
  assert.match(error.message, /Authentication required/);
  unauthenticated.disconnect();
});
