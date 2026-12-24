const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");

const router = express.Router();
const client = new OAuth2Client();

router.get("/config", (req, res) => res.json({ clientId: process.env.GOOGLE_CLIENT_ID || "" }));

router.post("/", async (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ message: "Google sign-in is not set up" });
    let p;
    try {
      const ticket = await client.verifyIdToken({ idToken: req.body.credential, audience: process.env.GOOGLE_CLIENT_ID });
      p = ticket.getPayload();
    } catch (e) {
      return res.status(401).json({ message: "Google sign-in failed" });
    }
    if (!p.email_verified) return res.status(401).json({ message: "Google email is not verified" });

    const email = p.email.toLowerCase();
    let user = await User.findOne({ email });
    if (user) {
      // your site does not verify emails, so never merge into a password account automatically
      const raw = await User.collection.findOne({ _id: user._id });
      if (raw.googleId !== p.sub) return res.status(409).json({ message: "This email already has an account. Log in with your password." });
      if (raw.suspended) return res.status(403).json({ message: "Account suspended" });
    } else {
      const password = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
      user = await User.create({ name: (p.name || email.split("@")[0]).replace(/[<>]/g, ""), email, password });
      await User.collection.updateOne({ _id: user._id }, { $set: { googleId: p.sub } });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, bio: user.bio || "", profilePicture: user.profilePicture || "" } });
  } catch (err) {
    console.error("GOOGLE LOGIN ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
