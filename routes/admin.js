const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const Message = require("../models/Message");

const router = express.Router();
const hash = s => crypto.createHash("sha256").update(String(s)).digest();

// Every admin route needs the secret key from ADMIN_KEY
router.use((req, res, next) => {
  const key = process.env.ADMIN_KEY;
  if (!key || key.length < 24 || !crypto.timingSafeEqual(hash(key), hash(req.get("x-admin-key") || ""))) {
    return res.status(401).json({ message: "Admin access denied" });
  }
  next();
});

const wrap = fn => (req, res) => fn(req, res).catch(err => {
  console.error("Admin error:", err);
  res.status(500).json({ message: "Server error" });
});

router.get("/stats", wrap(async (req, res) => {
  const usage = mongoose.connection.collection("usages");
  const since = days => new Date(Date.now() - days * 86400000);
  const [totalUsers, newThisWeek, active, features] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: since(7) } }),
    usage.distinct("user", { at: { $gte: since(7) } }),
    usage.aggregate([
      { $match: { at: { $gte: since(30) }, feature: { $ne: "app_open" } } },
      { $group: { _id: "$feature", opens: { $sum: 1 }, users: { $addToSet: "$user" } } },
      { $project: { opens: 1, users: { $size: "$users" } } },
      { $sort: { opens: -1 } }
    ]).toArray()
  ]);
  res.json({ totalUsers, newThisWeek, activeThisWeek: active.length, features });
}));

router.get("/users", wrap(async (req, res) => {
  // read the raw collection so "suspended" is included
  const users = await User.collection
    .find({}, { projection: { name: 1, email: 1, gender: 1, createdAt: 1, suspended: 1 } })
    .sort({ createdAt: -1 }).toArray();
  res.json({ total: users.length, users });
}));

router.post("/users/:id/suspend", wrap(async (req, res) => {
  const _id = new mongoose.Types.ObjectId(req.params.id);
  const suspended = req.body.suspended === true;
  await User.collection.updateOne({ _id }, { $set: { suspended } });
  if (suspended) {
    const io = req.app.get("io");
    io.sockets.sockets.forEach(s => { if (String(s.userId) === req.params.id) s.disconnect(true); });
  }
  res.json({ message: suspended ? "User suspended" : "User restored" });
}));

router.delete("/users/:id", wrap(async (req, res) => {
  await User.findByIdAndDelete(req.params.id);
  res.json({ message: "User deleted" });
}));

// A reason is required, and every viewing is recorded in "adminlogs"
router.post("/users/:id/messages", wrap(async (req, res) => {
  const reason = String(req.body.reason || "").trim();
  if (!reason) return res.status(400).json({ message: "A reason is required" });
  const id = new mongoose.Types.ObjectId(req.params.id);
  await mongoose.connection.collection("adminlogs").insertOne({ action: "view_messages", user: id, reason, at: new Date() });
  const messages = await Message.find({ $or: [{ sender: id }, { receiver: id }] })
    .sort({ createdAt: -1 }).limit(100)
    .populate("sender receiver", "name").lean();
  res.json({ messages });
}));

// Hides the message from both people; the record is kept as evidence
router.delete("/messages/:id", wrap(async (req, res) => {
  await Message.findByIdAndUpdate(req.params.id, { deletedForEveryone: true });
  res.json({ message: "Message deleted" });
}));

module.exports = router;
