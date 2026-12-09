const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");
const backendRequire = createRequire(path.resolve(__dirname, "../../../backend/package.json"));
const express = backendRequire("express");
const multer = backendRequire("multer");
const mongoose = backendRequire("mongoose");
const Upload = require("../model/upload.cjs");
const Task = require("../../../backend/model/task");
const canAccessTaskRecord = require("../../../backend/utils/canAccessTask");
const canAccessUpload = require("../../../backend/utils/canAccessUpload");
const taskAccessFilter = require("../../../backend/utils/taskAccessFilter");
const cloudinary = require("../../../backend/cloudinaryconfig");
const recordAuditLog = require("../../../backend/utils/recordAuditLog");
const logger = require("../../../backend/utils/logger");

const router = express.Router();
const uploadDirectory = path.resolve(__dirname, "../../files");
fs.mkdirSync(uploadDirectory, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (_req, _file, callback) => callback(null, crypto.randomUUID()),
  }),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 5,
    fields: 1,
    parts: 6,
  },
});

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

function publicUpload(file) {
  return {
    id: file.id,
    originalName: file.originalName,
    mimetype: file.mimetype,
    size: file.size,
    createdAt: file.createdAt,
    taskId: file.taskId ? String(file.taskId) : null,
    ownerId: file.owner ? String(file.owner._id || file.owner) : null,
    ownerEmail: file.ownerEmail || file.owner?.email || "",
  };
}

async function canAccessTask(taskId, user) {
  if (!mongoose.isValidObjectId(taskId)) return false;
  const task = await Task.findById(taskId);
  return canAccessTaskRecord(task, user);
}

async function cleanLocalFiles(files) {
  await Promise.all(files.map((file) => fs.promises.unlink(file.path).catch((error) => {
    if (error.code !== "ENOENT") {
      logger.error("Could not remove a rejected upload", { error: error.message, stack: error.stack });
    }
  })));
}

function uploadToCloudinary(file) {
  return cloudinary.uploader.upload(file.path, {
    resource_type: "auto",
    folder: "pulsework/uploads",
  });
}

async function removeCloudinaryUpload(file) {
  if (!file.cloudinaryPublicId) return;
  const result = await cloudinary.uploader.destroy(file.cloudinaryPublicId, {
    resource_type: file.resourceType || "image",
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary did not delete asset ${file.cloudinaryPublicId}: ${result.result}`);
  }
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    let filter = {};
    if (req.user.role !== "admin") {
      const taskIds = await Task.distinct("_id", await taskAccessFilter(req.user));
      filter = { $or: [{ owner: req.user._id }, { taskId: { $in: taskIds } }] };
    }
    const files = await Upload.find(filter).populate("owner", "email").sort({ createdAt: -1 });
    res.json(files.map(publicUpload));
  })
);

router.post(
  "/",
  (req, res, next) => {
    upload.array("files", 5)(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({
          error: error.code === "LIMIT_FILE_SIZE"
            ? "Each file must be 10 MB or smaller"
            : "Upload up to 5 files at a time without extra form fields",
        });
      }
      if (error) return next(error);
      next();
    });
  },
  asyncHandler(async (req, res) => {
    const files = req.files || [];
    if (files.length === 0) return res.status(400).json({ error: "Select at least one file to upload" });
    const body = req.body || {};
    if (Object.keys(body).some((key) => key !== "taskId")) {
      await cleanLocalFiles(files);
      return res.status(400).json({ error: "Only a task ID may accompany uploaded files" });
    }
    const taskId = typeof body.taskId === "string" && body.taskId.trim() ? body.taskId.trim() : null;
    if (taskId && !mongoose.isValidObjectId(taskId)) {
      await cleanLocalFiles(files);
      return res.status(400).json({ error: "Invalid task ID" });
    }
    if (taskId && !await canAccessTask(taskId, req.user)) {
      await cleanLocalFiles(files);
      return res.status(403).json({ error: "You can only upload to a task assigned to your account" });
    }

    const config = cloudinary.config();
    if (!config.cloud_name || !config.api_key || !config.api_secret) {
      await Promise.all(
        files.map((file) => fs.promises.unlink(file.path).catch((cleanupError) => {
          logger.error("Could not remove an upload after Cloudinary configuration failure", {
            error: cleanupError.message,
            stack: cleanupError.stack,
          });
        }))
      );
      return res.status(503).json({ error: "Cloudinary is not configured on the server" });
    }

    const cloudinaryResults = [];
    let records;
    try {
      for (const file of files) {
        cloudinaryResults.push(await uploadToCloudinary(file));
      }

      records = await Upload.insertMany(
        files.map((file, index) => ({
          originalName: path.win32.basename(file.originalname).slice(0, 255) || "file",
          storageName: file.filename,
          mimetype: file.mimetype || "application/octet-stream",
          size: file.size,
          owner: req.user._id,
          ownerEmail: req.user.email,
          taskId,
          cloudinaryPublicId: cloudinaryResults[index].public_id,
          cloudinarySecureUrl: cloudinaryResults[index].secure_url,
          cloudinaryResourceType: cloudinaryResults[index].resource_type,
        }))
      );
    } catch (error) {
      await Promise.all([
        ...cloudinaryResults.map((result) =>
          cloudinary.uploader.destroy(result.public_id, { resource_type: result.resource_type }).catch((cleanupError) => {
            logger.error("Could not remove an incomplete Cloudinary upload", {
              error: cleanupError.message,
              stack: cleanupError.stack,
            });
          })
        ),
        ...files.map((file) =>
          fs.promises.unlink(file.path).catch((cleanupError) => {
            logger.error("Could not remove an incomplete upload", {
              error: cleanupError.message,
              stack: cleanupError.stack,
            });
          })
        ),
      ]);
      throw error;
    }
    await Promise.all(records.map((file) => recordAuditLog(req.user, {
      action: "file.uploaded",
      entityType: "file",
      entityId: file.id,
      target: file.originalName,
    })));
    res.status(201).json(records.map(publicUpload));
  })
);

router.get(
  "/:id/download",
  asyncHandler(async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid file ID" });
    const file = await Upload.findById(req.params.id);
    if (!file) return res.status(404).json({ error: "File not found" });
    if (!await canAccessUpload(file, req.user)) {
      return res.status(403).json({ error: "You do not have permission to access this file" });
    }

    res.download(path.join(uploadDirectory, file.storageName), file.originalName, async (error) => {
      if (error && !res.headersSent) return next(error);
      if (error) {
        logger.error("File download failed", { error: error.message, stack: error.stack });
        return;
      }
      try {
        await recordAuditLog(req.user, {
          action: "file.downloaded",
          entityType: "file",
          entityId: file.id,
          target: file.originalName,
        });
      } catch (auditError) {
        logger.error("Could not write audit log after file download", {
          error: auditError.message,
          stack: auditError.stack,
        });
      }
    });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid file ID" });
    const file = await Upload.findById(req.params.id);
    if (!file) return res.status(404).json({ error: "File not found" });
    if (req.user.role !== "admin" && String(file.owner) !== req.user.id) {
      return res.status(403).json({ error: "Only the uploader or an admin can delete this file" });
    }

    await removeCloudinaryUpload(file);
    try {
      await fs.promises.unlink(path.join(uploadDirectory, file.storageName));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await file.deleteOne();
    await recordAuditLog(req.user, {
      action: "file.deleted",
      entityType: "file",
      entityId: file.id,
      target: file.originalName,
    });
    res.status(204).end();
  })
);

module.exports = router;
