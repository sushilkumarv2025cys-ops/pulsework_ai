const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });
const http = require("node:http");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");
const logger = require("./utils/logger");
const { securityHeaders, sanitizeMongoInput } = require("./middleware/security");
const authenticate = require("./middleware/authenticate");
const authRoutes = require("./routes/authRoutes");
const auditLogRoutes = require("./routes/auditLogRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const projectRoutes = require("./routes/projectRoutes");
const taskCommentRoutes = require("./routes/taskCommentRoutes");
const teamRoutes = require("./routes/teamRoutes");
const userRoutes = require("./routes/userRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");
const aiRoutes = require("./routes/aiRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const configureSocketServer = require("./realtime/socketServer");
const { startDeadlineNotifications } = require("./realtime/deadlineNotifications");

const app = express();
app.set("trust proxy", 1);
const server = http.createServer(app);
const io = configureSocketServer(server);
app.set("io", io);
app.disable("x-powered-by");

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET, "utf8") < 32) {
  logger.error("JWT_SECRET must be configured with at least 32 characters");
  process.exit(1);
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Too many requests. Please try again later." }),
});

app.use(securityHeaders);
app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(sanitizeMongoInput);
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api", apiLimiter);
app.use("/api/auth", authRoutes);
app.use("/api", authenticate);
app.use("/api/audit-logs", auditLogRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/users", userRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskCommentRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api", workspaceRoutes);
app.use((err, _req, res, _next) => {
  logger.error("API request error", { error: err.message, stack: err.stack });
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ error: err.message });
  }
  res.status(500).json({ error: "Internal server error" });
});

let mongoUri = process.env.MONGO_URI;

if (!mongoUri) {
  logger.error("MONGO_URI is not configured");
  process.exit(1);
}

try {
  const uri = new URL(mongoUri);
  if (!uri.pathname || uri.pathname === "/") {
    uri.pathname = "/pulseworks";
    mongoUri = uri.toString();
  }
} catch {
  logger.error("MONGO_URI is not a valid MongoDB connection string");
  process.exit(1);
}

mongoose
  .connect(mongoUri, { family: 4, serverSelectionTimeoutMS: 10000 })
  .then(() => {
    logger.info("MongoDB connected", { database: mongoose.connection.name });
    startDeadlineNotifications(io);
    server.listen(process.env.PORT || 5000, () => logger.info("Server running", {
      port: process.env.PORT || 5000,
    }));
  })
  .catch((err) => {
    logger.error("MongoDB connection error", { error: err.message, stack: err.stack });
    process.exit(1);
  });


