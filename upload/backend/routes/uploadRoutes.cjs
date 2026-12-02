const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");
const backendRequire = createRequire(path.resolve(__dirname, "../../../backend/package.json"));
const express = backendRequire("express");
const multer = backendRequire("multer");
const Upload = require("../model/upload.cjs");
const cloudinary = require("../../../backend/cloudinaryconfig");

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

    const config = cloudinary.config();
    if (!config.cloud_name || !config.api_key || !config.api_secret) {
      await Promise.all(
        files.map((file) => fs.promises.unlink(file.path).catch((cleanupError) => {
          console.error("Could not remove an upload after Cloudinary configuration failure:", cleanupError);
        }))
      );
      return res.status(503).json({ error: "Cloudinary is not configured on the server" });
    }

    const cloudinaryResults = [];
    try {
      for (const file of files) {
        cloudinaryResults.push(await uploadToCloudinary(file));
      }

      const records = await Upload.insertMany(
        files.map((file, index) => ({
          originalName: path.win32.basename(file.originalname).slice(0, 255) || "file",
          storageName: file.filename,
          mimetype: file.mimetype || "application/octet-stream",
          size: file.size,
          owner: req.user._id,
          cloudinaryPublicId: cloudinaryResults[index].public_id,
          cloudinarySecureUrl: cloudinaryResults[index].secure_url,
          cloudinaryResourceType: cloudinaryResults[index].resource_type,
        }))
      );
      res.status(201).json(records.map(publicUpload));
    } catch (error) {
      await Promise.all([
        ...cloudinaryResults.map((result) =>
          cloudinary.uploader.destroy(result.public_id, { resource_type: result.resource_type }).catch((cleanupError) => {
            console.error("Could not remove an incomplete Cloudinary upload:", cleanupError);
          })
        ),
        ...files.map((file) =>
          fs.promises.unlink(file.path).catch((cleanupError) => {
            console.error("Could not remove an incomplete upload:", cleanupError);
          })
        ),
      ]);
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

    await removeCloudinaryUpload(file);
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
