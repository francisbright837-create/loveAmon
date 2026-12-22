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
  #lv-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}   /* phones: fill the whole screen */
  @media (min-width: 900px){#lv-video{object-fit:contain}}   /* laptops: show the whole picture, no big zoom */
  #lv-note{position:absolute;top:48px;left:10px;right:60px;font-size:13px;background:#000a;border-radius:8px;padding:6px 10px;display:none}
  #lv-badge{position:absolute;top:10px;left:10px;background:#e53935;border-radius:8px;padding:3px 9px;font-size:13px;font-weight:700}
  #lv-count{position:absolute;top:10px;right:10px;background:#0009;border-radius:8px;padding:3px 9px;font-size:14px}
  #lv-chat{position:absolute;left:10px;right:10px;bottom:62px;max-height:38%;overflow-y:auto;display:flex;flex-direction:column;gap:4px;pointer-events:none;overscroll-behavior:contain}
  #lv-chat div{background:#0008;border-radius:12px;padding:5px 10px;font-size:14px;align-self:flex-start;max-width:92%;word-break:break-word}
  #lv-chat .host b{color:#ffd54f}
  #lv-bar{position:absolute;left:0;right:0;bottom:0;display:flex;gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:#0006}
  #lv-bar input{flex:1;margin:0;max-width:none;padding:10px 14px;border-radius:20px;border:0;font-size:16px;color:#222}
  #lv-msg{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;padding:20px;background:#000c;font-size:18px}`;
  document.head.appendChild(st);

  const fab = document.createElement('button');
  fab.id = 'live-fab'; fab.textContent = '🔴 Live';
  document.body.appendChild(fab);
  const ov = document.createElement('div');
  ov.id = 'live-screen';
  ov.innerHTML = `<div class="lv-top"><button class="lv-btn lv-gray" id="lv-back">←</button><b id="lv-title">Live</b></div>
    <div id="lv-hub"></div>
    <div id="lv-stage"><video id="lv-video" autoplay playsinline></video><div id="lv-badge">🔴 LIVE</div><div id="lv-count">👁 0</div><button class="lv-btn lv-gray" id="lv-mute" style="position:absolute;top:44px;right:10px;padding:6px 10px">🔊</button><button class="lv-btn lv-gray" id="lv-flip" style="position:absolute;top:44px;right:10px;padding:6px 12px;display:none" aria-label="Switch camera">🔁 Flip</button><div id="lv-note"></div>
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
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    sock.emit('live:signal', { to: viewerId, data: { sdp: pc.localDescription } });
  }
  function cleanup() {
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
    $('lv-video').srcObject = stream;
    Object.values(pcs).forEach(pc => { const sn = pc.getSenders().find(x => x.track && x.track.kind === 'video'); if (sn) sn.replaceTrack(nt).catch(() => {}); });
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
    catch (e) { alert('Please allow the camera and microphone to go live.'); return; }
    role = 'host'; unzoom(stream.getVideoTracks()[0]);
    socket().emit('live:start', { title }, r => {
      if (!r || !r.ok) { cleanup(); alert('Could not start the live.'); return; }
      openStage('You are live: ' + r.title);
      const v = $('lv-video'); v.srcObject = stream; v.muted = true; $('lv-mute').style.display = 'none'; $('lv-end').style.display = '';
      facing = 'user'; $('lv-flip').style.display = 'none';
      navigator.mediaDevices.enumerateDevices().then(d => { if (d.filter(x => x.kind === 'videoinput').length > 1) $('lv-flip').style.display = ''; }).catch(() => {});
    });
  }
  function watch(id) {
    role = 'watch';
    socket().emit('live:watch', { id }, r => {
      if (!r || !r.ok) { role = null; alert((r && r.error) || 'Could not open this live'); drawHub(); return; }
      openStage(r.name + ' · ' + r.title); $('lv-count').textContent = '👁 ' + r.count; $('lv-end').style.display = 'none'; $('lv-video').muted = false; $('lv-mute').style.display = ''; $('lv-flip').style.display = 'none'; paintMute(); say('Connecting the video…');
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
