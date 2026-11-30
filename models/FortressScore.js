const mongoose = require("mongoose");

// one row per player: the highest Fortress of Embers level they have reached
const fortressScoreSchema = new mongoose.Schema({
  user:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  name:      { type: String, default: "Player" },
  bestLevel: { type: Number, default: 1 },
  souls:     { type: Number, default: 0 },
}, { timestamps: true });

fortressScoreSchema.index({ bestLevel: -1, souls: -1, updatedAt: 1 });

module.exports = mongoose.model("FortressScore", fortressScoreSchema);
