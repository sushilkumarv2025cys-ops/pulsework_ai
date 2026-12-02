const express = require("express");
const ActivityEntry = require("../model/activityEntry");
const Task = require("../model/task");
const TeamMember = require("../model/teamMember");

const router = express.Router();

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

router.get(
  "/tasks",
  asyncHandler(async (_req, res) => {
    res.json(await Task.find().sort({ created_at: -1 }));
  })
);

router.post(
  "/tasks",
  asyncHandler(async (req, res) => {
    const task = await Task.create(req.body);
    res.status(201).json(task);
  })
);

router.patch(
  "/tasks/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json(task);
  })
);

router.delete(
  "/tasks/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json(task);
  })
);

router.get(
  "/team",
  asyncHandler(async (_req, res) => {
    res.json(await TeamMember.find().sort({ name: 1 }));
  })
);

router.post(
  "/team",
  asyncHandler(async (req, res) => {
    const member = await TeamMember.create(req.body);
    res.status(201).json(member);
  })
);

router.get(
  "/activity",
  asyncHandler(async (_req, res) => {
    res.json(await ActivityEntry.find().sort({ created_at: -1 }).limit(12));
  })
);

router.post(
  "/activity",
  asyncHandler(async (req, res) => {
    const entry = await ActivityEntry.create(req.body);
    res.status(201).json(entry);
  })
);

module.exports = router;
