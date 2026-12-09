const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  actorEmail: { type: String, required: true },
  actorRole: { type: String, enum: ["user", "admin"], required: true },
  action: { type: String, required: true, maxlength: 100 },
  entityType: {
    type: String,
    enum: [
      "authentication",
      "account",
      "task",
      "team",
      "project",
      "team_member",
      "directory_entry",
      "file",
      "task_comment",
    ],
    required: true,
  },
  entityId: { type: String, default: "", maxlength: 100 },
  target: { type: String, default: "", maxlength: 500 },
  changedFields: [{ type: String, maxlength: 100 }],
  createdAt: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model("AuditLog", auditLogSchema);
