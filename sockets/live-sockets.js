// Live streaming: signalling + viewer count + live comments. The video itself goes phone-to-phone (WebRTC),
// so it is meant for small audiences (MAX_VIEWERS watchers per stream).
// Add ONE line to server.js, after the line that creates `io`:   require("./sockets/live")(io);
const jwt = require("jsonwebtoken");
// find the User model wherever this file was placed (only used to show the streamer's name)
let User = null;
for (const p of ["../models/User", "./models/User", "../../models/User", "../models/user"]) { try { User = require(p); break; } catch (e) { /* try the next place */ } }

const MAX_VIEWERS = 8;

module.exports = function (io) {
  const streams = new Map();   // broadcaster user id -> { id, name, title, sid, viewers:Set(socket ids), startedAt }

  const room = (id) => "live:" + id;
  const summary = (s) => ({ id: s.id, name: s.name, title: s.title, viewers: s.viewers.size });
  const clean = (t, n) => (typeof t === "string" ? t.replace(/[<>]/g, "").trim().slice(0, n) : "");

  io.on("connection", (socket) => {
    let uid = null, name = "Someone";
    try { uid = jwt.verify(socket.handshake.auth && socket.handshake.auth.token, process.env.JWT_SECRET).id; } catch (e) { return; }
    if (User) User.findById(uid).select("name").lean().then((u) => { if (u && u.name) name = u.name; }).catch(() => {});

    let watching = null, lastComment = 0;          // id of the stream I watch
    const mine = () => streams.get(uid);

    function endStream(s) {
      io.to(room(s.id)).emit("live:ended");
      streams.delete(s.id);
      const members = io.sockets.adapter.rooms.get(room(s.id));          // works on Socket.IO 3 and 4
      if (members) [...members].forEach((sid) => { const so = io.sockets.sockets.get(sid); if (so) so.leave(room(s.id)); });
    }
    function leaveWatching() {
      const s = watching && streams.get(watching);
      if (s && s.viewers.delete(socket.id)) io.to(room(s.id)).emit("live:count", s.viewers.size);
      if (s) socket.leave(room(s.id));
      watching = null;
    }

    socket.on("live:list", (cb) => { if (typeof cb === "function") cb([...streams.values()].map(summary)); });

    socket.on("live:start", (d, cb) => {
      if (typeof cb !== "function") return;
      if (mine()) endStream(mine());
      const s = { id: uid, name, title: clean(d && d.title, 60) || name + "'s live", sid: socket.id, viewers: new Set(), startedAt: Date.now() };
      streams.set(uid, s);
      socket.join(room(uid));
      cb({ ok: true, title: s.title });
    });

    socket.on("live:watch", (d, cb) => {
      if (typeof cb !== "function") return;
      const s = streams.get(String(d && d.id));
      if (!s) return cb({ error: "This live has ended" });
      if (s.id === uid) return cb({ error: "This is your own live" });
      if (s.viewers.size >= MAX_VIEWERS && !s.viewers.has(socket.id)) return cb({ error: "This live is full right now" });
      leaveWatching();
      watching = s.id; s.viewers.add(socket.id); socket.join(room(s.id));
      io.to(room(s.id)).emit("live:count", s.viewers.size);
      io.to(s.sid).emit("live:viewer", { viewerId: socket.id });          // the streamer's phone now sends video to this viewer
      cb({ ok: true, title: s.title, name: s.name, count: s.viewers.size });
    });

    // only a streamer and their own viewers may talk to each other
    socket.on("live:signal", (d) => {
      if (!d || typeof d.to !== "string") return;
      const s = mine(), v = watching && streams.get(watching);
      const ok = (s && s.viewers.has(d.to)) || (v && v.sid === d.to);
      if (ok) io.to(d.to).emit("live:signal", { from: socket.id, data: d.data });
    });

    socket.on("live:comment", (d) => {
      const s = mine() || (watching && streams.get(watching));
      const text = clean(d && d.text, 200), now = Date.now();
      if (!s || !text || now - lastComment < 600) return;
      lastComment = now;
      io.to(room(s.id)).emit("live:comment", { name, text, host: s.id === uid });
    });

    socket.on("live:leave", leaveWatching);
    socket.on("live:end", () => { if (mine()) endStream(mine()); });
    socket.on("disconnect", () => { leaveWatching(); const s = mine(); if (s && s.sid === socket.id) endStream(s); });
  });
};
