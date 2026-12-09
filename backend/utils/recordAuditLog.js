const AuditLog = require("../model/auditLog");

async function recordAuditLog(actor, event) {
  await AuditLog.create({
    actorId: actor._id,
    actorEmail: actor.email,
    actorRole: actor.role,
    ...event,
  });
}

module.exports = recordAuditLog;
