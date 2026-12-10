const bcrypt = require("bcryptjs");
const express = require("express");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const User = require("../model/user");
const authenticate = require("../middleware/authenticate");
const requireAdmin = require("../middleware/requireAdmin");
const recordAuditLog = require("../utils/recordAuditLog");

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
const isProduction = process.env.NODE_ENV === "production";
const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

function issueSession(user, res) {
  const token = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.cookie("pulsework_session", token, cookieOptions);
  res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role }, token });
}

router.post(
  "/register",
  loginLimiter,
  async (req, res, next) => {
    try {
      const body = req.body || {};
      const unknownField = Object.keys(body).find((field) => !["email", "password", "name"].includes(field));
      if (unknownField) return res.status(400).json({ error: `Unsupported registration field: ${unknownField}` });
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const name = typeof body.name === "string" ? body.name.trim() : "";

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: "Enter a valid email address" });
      }
      if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
        return res.status(400).json({ error: "Password must be 8–72 bytes long" });
      }
      if (name.length > 120) {
        return res.status(400).json({ error: "Name must be 120 characters or fewer" });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const user = await User.create({ email, passwordHash, name });
      await recordAuditLog(user, {
        action: "account.registered",
        entityType: "account",
        entityId: user.id,
        target: user.email,
      });
      issueSession(user, res);
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ error: "An account with this email already exists" });
      }
      next(error);
    }
  }
);

router.post(
  "/login",
  loginLimiter,
  async (req, res, next) => {
    try {
      const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body.password === "string" ? req.body.password : "";
      const user = await User.findOne({ email, isActive: { $ne: false } }).select("+passwordHash");
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ error: "Incorrect email or password" });
      }
      await recordAuditLog(user, {
        action: "user.login",
        entityType: "authentication",
        target: user.email,
      });
      issueSession(user, res);
    } catch (error) {
      next(error);
    }
  }
);

router.get("/me", authenticate, (req, res) => {
  res.json({ user: { id: req.user.id, email: req.user.email, name: req.user.name, role: req.user.role } });
});

router.get("/users", authenticate, requireAdmin, async (req, res, next) => {
  try {
    const users = await User.find({ isActive: { $ne: false } }).select("_id email name").sort({ email: 1 });
    res.json(users.map((user) => ({ id: user.id, email: user.email, name: user.name })));
  } catch (error) {
    next(error);
  }
});

router.post(
  "/logout",
  authenticate.optional,
  async (req, res, next) => {
    try {
      if (req.user) {
        await recordAuditLog(req.user, {
          action: "user.logout",
          entityType: "authentication",
          target: req.user.email,
        });
        req.app.get("io")?.in(`user:${req.user.id}`).disconnectSockets(true);
      }
      res.clearCookie("pulsework_session", { ...cookieOptions, maxAge: undefined });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
