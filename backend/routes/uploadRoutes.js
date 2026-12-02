const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const Upload = require("../model/upload");

const router = express.Router();
const uploadDirectory = path.resolve(__dirname, "../../upload");
fs.mkdirSync(uploadDirectory, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (_req, _file, callback) => callback(null, crypto.randomUUID()),
  }),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 5,
    fields: 0,
    parts: 5,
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
  };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const files = await Upload.find({ owner: req.user._id }).sort({ createdAt: -1 });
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

    try {
      const records = await Upload.insertMany(
        files.map((file) => ({
          originalName: path.win32.basename(file.originalname).slice(0, 255) || "file",
          storageName: file.filename,
          mimetype: file.mimetype || "application/octet-stream",
          size: file.size,
          owner: req.user._id,
        }))
      );
      res.status(201).json(records.map(publicUpload));
    } catch (error) {
      await Promise.all(
        files.map((file) =>
          fs.promises.unlink(file.path).catch((cleanupError) => {
            console.error("Could not remove an incomplete upload:", cleanupError);
          })
        )
      );
      throw error;
    }
  })
);

router.get(
  "/:id/download",
  asyncHandler(async (req, res, next) => {
    const file = await Upload.findOne({ _id: req.params.id, owner: req.user._id });
    if (!file) return res.status(404).json({ error: "File not found" });

    res.download(path.join(uploadDirectory, file.storageName), file.originalName, (error) => {
      if (error && !res.headersSent) next(error);
      else if (error) console.error("File download failed:", error);
    });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const file = await Upload.findOne({ _id: req.params.id, owner: req.user._id });
    if (!file) return res.status(404).json({ error: "File not found" });

    try {
      await fs.promises.unlink(path.join(uploadDirectory, file.storageName));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await file.deleteOne();
    res.status(204).end();
  })
);

module.exports = router;
