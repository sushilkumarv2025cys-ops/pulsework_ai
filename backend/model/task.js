const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 5000 },
    status: {
      type: String,
      enum: ["todo", "in_progress", "review", "done"],
      default: "todo",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    assignee: { type: String, default: "Unassigned", maxlength: 120 },
    assigneeUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null, index: true },
    due_date: { type: Date, default: null },
    completed: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);
taskSchema.index({ assigneeUserId: 1, status: 1 });

module.exports = mongoose.model("Task", taskSchema);
