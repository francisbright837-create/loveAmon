const express = require("express");
const FortressScore = require("../models/FortressScore");
const User = require("../models/User");

const router = express.Router();

// the 10 players on the highest level (ties: more souls first), plus where I stand
router.get("/top", async (req, res) => {
  try {
    const rows = await FortressScore.find({}).sort({ bestLevel: -1, souls: -1, updatedAt: 1 }).limit(10).lean();
    const mine = await FortressScore.findOne({ user: req.userId }).lean();
    let rank = null;
    if (mine) {
      rank = 1 + await FortressScore.countDocuments({
        $or: [{ bestLevel: { $gt: mine.bestLevel } }, { bestLevel: mine.bestLevel, souls: { $gt: mine.souls } }],
      });
    }
    res.json({
      top: rows.map(r => ({ name: r.name, level: r.bestLevel, souls: r.souls, me: String(r.user) === String(req.userId) })),
      me: mine ? { level: mine.bestLevel, souls: mine.souls, rank } : null,
    });
  } catch (err) {
    console.error("Fortress top error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// my best level only ever goes up. The game is played in the browser, so a big jump is capped to keep the board honest.
router.put("/score", async (req, res) => {
  try {
    let level = Math.floor(Number(req.body && req.body.level));
    let souls = Math.floor(Number(req.body && req.body.souls));
    if (!Number.isFinite(level) || level < 1 || level > 999) return res.status(400).json({ message: "Bad level" });
    if (!Number.isFinite(souls) || souls < 0) souls = 0;
    souls = Math.min(souls, 10000000);

    const cur = await FortressScore.findOne({ user: req.userId });
    const prev = cur ? cur.bestLevel : 0;
    level = Math.min(level, prev + (prev ? 5 : 60));   // no huge jumps

    if (cur && level < cur.bestLevel) return res.json({ level: cur.bestLevel, souls: cur.souls });
    if (cur && level === cur.bestLevel && souls <= cur.souls) return res.json({ level: cur.bestLevel, souls: cur.souls });

    const u = await User.findById(req.userId).select("name").lean();
    const saved = await FortressScore.findOneAndUpdate(
      { user: req.userId },
      { $set: { bestLevel: level, souls, name: (u && u.name) || "Player" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ level: saved.bestLevel, souls: saved.souls });
  } catch (err) {
    console.error("Fortress score error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
