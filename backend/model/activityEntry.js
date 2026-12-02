const mongoose = require("mongoose");

const activityEntrySchema = new mongoose.Schema({
  actor: { type: String, required: true },
  action: { type: String, required: true },
  target: { type: String, default: "" },
  created_at: { type: Date, default: Date.now },
});

module.exports = mongoose.model("ActivityEntry", activityEntrySchema);
