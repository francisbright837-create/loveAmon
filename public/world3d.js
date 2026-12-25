/* 3D town. Draws your existing World with three.js. All the game logic (walking, chat, emotes, cars, portals,
   multiplayer) stays in script.js and the server; this file only changes how the town LOOKS and how a tap is turned
   into a spot on the ground. If WebGL is not available, the original 2D town keeps working. */
(function () {
  if (typeof THREE === 'undefined' || typeof window.drawWorld !== 'function') return;
  const T = THREE, S = 40;                          // 1 unit in 3D = 40 pixels of the old 2D map
  const origDraw = window.drawWorld, origPoint = window.worldEventPoint;
  let ON = false, started = false, R, scene, cam, sun, c3, c2;
  let spin = false, joy = { f: 0, r: 0 }, yaw = 0, dist = 9, camPos = new T.Vector3(30, 14, 30), camLook = new T.Vector3(30, 1, 20);
  const avatars = {}, parked = [], traffic = [], portals = {}, pickables = [], keys = {};
  const hooks = {};   // world-interact.js plugs in here (rooms, sitting, shops). Everything is optional and wrapped in try/catch.
  const safe = (f, a, dflt) => { try { return f ? f(a) : dflt; } catch (e) { console.warn('world hook failed:', e); return dflt; } };
  let keyDriven = false, sea = null, seaBase = null;
  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const adiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const heading = (dx, dz) => Math.atan2(-dx, -dz);        // characters and cars face -z
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

  const mats = {};
  const M = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); return mats[k] || (mats[k] = new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .85 }, o || {}))); };
  function add(parent, geo, mat, x, y, z, shadow) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; } parent.add(m); return m; }
  const box = (p, w, h, d, c, x, y, z, o) => add(p, new T.BoxGeometry(w, h, d), M(c, o), x, y, z);
  const GEO = { sph: new T.SphereGeometry(1, 14, 10), cyl: new T.CylinderGeometry(1, 1, 1, 10), cone: new T.ConeGeometry(1, 1, 8) };

  function textSprite(text, size) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 80;
    const g = c.getContext('2d'); g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(text, 160, 42); g.fillStyle = '#fff'; g.fillText(text, 160, 42);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true }));
    s.scale.set(size * 4, size, 1); return s;
  }
  function glowSprite(color, size) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, color); r.addColorStop(1, 'rgba(170,80,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
    s.scale.set(size, size, 1); return s;
  }

  /* ---------- the town ---------- */
  function flat(x, y, w, h, color, lift, o) {
    const m = new T.Mesh(new T.PlaneGeometry(w / S, h / S), M(color, o)); m.rotation.x = -Math.PI / 2;
    m.position.set((x + w / 2) / S, lift, (y + h / 2) / S); m.receiveShadow = true; scene.add(m); return m;
  }
  function tree(x, z, k, kind) {
    const g = new T.Group(); g.position.set(x, 0, z);
    const hue = kind === 'pine' ? 0x3a9a5f : [0x57c070, 0x4fb868, 0x46ad60][hash(x + ':' + z) % 3];
    box(g, 1.1 * k, .3 * k, 1.1 * k, 0xf4f6f8, 0, .15 * k, 0);                                   // white planter
    add(g, GEO.cyl, M(0xd9d3c6), 0, .7 * k, 0, true).scale.set(.18 * k, 1.4 * k, .18 * k);
    if (kind === 'pine') { add(g, GEO.cone, M(hue), 0, 1.7 * k, 0).scale.set(.85 * k, 1.5 * k, .85 * k); add(g, GEO.cone, M(hue), 0, 2.5 * k, 0).scale.set(.6 * k, 1.2 * k, .6 * k); }
    else add(g, GEO.sph, M(hue), 0, 2 * k, 0).scale.set(.95 * k, .85 * k, .95 * k);
    scene.add(g);
  }
  function palm(x, z, k) {
    const g = new T.Group(); g.position.set(x, 0, z);
    const t = add(g, GEO.cyl, M(0x9c7a4d), 0, 1.3 * k, 0); t.scale.set(.14 * k, 2.6 * k, .14 * k); t.rotation.z = .12;
    for (let i = 0; i < 6; i++) { const f = add(g, GEO.cone, M(0x3da35a), Math.cos(i) * .45 * k, 2.65 * k, Math.sin(i) * .45 * k); f.scale.set(.12 * k, .9 * k, .4 * k); f.rotation.set(0, -i, Math.PI / 2.4); }
    scene.add(g);
  }
  function smallThing(e, x, z, s, rot) {
    const k = s / 36, g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot || 0;   // chairs turn to face their table
    if (e === '🌷' || e === '🌼') { const c = e === '🌷' ? [0xe5368f, 0xff6fb5][hash(x + z) % 2] : 0xffd23f;
      for (let i = 0; i < 3; i++) { add(g, GEO.cyl, M(0x3d9a4a), i * .15 - .15, .15, 0, false).scale.set(.02, .3, .02); add(g, GEO.sph, M(c), i * .15 - .15, .34, 0, false).scale.set(.1, .1, .1); } }
    else if (e === '⛱️') { add(g, GEO.cyl, M(0xffffff), 0, .8, 0).scale.set(.04, 1.6, .04); add(g, GEO.cone, M([0xe53935, 0x1e88e5, 0xfdd835][hash(x) % 3]), 0, 1.65, 0).scale.set(.9, .45, .9); }
    else if (e === '🐚') add(g, GEO.sph, M(0xffb7c5), 0, .06, 0, false).scale.set(.14, .08, .14);
    else if (e === '🪴') { add(g, GEO.cyl, M(0xc0683a), 0, .22, 0).scale.set(.28, .44, .28); add(g, GEO.sph, M(0x3da35a), 0, .62, 0).scale.set(.3, .3, .3); }
    else if (e === '🍽️') { add(g, GEO.cyl, M(0xd2a96a), 0, .62, 0).scale.set(.62, .07, .62); add(g, GEO.cyl, M(0x8a5a33), 0, .3, 0).scale.set(.08, .6, .08); add(g, GEO.cyl, M(0x8a5a33), 0, .02, 0).scale.set(.3, .04, .3); add(g, GEO.cyl, M(0xffffff), 0, .68, 0, false).scale.set(.1, .1, .1); }   // a small round table
    else if (e === '🪑') { box(g, .6, .1, .6, 0x8a5a33, 0, .45, 0); box(g, .6, .55, .08, 0x8a5a33, 0, .75, .26); [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]].forEach(p => box(g, .07, .45, .07, 0x6f4526, p[0], .22, p[1])); }
    scene.add(g);
  }
  /* ---------- future-city skin: curved tapering towers, glass band, garden terraces, glass crown ----------
     Change the colours here. Doors, door mats and labels stay exactly where they were, so "Enter" still works. */
  const SKIN = { shafts: [0xd9cdb5, 0xa7b0ba, 0x7f93a8, 0xcfc3a8, 0x8e9aa6, 0xbfae8c], glass: 0x5a86b4, glow: 0x3a6a9a, garden: 0x5f7f5a, bush: 0x4a6b48, crown: 0x9fb6c9 };   // downtown colours: cream stone, steel grey, blue glass
  const towers = [];
  const towerR = t => 1 - .32 * t + .05 * Math.sin(t * 9);                                           // the curve of the tower
  const towerLathe = (t0, t1, grow) => { const p = []; for (let i = 0; i <= 18; i++) { const t = t0 + (t1 - t0) * i / 18; p.push(new T.Vector2(towerR(t) + grow, t)); } return new T.LatheGeometry(p, 30); };
  GEO.towerShaft = towerLathe(0, 1, 0); GEO.towerBand = towerLathe(.3, .8, .03);
  function building(b) {
    const fw = b.w / S, fd = (b.h + b.roofH) / S, cx = (b.x + b.w / 2) / S, cz = (b.y - b.roofH + (b.h + b.roofH) / 2) / S;
    const rx = fw / 2 * .92, rz = fd / 2 * .92, tall = /mall|cinema|theat|market|store|shop/i.test(b.label || '');
    const H = tall ? 12 + fw * 1.6 : 5 + fw * 1.2, g = new T.Group(); scene.add(g);
    const mk = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .35, metalness: .12 }, o || {}));   // own materials: each tower can fade on its own
    const mShaft = mk(SKIN.shafts[Math.abs((b.x * 7 + b.y * 3) | 0) % SKIN.shafts.length]), mBand = mk(SKIN.glass, { roughness: .12, metalness: .3, emissive: SKIN.glow, emissiveIntensity: .12, transparent: true, opacity: .85 }),
      mGarden = mk(SKIN.garden, { roughness: .9, metalness: 0 }), mBush = mk(SKIN.bush, { roughness: .9, metalness: 0 }), mCrown = mk(SKIN.crown, { transparent: true, opacity: .9 });
    mBand.userData.glass = .85; mCrown.userData.glass = .9;
    add(g, GEO.towerShaft, mShaft, cx, 0, cz).scale.set(rx, H, rz);
    add(g, GEO.towerBand, mBand, cx, 0, cz).scale.set(rx, H, rz);
    [.22, .42, .62].forEach((t, i) => {
      const f = towerR(t) + .2;
      add(g, GEO.cyl, mGarden, cx, H * t, cz).scale.set(rx * f, .16, rz * f);
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + i; add(g, GEO.sph, mBush, cx + Math.cos(a) * rx * (f - .04), H * t + .2, cz + Math.sin(a) * rz * (f - .04)).scale.set(.17, .15, .17); }
    });
    add(g, GEO.dome, mCrown, cx, H, cz).scale.set(rx * .74, Math.min(rx, rz) * .5, rz * .74);
    const fz = cz + rz + .04;
    box(g, 1, 1.8, .1, 0x9fd4e8, cx, .9, fz, { emissive: 0x6fc0dd, emissiveIntensity: .3, transparent: true, opacity: .9 });
    box(g, 1.6, .03, .9, 0x2e9e6a, cx, .04, fz + .5, { emissive: 0x2e9e6a, emissiveIntensity: .35 });
    if (b.label) { const l = textSprite((b.sign ? b.sign + ' ' : '') + b.label, .55); l.position.set(cx, H + 1.2, cz + rz * .6); g.add(l); }
    towers.push({ cx, cz, rx, rz, H, a: 1, mats: [mShaft, mBand, mGarden, mBush, mCrown] });
  }
  // a tower standing between the camera and you turns see-through, so you never lose your character behind it
  function fadeTowers(px, pz) {
    const cx0 = camPos.x, cz0 = camPos.z, cy0 = camPos.y, vx = px - cx0, vz = pz - cz0, L2 = vx * vx + vz * vz || 1;
    towers.forEach(w => {
      const t = clamp(((w.cx - cx0) * vx + (w.cz - cz0) * vz) / L2, 0, 1), d = Math.hypot(cx0 + vx * t - w.cx, cz0 + vz * t - w.cz), sy = cy0 + (1 - cy0) * t;
      const hide = t < .97 && d < Math.max(w.rx, w.rz) + .25 && sy < w.H;
      w.a += ((hide ? .2 : 1) - w.a) * .18;
      w.mats.forEach(m => { const base = m.userData.glass || 1, tr = !!m.userData.glass || w.a < .99; m.opacity = w.a * base; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } });
    });
  }
  const CARS = {
    '🚗': { c: 0xe53935, len: 2.5, h: .55, cab: .55 }, '🚙': { c: 0x1e88e5, len: 2.7, h: .75, cab: .7 }, '🚕': { c: 0xfdd835, len: 2.5, h: .55, cab: .55, sign: 1 },
    '🚓': { c: 0xf4f4f4, len: 2.6, h: .6, cab: .55, lights: 1 }, '🏎️': { c: 0xd32f2f, len: 2.7, h: .42, cab: .38, wide: 1 }, '🚌': { c: 0xffb300, len: 5, h: 1.3, cab: .8, bus: 1 }
  };
  function makeCar(e) {
    const d = CARS[e] || CARS['🚗'], g = new T.Group(), w = d.wide ? 1.4 : 1.2;
    box(g, w, d.h, d.len, d.c, 0, .3 + d.h / 2, 0);
    if (d.bus) { box(g, w * 1.02, .55, d.len * .86, 0xbfe3ff, 0, 1.2, 0, { emissive: 0x5a8db8, emissiveIntensity: .25 }); }
    else {
      const cy = .3 + d.h, cz = d.len * .06, cl = d.len * .5, cw = w * .9;
      box(g, cw, .06, cl, d.c, 0, cy + d.cab, cz);                                                        // roof
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(p => box(g, .07, d.cab, .07, d.c, p[0] * cw / 2, cy + d.cab / 2, cz + p[1] * cl / 2));   // pillars
      box(g, cw * 1.02, d.cab * .9, cl * .98, 0xbfe3ff, 0, cy + d.cab / 2, cz, { emissive: 0x5a8db8, emissiveIntensity: .2, transparent: true, opacity: .28, depthWrite: false });   // clear windows: you can see the driver
      box(g, w * .7, .1, .55, 0x30343c, 0, cy + .06, cz + .12); box(g, w * .7, .4, .08, 0x30343c, 0, cy + .25, cz + .42);                     // seat
    }
    if (d.sign) box(g, .5, .16, .25, 0xffffff, 0, .3 + d.h + d.cab + .1, 0);
    if (d.lights) { box(g, .3, .12, .12, 0xff3b30, -.2, .3 + d.h + d.cab + .08, 0, { emissive: 0xff3b30, emissiveIntensity: 1 }); box(g, .3, .12, .12, 0x2f7bff, .2, .3 + d.h + d.cab + .08, 0, { emissive: 0x2f7bff, emissiveIntensity: 1 }); }
    if (d.wide) box(g, w, .08, .3, 0x222222, 0, .3 + d.h + .35, d.len / 2 - .1);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(p => { const wl = add(g, GEO.cyl, M(0x1b1b22), p[0] * (w / 2 + .02), .3, p[1] * d.len * .33); wl.rotation.z = Math.PI / 2; wl.scale.set(.3, .2, .3); });
    box(g, w * .7, .12, .06, 0xfff2a8, 0, .55, -d.len / 2, { emissive: 0xfff2a8, emissiveIntensity: .8 });
    box(g, w * .7, .1, .06, 0xff3b30, 0, .55, d.len / 2, { emissive: 0xff3b30, emissiveIntensity: .6 });
    return g;
  }
  const carSeatY = e => { const d = CARS[e] || CARS['🚗']; return clamp(.3 + d.h + (d.bus ? 0 : d.cab) - .9, .35, 1.05); };   // pelvis height so the head stays under the roof
  function personLegacy(isMe, id) {
    const R = {}, g = new T.Group(), body = new T.Group(); g.add(body); R.g = g; R.body = body;
    const skin = [0xf1c9a5, 0xd9a577, 0xa8714a, 0x7a4a2c][hash(id) % 4], hair = [0x1b1410, 0x3b2314, 0x6b4423, 0xc9a24b, 0x2a2a35][(hash(id) >> 3) % 5];
    const shirt = isMe ? 0xff4d8d : 0x4d7cff, pants = 0x2b3350;
    const hips = new T.Group(); hips.position.y = .85; body.add(hips); R.hips = hips;
    [[-1, 'lL'], [1, 'rL']].forEach(([s, n]) => { const l = new T.Group(); l.position.set(s * .13, 0, 0); hips.add(l); add(l, GEO.cyl, M(pants), 0, -.38, 0).scale.set(.1, .76, .1); box(l, .16, .08, .26, 0x222222, 0, -.78, -.04); R[n] = l; });
    box(hips, .46, .55, .26, shirt, 0, .42, 0);
    [[-1, 'lA'], [1, 'rA']].forEach(([s, n]) => { const a = new T.Group(); a.position.set(s * .3, .62, 0); hips.add(a); add(a, GEO.cyl, M(shirt), 0, -.22, 0).scale.set(.07, .5, .07); add(a, GEO.sph, M(skin), 0, -.5, 0).scale.set(.07, .07, .07); R[n] = a; });
    const head = add(hips, GEO.sph, M(skin), 0, 1.02, 0); head.scale.set(.2, .22, .2);
    const cap = add(hips, new T.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(hair), 0, 1.04, .01); cap.scale.set(.215, .2, .215);
    box(hips, .05, .05, .02, 0x222222, -.07, 1.04, -.2, { }); box(hips, .05, .05, .02, 0x222222, .07, 1.04, -.2, { });
    R.cars = {}; g.userData.anchor = { x: 0, y: 0 }; g.traverse(o => { if (o.isMesh) o.userData.pick = true; });
    scene.add(g); pickables.push(g); R.heading = 0; return R;
  }

  /* ---------- characters: boy / girl, clothes, hats and pets ---------- */
  const LK = window.LOOK;
  GEO.dome = new T.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const shade = (c, f) => new T.Color(c).multiplyScalar(f == null ? .7 : f).getHex();
  // what this person should look like: their saved choice (or the live preview while they are editing), else a default
  const lookOf = u => {
    if (!LK) return null;
    const raw = (u.userId === currentUser.id && window.__lookPreview) || u.look;
    return raw ? LK.cleanLook(raw) : LK.defaultFor(u.userId, u.userId === currentUser.id);   // always repaired, so a broken look can never reach the drawing code
  };

  function shoesFor(l, style, c) {
    if (style === 'boots') { box(l, .17, .26, .27, 0x4a3426, 0, -.66, -.03); box(l, .17, .06, .3, 0x2b1d14, 0, -.8, -.04); }
    else if (style === 'sandals') { box(l, .15, .035, .26, c, 0, -.795, -.04); box(l, .15, .04, .08, c, 0, -.76, .02); }
    else { box(l, .16, .1, .27, c, 0, -.76, -.04); box(l, .165, .035, .28, 0xf4f4f4, 0, -.81, -.04); }
  }
  function hairFor(hips, style, c) {
    add(hips, GEO.dome, M(c), 0, 1.04, .01).scale.set(.215, .2, .215);
    if (style === 'long') { box(hips, .4, .5, .1, c, 0, .88, .14); box(hips, .06, .36, .22, c, -.19, .9, .03); box(hips, .06, .36, .22, c, .19, .9, .03); }
    else if (style === 'bun') add(hips, GEO.sph, M(c), 0, 1.3, .08).scale.set(.1, .1, .1);
    else if (style === 'curly') [-120, -80, -40, 0, 40, 80, 120].forEach((a, i) => { const r = a * Math.PI / 180; add(hips, GEO.sph, M(c), Math.sin(r) * .19, 1.1 + (i % 2) * .07, Math.cos(r) * .19).scale.set(.08, .08, .08); });
  }
  function hatFor(hips, hat, c) {
    if (hat === 'cap') { add(hips, GEO.dome, M(c), 0, 1.07, 0).scale.set(.226, .17, .226); box(hips, .2, .02, .14, c, 0, 1.115, -.2); }
    else if (hat === 'beanie') { add(hips, GEO.dome, M(c), 0, 1.06, 0).scale.set(.232, .25, .232); add(hips, GEO.sph, M(c), 0, 1.33, 0).scale.set(.06, .06, .06); }
    else if (hat === 'crown') {
      const gold = M(0xffd24d, { metalness: .4, roughness: .4 });
      add(hips, GEO.cyl, gold, 0, 1.27, 0).scale.set(.17, .09, .17);
      for (let i = 0; i < 5; i++) { const r = i / 5 * Math.PI * 2; add(hips, GEO.cone, gold, Math.sin(r) * .15, 1.36, Math.cos(r) * .15).scale.set(.04, .1, .04); }
    }
    else if (hat === 'sunhat') { add(hips, GEO.cyl, M(0xf3d48b), 0, 1.2, 0).scale.set(.42, .02, .42); add(hips, GEO.dome, M(c), 0, 1.2, 0).scale.set(.23, .18, .23); }
  }

  // animals that walk behind their owner
  function makePet(kind, c) {
    const g = new T.Group(), P = { g, kind, legs: [], pos: new T.Vector3(), h: 0, init: false, moving: false, tail: null };
    const dark = 0x2b2b33, ear = shade(c, .75);
    const leg = (x, z, h, col) => { const l = new T.Group(); l.position.set(x, h, z); g.add(l); box(l, .07, h, .07, col == null ? c : col, 0, -h / 2, 0); P.legs.push(l); };
    if (kind === 'dog') {
      box(g, .24, .26, .52, c, 0, .4, 0); box(g, .2, .2, .2, c, 0, .56, -.33); box(g, .1, .08, .08, dark, 0, .53, -.45);
      box(g, .06, .15, .05, ear, -.11, .6, -.3); box(g, .06, .15, .05, ear, .11, .6, -.3);
      P.tail = box(g, .05, .05, .22, c, 0, .52, .34);
      leg(-.08, -.18, .27); leg(.08, -.18, .27); leg(-.08, .18, .27); leg(.08, .18, .27);
    } else if (kind === 'cat') {
      box(g, .18, .2, .42, c, 0, .34, 0); box(g, .17, .16, .16, c, 0, .5, -.26);
      add(g, GEO.cone, M(c), -.06, .63, -.26).scale.set(.04, .09, .04); add(g, GEO.cone, M(c), .06, .63, -.26).scale.set(.04, .09, .04);
      box(g, .03, .03, .02, dark, -.045, .51, -.345); box(g, .03, .03, .02, dark, .045, .51, -.345);
      P.tail = box(g, .04, .04, .3, c, 0, .48, .3);
      leg(-.06, -.14, .22); leg(.06, -.14, .22); leg(-.06, .14, .22); leg(.06, .14, .22);
    } else if (kind === 'rabbit') {
      add(g, GEO.sph, M(c), 0, .24, 0).scale.set(.16, .15, .22); add(g, GEO.sph, M(c), 0, .36, -.2).scale.set(.11, .11, .11);
      box(g, .04, .24, .03, c, -.045, .58, -.2); box(g, .04, .24, .03, c, .045, .58, -.2);
      P.tail = add(g, GEO.sph, M(0xf4f4f4), 0, .26, .22); P.tail.scale.set(.06, .06, .06);
      leg(-.07, .12, .14); leg(.07, .12, .14); leg(-.05, -.12, .12); leg(.05, -.12, .12);
    } else {                                                  // chick
      add(g, GEO.sph, M(c), 0, .22, 0).scale.set(.13, .13, .13); add(g, GEO.sph, M(c), 0, .37, -.08).scale.set(.08, .08, .08);
      const beak = add(g, GEO.cone, M(0xff8a00), 0, .36, -.17); beak.scale.set(.03, .06, .03); beak.rotation.x = -Math.PI / 2;
      box(g, .02, .02, .02, dark, -.035, .39, -.14); box(g, .02, .02, .02, dark, .035, .39, -.14);
      leg(-.04, 0, .12, 0xff8a00); leg(.04, 0, .12, 0xff8a00);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    return P;
  }

  function personFromLook(isMe, id, look) {
    const k = look, girl = k.gender === 'girl', dress = k.top === 'dress';
    const skin = LK.SKINS[k.skin], hair = LK.HAIR[k.hair], topC = LK.COLORS[k.topColor], botC = LK.COLORS[k.bottomColor], shoeC = LK.COLORS[k.shoeColor], hatC = LK.COLORS[k.hatColor];
    const R = {}, g = new T.Group(), body = new T.Group(); g.add(body); R.g = g; R.body = body;
    const hips = new T.Group(); hips.position.y = .85; body.add(hips); R.hips = hips;
    const tw = girl ? .4 : .46, td = girl ? .23 : .26;
    [[-1, 'lL'], [1, 'rL']].forEach(([s, n]) => {
      const l = new T.Group(); l.position.set(s * .13, 0, 0); hips.add(l);
      if (!dress && k.bottom === 'jeans') add(l, GEO.cyl, M(botC), 0, -.38, 0).scale.set(.1, .76, .1);
      else if (!dress && k.bottom === 'shorts') { add(l, GEO.cyl, M(botC), 0, -.16, 0).scale.set(.105, .34, .105); add(l, GEO.cyl, M(skin), 0, -.55, 0).scale.set(.085, .42, .085); }
      else add(l, GEO.cyl, M(skin), 0, -.38, 0).scale.set(.085, .76, .085);
      shoesFor(l, k.shoes, shoeC); R[n] = l;
    });
    box(hips, tw, .55, td, topC, 0, .42, 0);
    if (k.top === 'tank') box(hips, tw - .06, .1, td - .02, skin, 0, .7, 0);
    if (k.top === 'hoodie') { add(hips, GEO.sph, M(topC), 0, .74, .1).scale.set(.2, .11, .11); box(hips, .3, .14, .05, shade(topC), 0, .22, -.13); }
    if (dress) add(hips, new T.CylinderGeometry(.21, .34, .42, 14), M(topC), 0, .03, 0);
    else if (k.bottom === 'skirt') add(hips, new T.CylinderGeometry(.2, .3, .32, 14), M(botC), 0, .08, 0);
    else box(hips, tw, .16, td, botC, 0, .08, 0);
    [[-1, 'lA'], [1, 'rA']].forEach(([s, n]) => {
      const a = new T.Group(); a.position.set(s * (tw / 2 + .07), .62, 0); hips.add(a);
      if (k.top === 'tank') add(a, GEO.cyl, M(skin), 0, -.22, 0).scale.set(.065, .5, .065);
      else if (k.top === 'hoodie') add(a, GEO.cyl, M(topC), 0, -.22, 0).scale.set(.075, .5, .075);
      else { add(a, GEO.cyl, M(topC), 0, -.08, 0).scale.set(.078, .22, .078); add(a, GEO.cyl, M(skin), 0, -.33, 0).scale.set(.062, .32, .062); }
      add(a, GEO.sph, M(skin), 0, -.5, 0).scale.set(.07, .07, .07); R[n] = a;
    });
    const head = add(hips, GEO.sph, M(skin), 0, 1.02, 0); head.scale.set(.2, .22, .2);
    hairFor(hips, k.hairStyle, hair);
    box(hips, .05, .05, .02, 0x222222, -.07, 1.04, -.2); box(hips, .05, .05, .02, 0x222222, .07, 1.04, -.2);
    if (girl) { box(hips, .07, .015, .02, 0x222222, -.07, 1.075, -.2); box(hips, .07, .015, .02, 0x222222, .07, 1.075, -.2); }
    box(hips, .05, .014, .02, girl ? 0xd64b6a : 0x8a5a44, 0, .965, -.2);
    hatFor(hips, k.hat, hatC);
    R.cars = {}; g.userData.anchor = { x: 0, y: 0 }; g.traverse(o => { if (o.isMesh) o.userData.pick = true; });
    scene.add(g); pickables.push(g); R.heading = 0;
    if (k.pet !== 'none') { R.pet = makePet(k.pet, LK.PET_COLORS[k.petColor]); scene.add(R.pet.g); }
    return R;
  }
  // if anything goes wrong with a character, show the simple one instead (a drawing error must never freeze the world)
  function person(isMe, id, look) {
    if (!LK || !look) return personLegacy(isMe, id);
    try { return personFromLook(isMe, id, look); }
    catch (e) { console.warn('Character could not be drawn, using the simple one:', e); return personLegacy(isMe, id); }
  }
  function removeAvatar(R) {
    scene.remove(R.g); const i = pickables.indexOf(R.g); if (i >= 0) pickables.splice(i, 1);
    if (R.pet) scene.remove(R.pet.g);
  }

  function init() {
    c3 = document.createElement('canvas'); c3.id = 'world-3d';
    c3.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;pointer-events:none';
    const stage = document.getElementById('world-stage'); c2 = document.getElementById('world-canvas');
    stage.insertBefore(c3, c2); c2.style.cssText += ';position:absolute;left:0;top:0;z-index:1';
    R = new T.WebGLRenderer({ canvas: c3, antialias: true }); R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    scene = new T.Scene(); scene.background = new T.Color(0x0a2a66); scene.fog = new T.Fog(0x0a2a66, 60, 150);
    cam = new T.PerspectiveCamera(52, 1, .1, 200);
    scene.add(new T.HemisphereLight(0xcfe3ff, 0x6b7f55, .55));
    sun = new T.DirectionalLight(0xffe2b0, 1.05); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -30; sc.right = sc.top = 30; sc.near = 1; sc.far = 120; scene.add(sun, sun.target);

    const base = new T.Mesh(new T.PlaneGeometry(WORLD_W / S + 40, WORLD_H / S + 40), M(0x0a2a66)); base.rotation.x = -Math.PI / 2; base.position.set(WORLD_W / S / 2, -.01, WORLD_H / S / 2); base.receiveShadow = true; scene.add(base);
    // the round island: green land, a sandy beach edge and a ring of shallow water, then dark blue sea
    const CR = WORLD_R / S, CX = WORLD_CX / S, CZ = WORLD_CY / S, disc = (r0, r1, c, y) => { const m = new T.Mesh(r0 ? new T.RingGeometry(r0, r1, 120) : new T.CircleGeometry(r1, 120), M(c)); m.rotation.x = -Math.PI / 2; m.position.set(CX, y, CZ); m.receiveShadow = true; scene.add(m); };
    disc(0, CR, 0x6e9c58, 0); disc(CR - 1.6, CR, 0xf3e6bd, .006); disc(CR, CR + 2, 0x1c4fa0, .004); disc(CR + 2, CR + 4.5, 0x12388a, .003);
    // the real Blantyre roads (blantyre-map.js): one mesh per road type, so the phone only draws 5 things
    const RW = [70, 56, 44, 34, 14], RC = [0x34373e, 0x3a3d45, 0x41444d, 0x4a4d56, 0x5c5f68];
    for (let t = 0; t < 5; t++) {
      const P = [], N = [], I = []; let n = 0, hw = RW[t] / 2, y = .045 - t * .006;
      BLANTYRE.roads.forEach(([rt, c]) => {
        if (rt !== t) return;
        for (let i = 0; i < c.length - 2; i += 2) {
          let x0 = c[i], y0 = c[i + 1], x1 = c[i + 2], y1 = c[i + 3], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (!L) continue;
          dx /= L; dy /= L; x0 -= dx * hw; y0 -= dy * hw; x1 += dx * hw; y1 += dy * hw;
          const px = -dy * hw, py = dx * hw;
          [[x0 + px, y0 + py], [x0 - px, y0 - py], [x1 - px, y1 - py], [x1 + px, y1 + py]].forEach(([qx, qy]) => { P.push(qx / S, y, qy / S); N.push(0, 1, 0); });
          I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
        }
      });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I);
      const m = new T.Mesh(g, M(RC[t], { side: T.DoubleSide })); m.receiveShadow = true; scene.add(m);
    }
    WORLD_BUILDINGS.forEach(building);
    WORLD_DECOR.forEach(d => {
      const x = d.x / S, z = d.y / S, k = d.s / 56;
      if (d.e === '🌳') tree(x, z, k * 1.1, 'oak'); else if (d.e === '🌲') tree(x, z, k * 1.1, 'pine'); else if (d.e === '🌴') palm(x, z, k * 1.1); else smallThing(d.e, x, z, d.s, d.rot);
    });
    WORLD_PARKED_CARS.forEach(c => { const m = makeCar(c.e); m.position.set(c.x / S, 0, c.y / S); m.rotation.y = -Math.PI / 2; m.userData.anchor = { x: c.x, y: c.y }; scene.add(m); pickables.push(m); parked.push(m); });
    WORLD_TRAFFIC.forEach(c => { const m = makeCar(c.e); scene.add(m); traffic.push({ c, m }); });
    // camera controls: Q/E or the two buttons turn the view, mouse wheel zooms, WASD / arrows walk
    const mk = (txt, left, f) => { const b = document.createElement('button'); b.textContent = txt; b.style.cssText = 'position:absolute;bottom:84px;' + left + ';z-index:4;width:44px;height:44px;margin:0;padding:0;border-radius:50%;border:0;background:rgba(0,0,0,.45);color:#fff;font-size:22px;max-width:none'; b.onclick = f; stage.appendChild(b); return b; };
    const touch = matchMedia('(pointer:coarse)').matches, pos = n => (touch ? 'right:' : 'left:') + (12 + n * 50) + 'px';   // phones: camera buttons on the right, joystick on the left
    if (!touch) {   // computers only: on phones you drag the right side of the screen to turn the view
        mk('⟲', pos(0), () => { yaw -= .5; }); mk('⟳', pos(1), () => { yaw += .5; });
        const spinBtn = mk('🔄', pos(2), () => { spin = !spin; spinBtn.style.background = spin ? '#ff4d8d' : 'rgba(0,0,0,.45)'; spinBtn.setAttribute('aria-pressed', spin); });   // 360° view: tap to start turning around, tap again to stop
        spinBtn.title = '360° view'; spinBtn.setAttribute('aria-label', '360 degree view');
    }
    if (touch) {
      // thumb joystick on the left (like a console game): push to walk, release to stop
      const base = document.createElement('div'), knob = document.createElement('div');
      base.style.cssText = 'position:absolute;display:none;width:130px;height:130px;border-radius:50%;border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.14);pointer-events:none;z-index:4';   // floating: it appears under your thumb
      knob.style.cssText = 'position:absolute;left:38px;top:38px;width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.5);pointer-events:none';
      base.appendChild(knob); stage.appendChild(base);
      let jid = null, cen = null, jmoved = false, jdAt = 0;
      const setKeys = () => { keys.w = joy.f > .35 ? 1 : 0; keys.s = joy.f < -.35 ? 1 : 0; keys.d = joy.r > .35 ? 1 : 0; keys.a = joy.r < -.35 ? 1 : 0; };   // rooms read the keys
      const aim = e => {
        let dx = e.clientX - cen.x, dy = e.clientY - cen.y; const L = Math.hypot(dx, dy), m = 52; if (L > m) { dx *= m / L; dy *= m / L; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; joy.r = dx / m; joy.f = -dy / m; setKeys();
      };
      const stop = () => { jid = null; joy.f = joy.r = 0; knob.style.transform = ''; setKeys(); };
      // touch the left part of the game and drag: the joystick appears where your thumb is. A quick tap still walks to that spot.
      stage.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch' || e.target.id !== 'world-canvas' || e.clientX >= innerWidth * .45 || jid !== null) return;
        jid = e.pointerId; cen = { x: e.clientX, y: e.clientY }; jmoved = false;
        const r = stage.getBoundingClientRect(); base.style.left = (e.clientX - r.left - 65) + 'px'; base.style.top = (e.clientY - r.top - 65) + 'px';
      });
      addEventListener('pointermove', e => { if (e.pointerId !== jid) return; if (!jmoved && Math.hypot(e.clientX - cen.x, e.clientY - cen.y) > 10) { jmoved = true; base.style.display = 'block'; } if (jmoved) aim(e); });
      const jend = e => { if (e.pointerId !== jid) return; if (jmoved) jdAt = Date.now(); base.style.display = 'none'; stop(); };
      addEventListener('pointerup', jend); addEventListener('pointercancel', jend);
      // drag on the right side of the screen to turn the camera (a quick tap still walks there)
      let drag = null, draggedAt = 0;
      stage.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.target.id === 'world-canvas' && e.clientX >= innerWidth * .45) drag = { id: e.pointerId, x: e.clientX, moved: false }; });
      addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x; if (drag.moved || Math.abs(dx) > 8) { drag.moved = true; yaw -= dx * .008; drag.x = e.clientX; } });
      const endDrag = e => { if (drag && e.pointerId === drag.id) { if (drag.moved) draggedAt = Date.now(); drag = null; } };
      addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
      addEventListener('click', e => { if (Date.now() - Math.max(draggedAt, jdAt) < 400 && e.target.id === 'world-canvas') { e.stopPropagation(); e.preventDefault(); } }, true);
    }
    c2.addEventListener('wheel', e => { dist = clamp(dist + e.deltaY * .01, 7, 24); e.preventDefault(); }, { passive: false });
    const typing = e => /INPUT|TEXTAREA/.test((e.target.tagName || ''));
    addEventListener('keydown', e => { if (typing(e)) return; const k = e.key.toLowerCase(); if ('wasd'.includes(k) && k.length === 1) keys[k] = 1; else if (e.key === 'ArrowUp') keys.w = 1; else if (e.key === 'ArrowDown') keys.s = 1; else if (e.key === 'ArrowLeft') keys.a = 1; else if (e.key === 'ArrowRight') keys.d = 1; else if (k === 'q') yaw -= .4; else if (k === 'e') yaw += .4; });
    addEventListener('keyup', e => { const k = e.key.toLowerCase(); if ('wasd'.includes(k) && k.length === 1) keys[k] = 0; else if (e.key === 'ArrowUp') keys.w = 0; else if (e.key === 'ArrowDown') keys.s = 0; else if (e.key === 'ArrowLeft') keys.a = 0; else if (e.key === 'ArrowRight') keys.d = 0; });
  }

  /* ---------- per-frame ---------- */
  function updateScene(users, t, now) {
    const me = worldUsers[currentUser.id];
    // people
    users.forEach(u => {
      const look = lookOf(u), sig = LK && look ? LK.sig(look) : '';
      let R = avatars[u.userId], keepHeading = 0;
      if (R && R.sig !== sig) { keepHeading = R.heading; removeAvatar(R); R = null; }          // their look changed: build the new character
      if (!R) { R = avatars[u.userId] = person(u.userId === currentUser.id, u.userId, look); R.sig = sig; R.heading = keepHeading; }
      R.seen = true; const g = R.g;
      const P = safe(hooks.place, u, null);      // null = normal town behaviour; otherwise {x, z, heading, moving, phase, sit:{y}} in 3D units
      g.position.set(P ? P.x : u.dx / S, 0, P ? P.z : u.dy / S); g.userData.anchor.x = u.dx; g.userData.anchor.y = u.dy;
      const mx = u.x - u.dx, mz = u.y - u.dy;
      if (P && P.heading !== undefined) R.heading += adiff(R.heading, P.heading) * .3;
      else if (Math.hypot(mx, mz) > .4) R.heading += adiff(R.heading, heading(mx, mz)) * .25;
      g.rotation.y = R.heading;
      const mv = P && P.moving !== undefined ? P.moving : u.moving, sit = P && P.sit ? P.sit : null;
      const dancing = u.emote && u.emote.type === 'dance', ph = ((P && P.phase !== undefined ? P.phase : u.phase) || 0) * .55, sw = mv ? Math.sin(ph) : 0;
      if (u.vehicle) {
        R.cars[u.vehicle] = R.cars[u.vehicle] || makeCar(u.vehicle);
        Object.entries(R.cars).forEach(([e, c]) => { c.visible = e === u.vehicle; if (!c.parent) g.add(c); });
        R.hips.position.y = carSeatY(u.vehicle); R.lL.visible = R.rL.visible = false; R.body.scale.setScalar(.7); R.body.position.set(0, 0, .1); R.body.rotation.y = 0; R.lA.rotation.x = R.rA.rotation.x = 1.3;
      } else if (sit) {                                                                    // sitting on a chair, sofa or bench
        Object.values(R.cars).forEach(c => { c.visible = false; });
        R.lL.visible = R.rL.visible = true; R.body.scale.setScalar(1); R.body.position.set(0, 0, 0); R.body.rotation.y = 0;
        R.hips.position.y = sit.y; R.lL.rotation.x = R.rL.rotation.x = 1.45; R.lL.rotation.z = R.rL.rotation.z = 0;
        R.lA.rotation.x = R.rA.rotation.x = .75; R.lA.rotation.z = -.05; R.rA.rotation.z = .05;
      } else {
        Object.values(R.cars).forEach(c => { c.visible = false; });
        R.lL.visible = R.rL.visible = true; R.body.scale.setScalar(1); R.body.position.set(0, 0, 0);
        R.hips.position.y = .85 + (mv ? -Math.abs(Math.sin(ph)) * .06 : 0) + (dancing ? Math.abs(Math.sin(now / 130)) * .2 : 0);
        R.lL.rotation.x = sw * .8; R.rL.rotation.x = -sw * .8;
        R.lA.rotation.x = dancing ? 2.6 + Math.sin(now / 110) * .5 : -sw * .7; R.rA.rotation.x = dancing ? 2.6 - Math.sin(now / 110) * .5 : sw * .7;
        R.lA.rotation.z = dancing ? .4 : -.05; R.rA.rotation.z = dancing ? -.4 : .05;
        R.body.rotation.y = dancing ? Math.sin(now / 160) * .6 : 0;
      }
      // the pet trots behind its owner (and waits out of sight while the owner rides in a car)
      if (R.pet) try {
        const P = R.pet;
        if (u.vehicle) P.g.visible = false;
        else {
          const fx = -Math.sin(R.heading), fz = -Math.cos(R.heading);
          const tx = g.position.x - fx * 1.25 - fz * .7, tz = g.position.z - fz * 1.25 + fx * .7;
          if (!P.init || Math.hypot(P.pos.x - tx, P.pos.z - tz) > 8) { P.pos.set(tx, 0, tz); P.init = true; }
          const dx = tx - P.pos.x, dz = tz - P.pos.z;
          P.moving = Math.hypot(dx, dz) > .25;
          P.pos.x += dx * .1; P.pos.z += dz * .1;
          P.h += adiff(P.h, P.moving ? heading(dx, dz) : R.heading) * .15;
          P.g.visible = true; P.g.position.set(P.pos.x, 0, P.pos.z); P.g.rotation.y = P.h;
          P.legs.forEach((l, i) => { l.rotation.x = P.moving ? Math.sin(now / 80 + (i % 2 ? Math.PI : 0)) * .7 : 0; });
          if (P.tail) P.tail.rotation.y = Math.sin(now / 150) * .5;
        }
      } catch (e) { console.warn('Pet could not be updated:', e); }
    });
    Object.keys(avatars).forEach(id => { const R = avatars[id]; if (!R.seen) { removeAvatar(R); delete avatars[id]; } else R.seen = false; });
    // traffic follows the clock, exactly like the 2D town
    traffic.forEach(({ c, m }) => { const p = worldTrafficPos(c, t); m.position.set(p.x / S, 0, p.y / S); m.rotation.y = { E: -Math.PI / 2, W: Math.PI / 2, S: Math.PI, N: 0 }[c.lane]; });
    // portals
    const live = worldActivePortals(), ids = {};
    live.forEach(p => {
      ids[p.id] = 1; let P = portals[p.id];
      if (!P) {
        const g = new T.Group(); g.position.set(p.x / S, 1.5, p.y / S);
        const ring = add(g, new T.TorusGeometry(1, .1, 10, 40), new T.MeshBasicMaterial({ color: 0xd27bff }), 0, 0, 0, false); ring.scale.set(.8, 1.2, 1);
        const ring2 = add(g, new T.TorusGeometry(.8, .06, 10, 40), new T.MeshBasicMaterial({ color: 0x6df2ff }), 0, 0, .02, false); ring2.scale.set(.8, 1.2, 1);
        const disc = add(g, new T.CircleGeometry(.95, 32), new T.MeshBasicMaterial({ color: 0x12052a }), 0, 0, -.02, false); disc.scale.set(.8, 1.2, 1);
        const glow = glowSprite('rgba(170,80,255,.9)', 6); g.add(glow);
        g.userData.anchor = { x: p.x, y: p.y }; g.traverse(o => { if (o.isMesh) o.userData.pick = true; });
        scene.add(g); pickables.push(g); P = portals[p.id] = { g, ring, ring2, glow, p };
      }
      const used = worldUsedPortals.has(p.id);
      P.ring.material.color.setHex(used ? 0x888888 : 0xd27bff); P.ring2.material.color.setHex(used ? 0x666666 : 0x6df2ff); P.glow.material.opacity = used ? .25 : .9;
      P.ring.rotation.z = t * 1.5; P.ring2.rotation.z = -t * 2.2; P.g.scale.setScalar(1 + Math.sin(t * 4) * .04); P.p = p;
    });
    Object.keys(portals).forEach(id => { if (!ids[id]) { scene.remove(portals[id].g); pickables.splice(pickables.indexOf(portals[id].g), 1); delete portals[id]; } });
    // sea waves
    if (sea) { const a = sea.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(t * 1.6 + seaBase[i * 3] * 1.1 + seaBase[i * 3 + 1] * .8) * .07); a.needsUpdate = true; }
    // camera follows me
    const cf = safe(hooks.camTarget, null, null), inRoom = !!(window.W3Rooms && window.W3Rooms.current && window.W3Rooms.current());
    const low = !cf && !inRoom, pitch = low ? .3 : inRoom ? .55 : .95;          // outside: camera sits behind the character, like a normal 3D game
    if (low && spin) yaw += .014;                                 // 360° view: slowly turn all the way round the character
    else if (low && me && !keyDriven) {                                         // and swings round behind them as they walk
      const A = avatars[currentUser.id];
      if (A && Math.hypot(me.x - me.dx, me.y - me.dy) > 2) yaw += adiff(yaw, A.heading) * .02;
    }
    const fx = cf ? cf.x : (me ? me.dx / S : 30), fz = cf ? cf.z : (me ? me.dy / S : 19);
    if (cf && cf.maxYaw) yaw = clamp(yaw, -cf.maxYaw, cf.maxYaw);
    const want = new T.Vector3(fx + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + (low ? 2.2 : inRoom ? 1.6 : 1), fz + Math.cos(yaw) * Math.cos(pitch) * dist);
    if ((cf && cf.snap) || window.__w3Snap) { window.__w3Snap = false; camPos.copy(want); camLook.set(fx, low ? 1.9 : inRoom ? 1.3 : 1, fz); } else { camPos.lerp(want, .12); camLook.lerp(new T.Vector3(fx, low ? 1.9 : inRoom ? 1.3 : 1, fz), .2); }
    if (me && !cf) fadeTowers(me.dx / S, me.dy / S);
    cam.position.copy(camPos); cam.lookAt(camLook);
    sun.position.set(fx - 18, 34, fz - 10); sun.target.position.set(fx, 0, fz);
  }

  function overlay(ctx, users, now, t) {
    ctx.setTransform(worldDpr, 0, 0, worldDpr, 0, 0); ctx.clearRect(0, 0, worldCssW, worldCssH);
    const proj = (x, y, z) => { const v = new T.Vector3(x, y, z).project(cam); return v.z > 1 ? null : { x: (v.x * .5 + .5) * worldCssW, y: (-v.y * .5 + .5) * worldCssH }; };
    users.forEach(u => {
      const P = safe(hooks.place, u, null), p = proj(P ? P.x : u.dx / S, (u.vehicle ? 2.6 : 2.1) - (P && P.sit ? .35 : 0), P ? P.z : u.dy / S); if (!p) return;
      const isMe = u.userId === currentUser.id, img = u.profilePicture ? getWorldImage(u.profilePicture) : null;
      ctx.save(); ctx.setTransform(worldDpr, 0, 0, worldDpr, 0, 0);
      ctx.beginPath(); ctx.arc(p.x, p.y - 24, 15, 0, Math.PI * 2); ctx.fillStyle = isMe ? '#ff4d8d' : '#4d7cff'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
      if (img) { ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y - 24, 13, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(img, p.x - 13, p.y - 37, 26, 26); ctx.restore(); }
      ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.fillStyle = '#222';
      ctx.strokeText(u.name, p.x, p.y - 2); ctx.fillText(u.name, p.x, p.y - 2); ctx.restore();
      // speech bubbles and emotes use the existing drawing code, anchored above the name badge
      if (u.bubble || u.emote) {
        ctx.save(); ctx.setTransform(worldDpr, 0, 0, worldDpr, (p.x - u.dx) * worldDpr, (p.y - 52 - u.dy) * worldDpr);
        if (u.bubble) drawWorldBubble(ctx, u, now); if (u.emote) drawWorldEmote(ctx, u, now); ctx.restore();
      }
    });
    worldActivePortals().forEach(pp => {
      const p = proj(pp.x / S, 3.3, pp.y / S); if (!p) return;
      const s = Math.ceil(Math.max(0, pp.endsAt - Date.now()) / 1000), txt = worldUsedPortals.has(pp.id) ? '🔒 Sealed' : '🌀 Portal ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.fillStyle = '#fff'; ctx.strokeText(txt, p.x, p.y); ctx.fillText(txt, p.x, p.y);
    });
    drawWorldMinimap(ctx);
  }

  window.drawWorld = function () {
    if (failed()) return origDraw();
    if (!started) { try { init(); ON = true; } catch (e) { console.warn('3D town unavailable, using the flat town:', e); window.__w3dFail = true; return origDraw(); } started = true; }
    if (!worldCtx || !worldCssW) return;
    const now = performance.now(), t = Date.now() / 1000, users = Object.values(worldUsers), me = worldUsers[currentUser.id];
    // keyboard walking: aim a point ahead of me in the direction of the keys (relative to the camera)
    const jon = Math.hypot(joy.f, joy.r) > .2;
    if (me && (keys.w || keys.s || keys.a || keys.d || jon)) {
      const f = jon ? joy.f : (keys.w ? 1 : 0) - (keys.s ? 1 : 0), r = jon ? joy.r : (keys.d ? 1 : 0) - (keys.a ? 1 : 0);   // the joystick can walk in any direction
      const dx = -Math.sin(yaw) * f + Math.cos(yaw) * r, dz = -Math.cos(yaw) * f - Math.sin(yaw) * r;
      worldTarget = { x: clamp(me.x + dx * 160, WORLD_PAD, WORLD_W - WORLD_PAD), y: clamp(me.y + dz * 160, WORLD_PAD, WORLD_H - WORLD_PAD) }; keyDriven = true;
    } else if (keyDriven) { worldTarget = null; keyDriven = false; }
    updateWorldMovement(now); worldPortalTick();
    users.forEach(u => {
      if (u.dx === undefined) { u.dx = u.x; u.dy = u.y; }
      if (Math.abs(u.x - u.dx) > .5) u.face = u.x > u.dx ? 1 : -1;
      u.dx += (u.x - u.dx) * .35; u.dy += (u.y - u.dy) * .35;
      u.moving = Math.hypot(u.x - u.dx, u.y - u.dy) > .6; if (u.moving) u.phase = (u.phase || 0) + .4;
    });
    const w = worldCssW, h = worldCssH;
    if (c3.width !== Math.floor(w * R.getPixelRatio()) || c3.height !== Math.floor(h * R.getPixelRatio())) { R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    updateScene(users, t, now); R.render(scene, cam); safe(hooks.frame, now);
    overlay(worldCtx, users, now, t);
  };
  const failed = () => !!window.__w3dFail;

  // a tap on the screen becomes a spot on the ground (or the person / car / portal that was tapped)
  window.worldEventPoint = function (e) {
    if (!ON) return origPoint(e);
    const r = c2.getBoundingClientRect();
    ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, cam);
    const hit = ray.intersectObjects(pickables, true)[0];
    if (hit) { let o = hit.object; while (o && !(o.userData && o.userData.anchor)) o = o.parent; if (o) return { x: o.userData.anchor.x, y: o.userData.anchor.y }; }
    const p = new T.Vector3();
    if (ray.ray.intersectPlane(plane, p)) return { x: p.x * S, y: p.z * S };
    return origPoint(e);
  };
  window.W3D = {
    focus: on => { dist = on ? 6 : 9; }, avatars: () => avatars, hooks,
    api: () => ({ T, S, scene, cam, add, box, M, GEO, textSprite, makeCar, clamp, adiff, heading, ready: ON }),
    keys: () => keys, yaw: () => yaw, canvas: () => c2, setDist: d => { dist = d; }, getDist: () => dist
  };
})();
