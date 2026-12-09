const mongoose = require("mongoose");

const uploadSchema = new mongoose.Schema({
  originalName: { type: String, required: true },
  storageName: { type: String, required: true, unique: true },
  cloudinaryPublicId: { type: String },
  cloudinarySecureUrl: { type: String },
  cloudinaryResourceType: { type: String },
  mimetype: { type: String, required: true },
  size: { type: Number, required: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  ownerEmail: { type: String, default: "" },
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null, index: true },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Upload", uploadSchema);
