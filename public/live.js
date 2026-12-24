/* Live streaming (client). Go live with your camera, see how many people watch, and chat with comments.
   Kept in its own file because the site blocks inline scripts. Needs server/sockets/live.js on the server. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  let facing = 'user', turnCount = 0, relayOk = true, connTimer = null, sock = null, ice = [{ urls: 'stun:stun.l.google.com:19302' }], stream = null, role = null, pcs = {}, viewerPc = null, queued = [], timer = null;

  const st = document.createElement('style');
  st.textContent = `
  #live-fab{display:none;position:fixed;top:12px;right:12px;z-index:8600;width:auto;max-width:none;margin:0;padding:8px 14px;border-radius:20px;background:#e53935;color:#fff;border:0;font-size:14px;font-weight:700}
  body.no-header #live-fab{display:block}
  #live-screen{display:none;position:fixed;inset:0;z-index:9600;background:#0a1a3d;color:#fff;flex-direction:column;text-align:left;font-family:inherit}
  #live-screen button{width:auto;max-width:none;margin:0}
  .lv-top{display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;background:rgba(0,0,0,.4)}
  .lv-top b{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .lv-btn{padding:9px 14px;border:0;border-radius:10px;background:#ff4d8d;color:#fff;font-size:15px}
  .lv-red{background:#e53935}.lv-gray{background:#ffffff33}
  #lv-hub{flex:1;overflow-y:auto;padding:14px}
  #lv-hub input{display:block;width:100%;max-width:none;margin:8px 0;padding:12px;border-radius:10px;border:0;font-size:16px;box-sizing:border-box;color:#222}
  .lv-item{display:flex;align-items:center;gap:10px;background:#ffffff1c;border-radius:12px;padding:12px;margin:8px 0}
  .lv-item span{flex:1}.lv-item small{display:block;opacity:.75}
  #lv-stage{flex:1;display:none;position:relative;background:#000;min-height:0;overflow:hidden}
  #lv-video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000}   /* like the phone's own camera: the whole picture, centred, no zoom */   /* laptops: show the whole picture, no big zoom */
  #lv-note{position:absolute;top:48px;left:10px;right:60px;font-size:13px;background:#000a;border-radius:8px;padding:6px 10px;display:none}
  #lv-badge{position:absolute;top:10px;left:10px;background:#e53935;border-radius:8px;padding:3px 9px;font-size:13px;font-weight:700}
  #lv-count{position:absolute;top:10px;right:10px;background:#0009;border-radius:8px;padding:3px 9px;font-size:14px}
  #lv-chat{position:absolute;left:10px;right:10px;bottom:62px;max-height:38%;overflow-y:auto;display:flex;flex-direction:column;gap:4px;pointer-events:none;overscroll-behavior:contain}
  #lv-chat div{background:#0008;border-radius:12px;padding:5px 10px;font-size:14px;align-self:flex-start;max-width:92%;word-break:break-word}
  #lv-chat .host b{color:#ffd54f}
  #lv-bar{position:absolute;left:0;right:0;bottom:0;display:flex;gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:#0006}
  #lv-bar input{flex:1;margin:0;max-width:none;padding:10px 14px;border-radius:20px;border:0;font-size:16px;color:#222}
  #lv-fxpanel{position:absolute;left:0;right:0;bottom:58px;max-height:58%;overflow-y:auto;background:#000d;padding:10px 12px;display:none;z-index:6}
  .lv-sec{font-size:13px;opacity:.8;margin:8px 0 5px}.lv-row{display:flex;flex-wrap:wrap;gap:6px}
  .lv-chip{padding:8px 12px;border:0;border-radius:16px;background:#ffffff26;color:#fff;font-size:14px}.lv-chip.on{background:#ff4d8d}
  .lv-fxnote{font-size:12px;opacity:.7;margin-top:10px}
  #lv-msg{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;padding:20px;background:#000c;font-size:18px}`;
  document.head.appendChild(st);

  const fab = document.createElement('button');
  fab.id = 'live-fab'; fab.textContent = '🔴 Live';
  document.body.appendChild(fab);
  const ov = document.createElement('div');
  ov.id = 'live-screen';
  ov.innerHTML = `<div class="lv-top"><button class="lv-btn lv-gray" id="lv-back">←</button><b id="lv-title">Live</b></div>
    <div id="lv-hub"></div>
    <div id="lv-stage"><video id="lv-video" autoplay playsinline></video><div id="lv-badge">🔴 LIVE</div><div id="lv-count">👁 0</div><button class="lv-btn lv-gray" id="lv-mute" style="position:absolute;top:44px;right:10px;padding:6px 10px">🔊</button><button class="lv-btn lv-gray" id="lv-flip" style="position:absolute;top:44px;right:10px;padding:6px 12px;display:none" aria-label="Switch camera">🔁 Flip</button><div id="lv-note"></div><button class="lv-btn lv-gray" id="lv-fx" style="position:absolute;top:44px;left:10px;padding:6px 12px;display:none">✨ Effects</button><div id="lv-fxpanel"></div>
      <div id="lv-chat"></div>
      <div id="lv-bar"><input id="lv-input" maxlength="200" placeholder="Write a comment…" autocomplete="off"><button class="lv-btn" id="lv-send">Send</button><button class="lv-btn lv-red" id="lv-end">End</button></div>
      <div id="lv-msg"></div></div>`;
  document.body.appendChild(ov);

  function socket() {
    if (sock && sock.connected) return sock;
    if (sock) return sock;
    sock = io({ auth: { token } });
    sock.on('live:count', n => { $('lv-count').textContent = '👁 ' + n; });
    sock.on('live:comment', c => { const d = document.createElement('div'); if (c.host) d.className = 'host'; d.innerHTML = '<b>' + esc(c.name) + '</b> ' + esc(c.text); const box = $('lv-chat'); box.appendChild(d); while (box.children.length > 60) box.firstChild.remove(); box.scrollTop = box.scrollHeight; });
    sock.on('live:ended', () => { if (role === 'watch') { cleanup(); say('This live has ended'); } });
    sock.on('live:viewer', d => { if (role === 'host') sendTo(d.viewerId); });
    sock.on('live:signal', async ({ from, data }) => {
      try {
        if (role === 'host') {
          const pc = pcs[from]; if (!pc) return;
          if (data.sdp) await pc.setRemoteDescription(data.sdp); else if (data.ice) await pc.addIceCandidate(data.ice);
        } else if (role === 'watch') {
          if (data.sdp) {
            viewerPc = viewerPc || makePc(from);
            await viewerPc.setRemoteDescription(data.sdp);
            queued.splice(0).forEach(c => viewerPc.addIceCandidate(c).catch(() => {}));
            const ans = await viewerPc.createAnswer(); await viewerPc.setLocalDescription(ans);
            sock.emit('live:signal', { to: from, data: { sdp: viewerPc.localDescription } });
          } else if (data.ice) { if (viewerPc && viewerPc.remoteDescription) viewerPc.addIceCandidate(data.ice).catch(() => {}); else queued.push(data.ice); }
        }
      } catch (e) { console.error('live signal', e); }
    });
    return sock;
  }
  const say = t => { const m = $('lv-msg'); m.textContent = t; m.style.display = t ? 'flex' : 'none'; };
  function makePc(peer) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    pc.onicecandidate = e => { if (e.candidate) sock.emit('live:signal', { to: peer, data: { ice: e.candidate } }); };
    if (role === 'watch') {
      pc.ontrack = e => {
        const v = $('lv-video'); v.srcObject = e.streams[0];
        v.play().catch(() => { v.muted = true; v.play().catch(() => {}); paintMute(); note('🔇 Tap the 🔇 button to hear the sound'); });
      };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') say('The video could not connect. Your network is blocking live video (a relay server is needed on mobile data). Relay servers found: ' + turnCount + '.'); };
    }
    return pc;
  }
  async function sendTo(viewerId) {
    const pc = makePc(viewerId); pcs[viewerId] = pc;
    const src = outStream || stream; src.getTracks().forEach(t => pc.addTrack(t, src));
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    sock.emit('live:signal', { to: viewerId, data: { sdp: pc.localDescription } });
  }

  // ---- fun effects: cartoon avatar, face stickers, voice pitch. Viewers always see a tag on the picture while one is on. ----
  let outStream = null, camVideo = null, cv = null, g2 = null, canvasTrack = null, raf = 0, fxRun = false, lastDraw = 0;
  let actx = null, analyser = null, shifter = null, voiceDest = null, micSrc = null, face = null, detector = null, lastDet = 0, lvl = 0, lvBuf = null;
  const fx = { avatar: false, filter: 'none', voice: 'normal' };
  const VOICE = { chipmunk: 1.5, deep: 0.72 };
  const paintFx = () => document.querySelectorAll('#lv-fxpanel .lv-chip').forEach(b => b.classList.toggle('on', String(fx[b.dataset.k]) === b.dataset.v));
  function initOut() { outStream = new MediaStream(stream.getTracks()); fx.avatar = false; fx.filter = 'none'; fx.voice = 'normal'; paintFx(); }
  function setOut(vt, at) {
    [['video', vt], ['audio', at]].forEach(([kind, t]) => {
      const cur = outStream.getTracks().find(x => x.kind === kind);
      if (!t || cur === t) return;
      if (cur) outStream.removeTrack(cur);
      outStream.addTrack(t);
      Object.values(pcs).forEach(pc => { const sn = pc.getSenders().find(x => x.track && x.track.kind === kind); if (sn) sn.replaceTrack(t).catch(() => {}); });
    });
    $('lv-video').srcObject = outStream;
  }
  function applyOut() {
    if (!stream || !outStream) return;
    const any = fx.avatar || fx.filter !== 'none' || fx.voice !== 'normal';
    ensureFx(any);
    const vt = any && canvasTrack ? canvasTrack : stream.getVideoTracks()[0];
    const at = fx.voice !== 'normal' && voiceDest ? voiceDest.stream.getAudioTracks()[0] : stream.getAudioTracks()[0];
    setOut(vt, at);
  }
  function makeShifter(ctx) {   // simple real-time pitch shifter (two overlapping read heads)
    const L = 32768, W = 2048, buf = new Float32Array(L), node = ctx.createScriptProcessor(1024, 1, 1), s = { node, r: 1 };
    let w = 0, p = 0;
    const rd = pos => { const i0 = Math.floor(pos), f = pos - i0; return buf[((i0 % L) + L) % L] * (1 - f) + buf[(((i0 + 1) % L) + L) % L] * f; };
    node.onaudioprocess = e => {
      const x = e.inputBuffer.getChannelData(0), y = e.outputBuffer.getChannelData(0), step = (1 - s.r) / W;
      for (let i = 0; i < x.length; i++) {
        buf[w] = x[i];
        const u1 = p - Math.floor(p), u2 = (p + .5) - Math.floor(p + .5);
        y[i] = rd(w - (u1 * W + 2)) * (.5 - .5 * Math.cos(6.2832 * u1)) + rd(w - (u2 * W + 2)) * (.5 - .5 * Math.cos(6.2832 * u2));
        w = (w + 1) % L; p += step; p -= Math.floor(p);
      }
    };
    return s;
  }
  function ensureAudio() {
    const mic = stream.getAudioTracks()[0]; if (!mic) return;
    if (!actx) {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      micSrc = actx.createMediaStreamSource(new MediaStream([mic]));
      analyser = actx.createAnalyser(); analyser.fftSize = 512; micSrc.connect(analyser); lvBuf = new Uint8Array(analyser.fftSize);
    }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    if (fx.voice !== 'normal' && !shifter) { voiceDest = actx.createMediaStreamDestination(); shifter = makeShifter(actx); micSrc.connect(shifter.node); shifter.node.connect(voiceDest); }
    if (shifter) shifter.r = VOICE[fx.voice] || 1;
  }
  function ensureFx(on) {
    if (on && !fxRun) {
      camVideo = document.createElement('video'); camVideo.muted = true; camVideo.playsInline = true; camVideo.autoplay = true;
      camVideo.style.cssText = 'position:absolute;width:2px;height:2px;opacity:0;pointer-events:none';
      ov.appendChild(camVideo); camVideo.srcObject = stream; camVideo.play().catch(() => {});
      cv = document.createElement('canvas'); cv.width = 720; cv.height = 960; g2 = cv.getContext('2d');
      camVideo.onloadedmetadata = () => { const w = camVideo.videoWidth, h = camVideo.videoHeight; if (w && h) { const k = Math.min(1, 960 / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k); } };
      canvasTrack = cv.captureStream(30).getVideoTracks()[0];
      fxRun = true; raf = requestAnimationFrame(frame);
    } else if (!on && fxRun) stopFx();
    if (on) ensureAudio();
  }
  function stopFx() {
    fxRun = false; cancelAnimationFrame(raf);
    if (canvasTrack) canvasTrack.stop(); canvasTrack = null;
    if (camVideo) { camVideo.srcObject = null; camVideo.remove(); camVideo = null; }
    try { if (actx) actx.close(); } catch (e) {}
    actx = analyser = shifter = voiceDest = micSrc = face = null;
  }
  function level() {
    if (!analyser) return 0;
    analyser.getByteTimeDomainData(lvBuf); let s = 0;
    for (let i = 0; i < lvBuf.length; i++) { const v = (lvBuf[i] - 128) / 128; s += v * v; }
    return Math.min(1, Math.sqrt(s / lvBuf.length) * 4);
  }
  function frame(t) {
    if (!fxRun) return;
    raf = requestAnimationFrame(frame);
    if (t - lastDraw < 33) return; lastDraw = t;
    const W = cv.width, H = cv.height; let head;
    lvl = lvl * .6 + level() * .4;
    if (fx.avatar) head = drawAvatar(g2, W, H, t, lvl);
    else { g2.fillStyle = '#000'; g2.fillRect(0, 0, W, H); if (camVideo.readyState >= 2) g2.drawImage(camVideo, 0, 0, W, H); head = faceBox(W, H, t); }
    if (fx.filter !== 'none') drawFilter(g2, head, t);
    drawTag(g2, W, H);
  }
  function faceBox(W, H, t) {   // where the face is: the phone's face detector when it has one, otherwise the middle of the picture
    if ('FaceDetector' in window) {
      detector = detector || new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      if (t - lastDet > 200 && camVideo.readyState >= 2) { lastDet = t; detector.detect(camVideo).then(f => { if (f[0]) { const b = f[0].boundingBox, k = W / camVideo.videoWidth; face = { x: b.x * k, y: b.y * k, w: b.width * k, h: b.height * k }; } }).catch(() => {}); }
    }
    return face || { x: W * .27, y: H * .22, w: W * .46, h: W * .5 };
  }
  function drawAvatar(g, W, H, t, lv) {
    const L = window.LOOK, hx = n => '#' + n.toString(16).padStart(6, '0');
    let look = {}; try { const u = typeof worldUsers !== 'undefined' && worldUsers[currentUser.id]; look = L ? L.cleanLook((u && u.look) || L.defaultFor(currentUser.id, true)) : {}; } catch (e) {}
    const skin = hx(L ? L.SKINS[look.skin] : 0xf1c9a5), hair = hx(L ? L.HAIR[look.hair] : 0x3b2314), top = hx(L ? L.COLORS[look.topColor] : 0x1e88e5);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2b5cff'); bg.addColorStop(1, '#0a2a66'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const R = Math.min(W * .24, H * .17), cx = W / 2, cy = H * .42 + Math.sin(t / 400) * 4 - lv * 6;
    g.fillStyle = top; g.fillRect(cx - R * 1.5, cy + R * 1.2, R * 3, H);                                                   // shoulders
    g.fillStyle = skin; g.fillRect(cx - R * .28, cy + R * .7, R * .56, R * .6);                                              // neck
    if (look.gender === 'girl' || look.hairStyle === 'long') { g.fillStyle = hair; g.beginPath(); g.ellipse(cx, cy + R * .35, R * 1.12, R * 1.45, 0, 0, 6.3); g.fill(); }
    g.fillStyle = skin; g.beginPath(); g.ellipse(cx, cy, R, R * 1.08, 0, 0, 6.3); g.fill();                                  // head
    g.fillStyle = hair; g.beginPath(); g.ellipse(cx, cy - R * .62, R * 1.02, R * .55, 0, Math.PI, 0); g.fill();              // hair on top
    const ey = cy - R * .08, blink = (t % 4200) < 140;
    [-1, 1].forEach(s => {
      const ex = cx + s * R * .4;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, R * .2, blink ? R * .02 : R * .22, 0, 0, 6.3); g.fill();
      if (!blink) { g.fillStyle = '#222'; g.beginPath(); g.arc(ex, ey + R * .02, R * .1, 0, 6.3); g.fill(); }
      g.strokeStyle = hair; g.lineWidth = R * .06; g.beginPath(); g.moveTo(ex - R * .22, ey - R * .32); g.lineTo(ex + R * .22, ey - R * .34); g.stroke();
      g.fillStyle = 'rgba(255,120,140,.35)'; g.beginPath(); g.ellipse(ex, cy + R * .32, R * .16, R * .1, 0, 0, 6.3); g.fill();
    });
    g.fillStyle = '#7a2230'; g.beginPath(); g.ellipse(cx, cy + R * .55, R * .26, R * (.04 + lv * .45), 0, 0, 6.3); g.fill();   // the mouth opens with your voice
    return { x: cx - R, y: cy - R * 1.08, w: R * 2, h: R * 2.16 };
  }
  function drawFilter(g, f, t) {
    const em = (ch, size, x, y) => { g.font = Math.round(size) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y); };
    const cx = f.x + f.w / 2;
    if (fx.filter === 'crown') em('👑', f.w * .8, cx, f.y - f.h * .02);
    else if (fx.filter === 'shades') em('🕶️', f.w * 1.0, cx, f.y + f.h * .4);
    else if (fx.filter === 'hat') em('🎩', f.w * 1.0, cx, f.y - f.h * .05);
    else if (fx.filter === 'hearts') for (let i = 0; i < 6; i++) { const a = t / 900 + i * 1.05; em('💖', f.w * .22, cx + Math.cos(a) * f.w * .85, f.y + f.h * .4 + Math.sin(a) * f.h * .6); }
    else if (fx.filter === 'ears') { g.fillStyle = '#ff9ecb'; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(cx + s * f.w * .42, f.y + f.h * .12); g.lineTo(cx + s * f.w * .2, f.y - f.h * .28); g.lineTo(cx + s * f.w * .02, f.y + f.h * .02); g.closePath(); g.fill(); }); }
  }
  function drawTag(g, W, H) {   // always visible to viewers: they know when an effect is on
    const parts = []; if (fx.avatar) parts.push('🎭 Avatar'); if (fx.filter !== 'none') parts.push('✨ Filter'); if (fx.voice !== 'normal') parts.push('🎙️ Voice effect');
    if (!parts.length) return;
    const s = W / 720, txt = parts.join('  ·  '); g.font = 'bold ' + Math.round(24 * s) + 'px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const w = g.measureText(txt).width + 24 * s, h = 40 * s, x = 14 * s, y = H - h - 14 * s;
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; g.fillText(txt, x + 12 * s, y + h / 2);
  }
  (function buildFx() {
    const p = $('lv-fxpanel');
    const sec = (title, key, items) => {
      const d = document.createElement('div'); d.innerHTML = '<div class="lv-sec">' + title + '</div>';
      const row = document.createElement('div'); row.className = 'lv-row';
      items.forEach(([label, val]) => { const b = document.createElement('button'); b.className = 'lv-chip'; b.textContent = label; b.dataset.k = key; b.dataset.v = String(val); b.onclick = () => { fx[key] = val; paintFx(); applyOut(); }; row.appendChild(b); });
      d.appendChild(row); p.appendChild(d);
    };
    sec('Face', 'avatar', [['📷 Me', false], ['🧑‍🎤 Cartoon avatar', true]]);
    sec('Face filter', 'filter', [['None', 'none'], ['👑 Crown', 'crown'], ['🕶️ Shades', 'shades'], ['🎩 Hat', 'hat'], ['🐱 Ears', 'ears'], ['💖 Hearts', 'hearts']]);
    sec('Voice', 'voice', [['Normal', 'normal'], ['🐿️ Chipmunk', 'chipmunk'], ['🐻 Deep', 'deep']]);
    const n = document.createElement('div'); n.className = 'lv-fxnote'; n.textContent = 'Viewers always see a tag on the picture while an effect is on.'; p.appendChild(n);
    $('lv-fx').onclick = () => { p.style.display = p.style.display === 'block' ? 'none' : 'block'; };
  })();
  function cleanup() {
    stopFx(); outStream = null; $('lv-fxpanel').style.display = 'none'; $('lv-fx').style.display = 'none';
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; Object.values(pcs).forEach(p => p.close()); pcs = {};
    if (viewerPc) viewerPc.close(); viewerPc = null; queued = [];
    $('lv-video').srcObject = null; $('lv-chat').innerHTML = ''; role = null;
  }
  const showHub = () => { cleanup(); $('lv-stage').style.display = 'none'; $('lv-hub').style.display = 'block'; $('lv-title').textContent = 'Live'; drawHub(); clearInterval(timer); timer = setInterval(drawHub, 5000); };
  function drawHub(first) {
    const hub = $('lv-hub');
    if (!hub.dataset.ready || first) {
      hub.dataset.ready = '1';
      hub.innerHTML = (relayOk ? '' : '<p style="background:#ffffff22;border-radius:10px;padding:10px;font-size:13px">⚠️ Live video may not connect on mobile data until a relay (TURN) server is set up on the server (none were received).</p>') + '<input id="lv-name" maxlength="60" placeholder="Title for your live (optional)"><button class="lv-btn lv-red" id="lv-go" style="width:100%">🔴 Go live now</button><h3>Watch now</h3><div id="lv-list">Loading…</div>';
      $('lv-go').onclick = goLive;
    }
    socket().emit('live:list', list => {
      const box = $('lv-list'); if (!box) return;
      box.innerHTML = list.length ? '' : '<p style="opacity:.75">Nobody is live right now. Be the first!</p>';
      list.forEach(s => {
        const d = document.createElement('div'); d.className = 'lv-item';
        d.innerHTML = '<span><b>' + esc(s.name) + '</b><small>' + esc(s.title) + ' · 👁 ' + s.viewers + '</small></span>';
        const b = document.createElement('button'); b.className = 'lv-btn'; b.textContent = 'Watch'; b.onclick = () => watch(s.id); d.appendChild(b); box.appendChild(d);
      });
    });
  }
  // switch between the front and back camera while live (the viewers keep watching)
  // portrait phones ask for a tall picture, wide screens for a wide one (a wide picture on a phone showed with black bars)
  const camSize = () => (innerWidth < 900 && innerHeight > innerWidth) ? { width: { ideal: 1080 }, height: { ideal: 1440 }, aspectRatio: { ideal: 3 / 4 } } : { width: { ideal: 1280 }, height: { ideal: 720 } };
  const unzoom = t => { try { const c = t.getCapabilities && t.getCapabilities(); if (c && c.zoom) t.applyConstraints({ advanced: [{ zoom: c.zoom.min }] }).catch(() => {}); } catch (e) {} };   // widest view where the phone allows it
  async function flipCamera() {
    if (role !== 'host' || !stream) return;
    const gum = c => navigator.mediaDevices.getUserMedia({ video: Object.assign(camSize(), c), audio: false });
    const old = stream.getVideoTracks()[0]; if (old) old.stop();   // phones cannot open both cameras at once
    let next = facing === 'user' ? 'environment' : 'user', ns;
    try { ns = await gum({ facingMode: { ideal: next } }); }
    catch (e) { try { next = facing; ns = await gum({ facingMode: { ideal: facing } }); } catch (e2) { alert('Could not switch the camera.'); return; } }
    const nt = ns.getVideoTracks()[0]; unzoom(nt);
    if (old) stream.removeTrack(old);
    stream.addTrack(nt); facing = next;
    if (camVideo) { camVideo.srcObject = null; camVideo.srcObject = stream; camVideo.play().catch(() => {}); }
    applyOut();   // sends the new camera to everyone (through the effects if they are on)
  }
  $('lv-flip').onclick = flipCamera;
  const paintMute = () => { $('lv-mute').textContent = $('lv-video').muted ? '🔇' : '🔊'; };
  const note = t => { const n = $('lv-note'); n.textContent = t; n.style.display = t ? 'block' : 'none'; if (t) setTimeout(() => { n.style.display = 'none'; }, 6000); };
  $('lv-mute').onclick = () => { const v = $('lv-video'); v.muted = !v.muted; if (!v.muted) v.play().catch(() => {}); paintMute(); };
  $('lv-video').onplaying = () => {
    clearTimeout(connTimer); say(''); paintMute();
    const st = $('lv-video').srcObject; if (role === 'watch' && st && !st.getAudioTracks().length) note('🔇 The streamer is not sending sound (their microphone may be off).');
  };
  $('lv-video').onclick = () => { const v = $('lv-video'); if (v.muted && role === 'watch') { v.muted = false; v.play().catch(() => {}); say(''); } };
  function openStage(title) { clearInterval(timer); $('lv-hub').style.display = 'none'; $('lv-stage').style.display = 'block'; $('lv-title').textContent = title; $('lv-count').textContent = '👁 0'; $('lv-chat').innerHTML = ''; say(''); }
  async function goLive() {
    const title = $('lv-name').value;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alert('Your browser cannot use the camera here.'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ video: Object.assign({ facingMode: 'user' }, camSize()), audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) {
      const reasons = {
        NotAllowedError: 'Camera or microphone is blocked. Allow both in your browser and Windows settings.',
        NotFoundError: 'No camera or microphone was found on this device.',
        NotReadableError: 'The camera or microphone could not start. Close other apps using it.'
      };
      alert(reasons[e.name] || 'Could not start the camera: ' + e.name);
      return;
    }
    role = 'host'; unzoom(stream.getVideoTracks()[0]);
    socket().emit('live:start', { title }, r => {
      if (!r || !r.ok) { cleanup(); alert('Could not start the live.'); return; }
      openStage('You are live: ' + r.title);
      initOut(); $('lv-fx').style.display = ''; const v = $('lv-video'); v.srcObject = outStream; v.muted = true; $('lv-mute').style.display = 'none'; $('lv-end').style.display = '';
      facing = 'user'; $('lv-flip').style.display = 'none';
      navigator.mediaDevices.enumerateDevices().then(d => { if (d.filter(x => x.kind === 'videoinput').length > 1) $('lv-flip').style.display = ''; }).catch(() => {});
    });
  }
  function watch(id) {
    role = 'watch';
    socket().emit('live:watch', { id }, r => {
      if (!r || !r.ok) { role = null; alert((r && r.error) || 'Could not open this live'); drawHub(); return; }
      openStage(r.name + ' · ' + r.title); $('lv-count').textContent = '👁 ' + r.count; $('lv-end').style.display = 'none'; $('lv-video').muted = false; $('lv-mute').style.display = ''; $('lv-flip').style.display = 'none'; $('lv-fx').style.display = 'none'; paintMute(); say('Connecting the video…');
      clearTimeout(connTimer); connTimer = setTimeout(() => { if ($('lv-video').paused || !$('lv-video').videoWidth) say('Still connecting… If this stays black, the network may be blocking live video' + (relayOk ? '. Relay servers found: ' + turnCount + '.' : ' (the server gave no relay servers).')); }, 10000);
    });
  }
  function send() { const i = $('lv-input'), t = i.value.trim(); if (!t || !sock) return; sock.emit('live:comment', { text: t }); i.value = ''; }
  $('lv-send').onclick = send;
  $('lv-input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
  $('lv-end').onclick = () => { if (confirm('End your live?')) { sock.emit('live:end'); showHub(); } };
  $('lv-back').onclick = () => {
    if (role === 'host' && !confirm('Leave and end your live?')) return;
    if (role === 'host') sock.emit('live:end'); else if (role === 'watch') sock.emit('live:leave');
    if ($('lv-stage').style.display === 'block') showHub(); else { clearInterval(timer); cleanup(); ov.style.display = 'none'; releaseFeed(); }
  };
  if (window.visualViewport) {   // phones: the live screen stays full size; only the comment bar (and the comments) move up above the keyboard
    const vv = window.visualViewport;
    const fit = () => {
      if (ov.style.display === 'none') return;
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      ['lv-bar', 'lv-chat'].forEach(id => { const e = $(id); if (e) e.style.transform = kb ? 'translateY(' + (-kb) + 'px)' : ''; });
      window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  }
  // while the Live page is open, the Home videos stay paused; they continue when you leave
  let heldVideos = [], guard = null;
  function holdFeed() {
    const others = () => [...document.querySelectorAll('video, audio')].filter(v => !ov.contains(v));
    heldVideos = others().filter(v => !v.paused); heldVideos.forEach(v => v.pause());
    clearInterval(guard); guard = setInterval(() => others().forEach(v => { if (!v.paused) v.pause(); }), 300);   // the feed may try to start one again
  }
  function releaseFeed() { clearInterval(guard); guard = null; heldVideos.forEach(v => v.play().catch(() => {})); heldVideos = []; }
  // the Live button only shows on the Home (video) page, when logged in
  setInterval(() => {
    const home = document.getElementById('video-feed-screen');
    const on = !!(home && home.style.display !== 'none' && typeof token !== 'undefined' && token && ov.style.display !== 'flex');
    fab.style.display = on ? 'block' : 'none';
  }, 300);
  fab.onclick = async () => {
    holdFeed();
    ov.style.display = 'flex';
    try { const r = await fetch(API_URL + '/calls/ice', { headers: { Authorization: 'Bearer ' + token } }); const d = await r.json(); if (d.iceServers) ice = d.iceServers; turnCount = ice.filter(x => [].concat(x.urls || []).some(u => /^turns?:/.test(u))).length; relayOk = turnCount > 0; } catch (e) {}
    $('lv-hub').dataset.ready = ''; showHub();
  };
})();
