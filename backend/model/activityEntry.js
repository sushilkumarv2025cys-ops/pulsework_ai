const mongoose = require("mongoose");

const activityEntrySchema = new mongoose.Schema({
  actor: { type: String, required: true },
  actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null, index: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
  action: { type: String, required: true },
  target: { type: String, default: "" },
  created_at: { type: Date, default: Date.now },
});

module.exports = mongoose.model("ActivityEntry", activityEntrySchema);
