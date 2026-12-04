const mongoose = require("mongoose");

// one document per bought house; "key" is the number in "Home 7"
const houseSchema = new mongoose.Schema({
  key:   { type: String, required: true, unique: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

module.exports = mongoose.model("House", houseSchema);
