const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const FEATURES = ["app_open", "matching", "messages", "videos", "profile", "world", "map", "camera", "fortress"];

router.post("/", async (req, res) => {
  const { feature } = req.body;
  if (!FEATURES.includes(feature)) return res.status(400).end();
  try {
    await mongoose.connection.collection("usages").insertOne({ user: req.userId, feature, at: new Date() });
    res.status(204).end();
  } catch (err) {
    res.status(500).end();
  }
});

module.exports = router;
