const cookie = require("cookie");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const User = require("../model/user");
const Team = require("../model/team");
const Task = require("../model/task");
const canAccessTask = require("../utils/canAccessTask");
const logger = require("../utils/logger");
const getAllowedOrigins = require("../utils/corsOrigins");
const createTaskComment = require("./taskComments");
const { getTaskTeamId, notifyTeam, recordTeamActivity, teamRoom, userRoom } = require("./publish");

function socketUser(user) {
  return {
    _id: user._id,
    id: String(user._id),
    email: user.email,
    name: user.name || "",
    role: user.role,
  };
}

function configureSocketServer(server) {
  const io = new Server(server, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = cookie.parse(socket.handshake.headers.cookie || "");
      const authToken = typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token.trim() : "";
      const token = cookies.pulsework_session || authToken;
      if (!token) return next(new Error("Authentication required"));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub).select("_id email name role isActive");
      if (!user || user.isActive === false) return next(new Error("Invalid or expired session"));
      socket.data.user = socketUser(user);
      socket.data.teamIds = await Team.distinct("_id", { members: user._id });
      next();
    } catch (error) {
      if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
        return next(new Error("Invalid or expired session"));
      }
      logger.error("Socket authentication failed", { error: error.message, stack: error.stack });
      next(new Error("Socket authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    socket.join(userRoom(user.id));
    if (user.role === "admin") socket.join("admins");
    socket.join(socket.data.teamIds.map(teamRoom));
    socket.data.commentTimes = [];

    socket.on("join_team", async (input, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      try {
        if (!input || Object.keys(input).some((key) => key !== "teamId")) {
          return respond({ ok: false, error: "Invalid team room request" });
        }
        const teamId = input?.teamId;
        if (!mongoose.isValidObjectId(teamId)) return respond({ ok: false, error: "Invalid team ID" });
        const filter = { _id: teamId };
        if (user.role !== "admin") filter.members = user._id;
        if (!await Team.exists(filter)) return respond({ ok: false, error: "Team access denied" });
        await socket.join(teamRoom(teamId));
        respond({ ok: true });
      } catch (error) {
        logger.error("Could not join requested team room", { error: error.message, stack: error.stack });
        respond({ ok: false, error: "Could not join team room" });
      }
    });

    socket.on("leave_team", async (input, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      if (!mongoose.isValidObjectId(input?.teamId)) return respond({ ok: false, error: "Invalid team ID" });
      await socket.leave(teamRoom(input.teamId));
      respond({ ok: true });
    });

    socket.on("join_task", async (input, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      try {
        if (!input || Object.keys(input).some((key) => key !== "taskId")) {
          return respond({ ok: false, error: "Invalid task room request" });
        }
        const taskId = input?.taskId;
        if (!mongoose.isValidObjectId(taskId)) return respond({ ok: false, error: "Invalid task ID" });
        const task = await Task.findById(taskId);
        if (!task || !await canAccessTask(task, user)) {
          return respond({ ok: false, error: "Task access denied" });
        }
        await socket.join(`task:${taskId}`);
        respond({ ok: true });
      } catch (error) {
        logger.error("Could not join requested task room", { error: error.message, stack: error.stack });
        respond({ ok: false, error: "Could not join task room" });
      }
    });

    socket.on("leave_task", async (input, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      if (!mongoose.isValidObjectId(input?.taskId)) return respond({ ok: false, error: "Invalid task ID" });
      await socket.leave(`task:${input.taskId}`);
      respond({ ok: true });
    });

    socket.on("send_comment", async (input, acknowledge) => {
      const respond = typeof acknowledge === "function" ? acknowledge : () => {};
      try {
        if (!input || Object.keys(input).some((key) => !["taskId", "text"].includes(key))) {
          return respond({ ok: false, error: "Only task ID and comment text are accepted" });
        }
        const now = Date.now();
        socket.data.commentTimes = socket.data.commentTimes.filter((timestamp) => now - timestamp < 60_000);
        if (socket.data.commentTimes.length >= 10) {
          return respond({ ok: false, error: "Too many comments. Please wait a minute." });
        }
        socket.data.commentTimes.push(now);
        const freshUser = await User.findById(user._id).select("_id email name role isActive");
        if (!freshUser || freshUser.isActive === false) {
          socket.disconnect(true);
          return respond({ ok: false, error: "Authentication required" });
        }
        const result = await createTaskComment(input?.taskId, socketUser(freshUser), input?.text);
        if (result.error) return respond({ ok: false, error: result.error });

        const taskId = String(result.task._id);
        const teamId = await getTaskTeamId(result.task);
        const payload = {
          taskId,
          teamId,
          comment: result.comment.toObject({ virtuals: true }),
        };
        payload.comment.id = String(result.comment._id);
        const rooms = ["admins", `task:${taskId}`];
        if (teamId) rooms.push(teamRoom(teamId));
        io.to(rooms).emit("new_comment", payload);
        await recordTeamActivity(io, socketUser(freshUser), {
          teamId,
          taskId: result.task._id,
          action: "commented on",
          target: result.task.title,
        });
        await notifyTeam(io, teamId, freshUser, {
          type: "new_comment",
          message: `${freshUser.name || freshUser.email} commented on ${result.task.title}`,
          taskId: result.task._id,
        });
        respond({ ok: true, comment: payload.comment });
      } catch (error) {
        logger.error("Could not send socket task comment", { error: error.message, stack: error.stack });
        respond({ ok: false, error: "Could not send comment" });
      }
    });

    socket.on("disconnect", (reason) => {
      logger.info("Socket disconnected", { userId: user.id, reason });
    });
  });

  return io;
}

module.exports = configureSocketServer;
