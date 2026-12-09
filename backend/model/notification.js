const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: [
        "task_assigned",
        "task_details_updated",
        "task_status_changed",
        "deadline_approaching",
        "new_comment",
        "team_member_added",
      ],
      required: true,
    },
    message: { type: String, required: true, maxlength: 300 },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    dedupeKey: { type: String, unique: true, sparse: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
