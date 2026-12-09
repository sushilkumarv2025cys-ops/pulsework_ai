const express = require("express");
const AuditLog = require("../model/auditLog");
const requireAdmin = require("../middleware/requireAdmin");

const router = express.Router();

router.get("/", requireAdmin, async (req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json(logs);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
