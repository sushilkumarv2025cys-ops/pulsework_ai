const mongoose = require("mongoose");

const teamMemberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  role: { type: String, default: "Member" },
  color: { type: String, default: "#F59E0B" },
  tasks_completed: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
});

module.exports = mongoose.model("TeamMember", teamMemberSchema);
