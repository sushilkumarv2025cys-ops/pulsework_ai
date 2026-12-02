const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const authenticate = require("./middleware/authenticate");
const authRoutes = require("./routes/authRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");

const app = express();
if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET, "utf8") < 32) {
  console.error("JWT_SECRET must be configured with at least 32 characters");
  process.exit(1);
}

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRoutes);
app.use("/api", authenticate);
app.use("/api/employees", employeeRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api", workspaceRoutes);
app.use((err, _req, res, _next) => {
  console.error("API request error:", err);
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ error: err.message });
  }
  res.status(500).json({ error: "Internal server error" });
});

let mongoUri = process.env.MONGO_URI;

if (!mongoUri) {
  console.error("MONGO_URI is not configured");
  process.exit(1);
}

try {
  const uri = new URL(mongoUri);
  if (!uri.pathname || uri.pathname === "/") {
    uri.pathname = "/pulseworks";
    mongoUri = uri.toString();
  }
} catch {
  console.error("MONGO_URI is not a valid MongoDB connection string");
  process.exit(1);
}

mongoose
  .connect(mongoUri)
  .then(() => {
    console.log("MongoDB connected");
    app.listen(process.env.PORT || 5000, () => console.log("Server running"));
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });
