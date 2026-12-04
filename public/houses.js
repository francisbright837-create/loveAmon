const express = require("express");
const House = require("../models/House");

const router = express.Router();
const MAX_HOUSES = 3;   // per player

// everyone can see who owns what
router.get("/", async (req, res) => {
  try {
    const list = await House.find().populate("owner", "name").lean();
    res.json(list.map(h => ({ key: h.key, owner: h.owner ? { _id: h.owner._id, name: h.owner.name } : null })));
  } catch (err) {
    console.error("List houses error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// buy a house (first come, first served)
router.post("/:key/buy", async (req, res) => {
  try {
    const n = parseInt(req.params.key, 10);
    if (!Number.isInteger(n) || n < 1 || n > 99) return res.status(400).json({ message: "No such house" });
    if (await House.countDocuments({ owner: req.userId }) >= MAX_HOUSES) {
      return res.status(400).json({ message: "You can own up to " + MAX_HOUSES + " houses" });
    }
    await House.create({ key: String(n), owner: req.userId });
    res.status(201).json({ key: String(n), owner: req.userId });
  } catch (err) {
    if (err && err.code === 11000) return res.status(409).json({ message: "Someone just bought this house" });
    console.error("Buy house error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
