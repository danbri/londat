// Layer "characters" of the Three.js port (docklands/): small SDF characters, written in the Lucid S-expression format
// (Lucid Goose, danbri/glitchcan-minigam lucidleangoose/), that roam the model round the view. Owner, 2026-12-14: "I want
// these to roam our opendata opensource google earth replacement, with ai apis infusing them with unpredictability".
// Mesh: each .sexpr file in docklands/sdf/characters/ is evaluated on the CPU (sdf/lucid-mesh.js, Lucid's own distance
// and colour rules) and meshed by surface nets in a worker (sdf/mesh-worker.js); one mesh per kind, one Mesh per
// character. A file whose shapes read $time (only walk-test.sexpr of the six) is also meshed as a cycle of POSES (ANIM
// below); while the character walks the layer swaps its geometry by walk phase, and when it stands it takes the first pose.
// The other five are one fixed shape (time 0). The whole-figure motion (walk, hop, turn, squash) applies to all of them.
// Behaviour, three sources, the newest wins until it runs out:
//   local  - a seeded random walk: a goal 20-150 m away every few seconds, moods that change now and then;
//   agent  - the page tools list_characters and steer_character (api.js): any AI or script with the page tools (WebMCP,
//            the view MCP server, the foafos frame bridge) sets a goal, a mood, a line to say, or an action;
//   ai     - optional, off until the visitor ticks it: ?charbrain=URL names an HTTP endpoint (for example
//            cwplans/tools/character-brain.mjs on the owner's machine) that is asked, one character at a time, for a
//            mood, a line and a goal. No API key is in the page. What is sent: the character's name, mood, position
//            (lon, lat) and the named places near it (features_at). Not sent: the visitor's location or anything else.
// Model mode only (the London model box); not on the globe yet. Skill: docklands-3d-page, "SDF characters".
import { WU } from '../water.js';
import { geoOf, lonLatOf } from '../overlay-kit.js';

const KINDS = ['ring-world', 'puppy', 'pink-elephant', 'hippo-v1', 'draggo2', 'walk-test'];
// poses per kind for the files that read $time: frames over one cycle of `period` s of the file's own time. walk-test's legs
// turn by legSwing * sin(time * walkSpeed), walkSpeed 2, so one stride is pi s. One stride = one turn of the walk phase c.ph.
const ANIM = { 'walk-test': { frames: 8, period: Math.PI, res: 40 } };
const MOODS = { calm: { v: 1.2, hop: .05, pause: .3 }, curious: { v: 1.8, hop: .08, pause: .45 }, excited: { v: 3.2, hop: .35, pause: .1 }, sleepy: { v: .5, hop: 0, pause: .7 }, grumpy: { v: 1.0, hop: .02, pause: .2 }, playful: { v: 2.4, hop: .25, pause: .2 } };
const ACTIONS = ['hop', 'spin', 'stop', 'wander', 'follow_view'];
const TAU = Math.PI * 2, FAR = 1500, DRAW = 2500;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => { a %= TAU; return a < -Math.PI ? a + TAU : a > Math.PI ? a - TAU : a; };

export default {
  id: 'characters', label: 'SDF characters (AI-steerable)', on: true, menu: 'layers/sim',
  async init(ctx, on) {
    const { THREE, esc } = ctx, qs = ctx.qs, geo = geoOf(ctx.A), ll = (x, z) => lonLatOf(ctx.A, geo, x, z);
    const SIZE = Math.min(Math.max(+(qs.get('charsize') || 5), .5), 100), COUNT = Math.min(Math.max(+(qs.get('chars') || 8), 0), 64);
    const group = new THREE.Group(); group.name = 'characters';
    const R = rng(+(qs.get('charseed') || 20261214));
    let visible = on, home = null, frames = 0, ready = false;

    // ---------- meshes, from the worker (one per kind)
    const base = new URL('../sdf/characters/', import.meta.url), worker = new Worker(new URL('../sdf/mesh-worker.js', import.meta.url), { type: 'module' });
    const pending = new Map(); let seq = 0;
    worker.onmessage = ({ data }) => { const p = pending.get(data.id); pending.delete(data.id); if (p) data.error ? p.reject(new Error(data.error)) : p.resolve(data); };
    const meshOf = (text, a) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); worker.postMessage({ id, text, res: 40, frames: a?.frames, period: a?.period, fres: a?.res }); });
    const kinds = new Map(), failed = [];
    const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: .55, metalness: .05 });
    async function loadKind(k) {
      try {
        const text = await (await fetch(new URL(k + '.sexpr', base))).text(), r = await meshOf(text, ANIM[k]);
        const geom = m => { const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
          g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3)); g.setIndex(new THREE.BufferAttribute(m.indices, 1)); return g; };
        const list = (r.frames || [r.mesh]).map(geom), g = list[0];
        // scale so that the figure (the first pose's own vertices, not the padded meshing box) is SIZE m on its longest side,
        // feet (lowest vertex) at y = 0, centred in x and z; the same transform for every pose, so the poses do not jump
        g.computeBoundingBox(); const { min: b0, max: b1 } = g.boundingBox, s = SIZE / Math.max(b1.x - b0.x, b1.y - b0.y, b1.z - b0.z);
        for (const q of list) { q.translate(-(b0.x + b1.x) / 2, -b0.y, -(b0.z + b1.z) / 2); q.scale(s, s, s); q.computeBoundingSphere(); }
        const bytes = (r.frames || [r.mesh]).reduce((a, m) => a + m.positions.byteLength + m.normals.byteLength + m.colors.byteLength + m.indices.byteLength, 0);
        kinds.set(k, { geometry: g, poses: list.length > 1 ? list : null, title: r.title || k, ms: Math.round(r.ms), frameMs: r.frameMs ? Math.round(r.frameMs) : null, bytes, height: (b1.y - b0.y) * s, file: k + '.sexpr' }); return true;
      } catch (e) { failed.push(k + ': ' + e.message); console.warn('characters', k, e); return false; }
    }

    // ---------- the walkable network: the model's OSM footpaths and roads (A.lines k 'foot' or 'road', not in tunnels), as
    // in the pixel style's walkers (styles.js makeActors). A character walks along one polyline; at its end it takes another
    // that starts within JOIN m (OSM ways usually meet at their ends), or turns back. So it keeps off buildings and water.
    const JOIN = 8, GC = 25, PATHS = [], ENDS = new Map(), key = (x, z) => Math.floor(x / GC) + ',' + Math.floor(z / GC);
    for (const l of ctx.A.lines || []) {
      if (l.tunnel || (l.k !== 'foot' && l.k !== 'road')) continue;
      const q = ctx.dec(l.q, 3), pts = []; for (let i = 0; i < q.length; i += 3) pts.push([q[i], q[i + 1], q[i + 2]]);
      if (pts.length < 2) continue; const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const pl = { pts, cum, len: cum.at(-1), foot: l.k === 'foot' }; if (pl.len < 3) continue; PATHS.push(pl);
      for (const e of [0, 1]) { const P = e ? pts.at(-1) : pts[0], k = key(P[0], P[1]); if (!ENDS.has(k)) ENDS.set(k, []); ENDS.get(k).push({ pl, e }); }
    }
    function along(pl, s) { s = Math.max(0, Math.min(pl.len, s)); let lo = 0, hi = pl.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pl.cum[m] <= s) lo = m; else hi = m; }
      const a = pl.pts[lo], b = pl.pts[hi], t = (s - pl.cum[lo]) / Math.max(1e-3, pl.cum[hi] - pl.cum[lo]); return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, hx: b[0] - a[0], hz: b[1] - a[1] }; }
    function endsNear(x, z) { const out = [], i0 = Math.floor(x / GC), j0 = Math.floor(z / GC); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const E of ENDS.get(i + ',' + j) || []) { const P = E.e ? E.pl.pts.at(-1) : E.pl.pts[0]; if (Math.hypot(P[0] - x, P[1] - z) < JOIN) out.push(E); } return out; }
    function nearestPath(x, z, rMax = 300) { let best = null, bd = rMax; for (const pl of PATHS) { const P = pl.pts; if (Math.hypot(P[0][0] - x, P[0][1] - z) > pl.len + rMax) continue;
      for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i][0] - x, P[i][1] - z); if (d < bd) { bd = d; best = { pl, s: pl.cum[i] }; } } } return best; }

    // ---------- the characters
    const chars = [];
    const groundY = (x, z) => Math.max(ctx.groundAt(x, z), WU.tideLevel.value);
    function spawn(cx, cz) {
      home = { x: cx, z: cz }; const list = [...kinds.keys()]; if (!list.length) return;
      for (const c of chars) { group.remove(c.mesh); if (c.bubble) c.bubble.remove(); } chars.length = 0;
      for (let i = 0; i < COUNT; i++) {
        const k = list[i % list.length], K = kinds.get(k), a = R() * TAU, d = 20 + R() * 100, at = nearestPath(cx + Math.cos(a) * d, cz + Math.sin(a) * d);
        const mesh = new THREE.Mesh(K.geometry, mat); mesh.castShadow = true; mesh.layers.enable(7);   // layer 7: the line and vector-CRT styles draw edges of this layer (styles.js)
        const c = { id: 'c' + (i + 1), kind: k, name: K.title + (i >= list.length ? ' ' + (1 + Math.floor(i / list.length)) : ''), pl: at && at.pl, s: at ? at.s : 0, dir: R() < .5 ? 1 : -1, x: cx, z: cz, y: 0, yaw: R() * TAU,
          mood: Object.keys(MOODS)[Math.floor(R() * 6)], goal: null, moving: true, doing: 'walking', said: '', saidAt: 0, by: 'local', until: 0, next: 0, ph: R() * TAU, spin: 0, mesh, bubble: null, r: rng(Math.floor(R() * 2 ** 31)) };
        if (!c.pl) { c.x = cx + Math.cos(a) * d; c.z = cz + Math.sin(a) * d; c.moving = false; c.doing = 'standing (no path near)'; }
        group.add(mesh); chars.push(c);
      }
    }
    // local brain: one decision every 3-12 s while no agent or AI intent is in force: walk on, stop and look round, or turn back
    function think(c, now) {
      if (c.by !== 'local' && now < c.until) return; if (c.by !== 'local') { c.by = 'local'; c.action = null; c.goal = null; }
      if (now < c.next) return; c.next = now + 3000 + c.r() * 9000;
      if (c.r() < .12) c.mood = Object.keys(MOODS)[Math.floor(c.r() * 6)];
      const r = c.r(); if (r < MOODS[c.mood].pause) { c.moving = false; c.doing = 'looking round'; } else { c.moving = !!c.pl; if (r > .9) c.dir = -c.dir; c.doing = c.pl ? (c.pl.foot ? 'walking along a footpath' : 'walking along a street') : 'standing'; }
      // stray too far from the centre of the view: head back towards it
      if (home && Math.hypot(c.x - home.x, c.z - home.z) > 400) { c.goal = { x: home.x, z: home.z }; c.moving = true; c.doing = 'heading back towards the view'; }
    }
    // at the end of a polyline: the joining polyline whose far end is nearest the goal (a little noise), else a random one
    function junction(c) {
      const P = c.dir > 0 ? c.pl.pts.at(-1) : c.pl.pts[0], opts = endsNear(P[0], P[1]).filter(E => E.pl !== c.pl);
      if (!opts.length) { c.dir = -c.dir; return; }
      let E; if (c.goal) { let bd = 1e18; for (const o of opts) { const F = o.e ? o.pl.pts[0] : o.pl.pts.at(-1), d = Math.hypot(F[0] - c.goal.x, F[1] - c.goal.z) * (1 + .15 * c.r()); if (d < bd) { bd = d; E = o; } } }
      else E = opts[Math.floor(c.r() * opts.length)];
      c.pl = E.pl; c.dir = E.e ? -1 : 1; c.s = E.e ? E.pl.len : 0;
    }
    function step(c, dt, now) {
      const M = MOODS[c.mood] || MOODS.calm, agent = c.by !== 'local' && now < c.until;
      if (c.action === 'follow_view' && agent) { const t = ctx.controls.target; c.goal = { x: t.x, z: t.z }; c.moving = true; }
      if (c.goal && Math.hypot(c.goal.x - c.x, c.goal.z - c.z) < 15) { c.goal = null; c.moving = c.action === 'follow_view' && agent ? false : c.moving; c.doing = 'arrived, looking round'; if (c.by === 'local') c.moving = false; }
      if (c.moving && c.pl && c.spin <= 0) {
        if (c.goal) {   // on a goal: walk the way along this polyline that ends nearer the goal
          const A0 = c.pl.pts[0], A1 = c.pl.pts.at(-1), d0 = Math.hypot(A0[0] - c.goal.x, A0[1] - c.goal.z), d1 = Math.hypot(A1[0] - c.goal.x, A1[1] - c.goal.z);
          if (!c.turned) { c.dir = d1 < d0 ? 1 : -1; c.turned = true; } }
        const v = M.v * (agent ? 1.4 : 1); c.s += c.dir * v * dt; c.ph += dt * (4 + v * 2);
        if (c.s <= 0 || c.s >= c.pl.len) { c.s = Math.max(0, Math.min(c.pl.len, c.s)); junction(c); c.turned = true; }
        const p = along(c.pl, c.s), want = Math.atan2(p.hx * c.dir, p.hz * c.dir); c.x = p.x; c.z = p.z; c.y = Math.max(p.y, WU.tideLevel.value);
        c.yaw += wrap(want - c.yaw) * Math.min(1, dt * 5);
      } else { c.ph += dt * 1.5; if (!c.pl) c.y = groundY(c.x, c.z); else { const p = along(c.pl, c.s); c.x = p.x; c.z = p.z; c.y = Math.max(p.y, WU.tideLevel.value); } }
      if (c.spin > 0) { const a = Math.min(c.spin, dt * 6); c.yaw += a; c.spin -= a; }
      const hop = (c.action === 'hop' && agent ? .6 : M.hop) * SIZE * Math.abs(Math.sin(c.ph));
      const m = c.mesh; m.position.set(c.x, c.y + hop, c.z); m.rotation.set(0, c.yaw, 0);
      const P = kinds.get(c.kind).poses;   // a file with its own animation: the pose for this walk phase, the first pose when still
      if (P) { const g = c.moving && c.pl && c.spin <= 0 ? P[Math.floor((c.ph / TAU % 1 + 1) % 1 * P.length) % P.length] : P[0]; if (m.geometry !== g) m.geometry = g; }
      const sq = 1 + (M.hop ? .08 * Math.sin(c.ph * 2) : .02 * Math.sin(now / 600 + c.ph)); m.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    }

    // ---------- speech bubbles (DOM, above the head; not in the pixel style, which has its own camera)
    const v3 = new THREE.Vector3();
    function bubbles(now) {
      const px = globalThis.__docklandsStyles && globalThis.__docklandsStyles.mode === 'pixel', W = innerWidth, H = innerHeight;
      for (const c of chars) {
        const show = visible && !px && c.said && now - c.saidAt < 9000 && c.mesh.visible;
        if (!show) { if (c.bubble) c.bubble.hidden = true; continue; }
        if (!c.bubble) { const b = document.createElement('div'); b.className = 'charBubble'; b.style.cssText = 'position:fixed;z-index:4;pointer-events:none;max-width:220px;padding:4px 8px;border-radius:10px;background:rgba(255,255,255,.92);color:#111;font:13px/1.3 system-ui,sans-serif;transform:translate(-50%,-100%);box-shadow:0 1px 4px rgba(0,0,0,.4)'; document.body.appendChild(b); c.bubble = b; }
        v3.set(c.x, c.y + kinds.get(c.kind).height * 1.15, c.z).project(ctx.camera);
        const off = v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1 || ctx.camera.position.distanceTo(c.mesh.position) > 700;
        c.bubble.hidden = off; if (off) continue;
        if (c.bubble.textContent !== c.said) c.bubble.textContent = c.said;
        c.bubble.style.left = ((v3.x + 1) / 2 * W) + 'px'; c.bubble.style.top = ((1 - v3.y) / 2 * H) + 'px';
      }
    }

    let last = performance.now();
    function frame() {
      if (!visible || !ready || !kinds.size) return;
      const now = performance.now(), dt = Math.min(.25, (now - last) / 1000); last = now; frames++;
      const t = ctx.controls.target;
      if (!home || (Math.hypot(t.x - home.x, t.z - home.z) > FAR && !chars.some(c => c.by !== 'local' && now < c.until))) spawn(t.x, t.z);
      let near = false; const cam = ctx.camera.position;
      for (const c of chars) { think(c, now); step(c, dt, now); const far = cam.distanceTo(c.mesh.position) > DRAW; c.mesh.visible = !far; if (!far) near = true; }
      bubbles(now); brainTick(now);
      if (near && (ctx.eyeAbove || 0) < 3000) ctx.draw();   // the page draws on demand: keep drawing while a character is in range
    }
    ctx.onFrame(frame);

    // ---------- steering (the page tools and the optional AI endpoint)
    const find = id => chars.find(c => c.id === id || c.name.toLowerCase() === String(id).toLowerCase());
    function summary(c) { const [lon, lat] = ll(c.x, c.z); return { id: c.id, name: c.name, kind: c.kind, lon: +lon.toFixed(6), lat: +lat.toFixed(6), mood: c.mood, doing: c.doing, said: c.said || null, steered_by: c.by, goal: c.goal ? ll(c.goal.x, c.goal.z).map(v => +v.toFixed(6)) : null }; }
    function steer(a, by = 'agent') {
      const c = find(a.id); if (!c) throw new Error('no character ' + a.id + '; ids from list_characters: ' + chars.map(c => c.id).join(', '));
      const now = performance.now(), dur = Math.min(Math.max(+(a.duration_s ?? 60), 1), 600) * 1000;
      if (a.mood != null) { if (!MOODS[a.mood]) throw new Error('mood must be one of ' + Object.keys(MOODS).join(', ')); c.mood = a.mood; }
      if (a.say != null) { c.said = String(a.say).slice(0, 160); c.saidAt = now; }
      if (a.lon != null && a.lat != null) { const [x, z] = geo(+a.lon, +a.lat); if (!(Math.hypot(x - home.x, z - home.z) < 5000)) throw new Error('goal is more than 5 km from the characters\' area'); c.goal = { x, z }; c.moving = true; c.turned = false; c.doing = 'walking to a chosen place'; }
      else if (a.east_m != null || a.north_m != null) { c.goal = { x: c.x + (+a.east_m || 0), z: c.z - (+a.north_m || 0) }; c.moving = true; c.turned = false; c.doing = 'walking to a chosen place'; }   // model z = -north
      if (a.action != null) { if (!ACTIONS.includes(a.action)) throw new Error('action must be one of ' + ACTIONS.join(', ')); c.action = a.action;
        if (a.action === 'stop') { c.goal = null; c.moving = false; c.doing = 'standing still'; } if (a.action === 'spin') c.spin = TAU; if (a.action === 'wander') { c.goal = null; c.moving = !!c.pl; c.doing = 'wandering'; } if (a.action === 'follow_view') { c.turned = false; c.doing = 'following the view'; } }
      c.by = by; c.until = now + dur; ctx.draw(); return summary(c);
    }

    // optional AI endpoint (?charbrain=URL): off until the visitor ticks it; one request at a time, one character every 15 s
    const BRAIN = qs.get('charbrain'); let brainOn = false, busy = false, nextAsk = 0, turn = 0, brainNote = null, asked = 0, brainErr = '';
    async function brainTick(now) {
      if (!BRAIN || !brainOn || busy || now < nextAsk || !chars.length) return; busy = true; nextAsk = now + 15000;
      const c = chars[turn++ % chars.length], me = summary(c);
      try {
        let near = null; try { const f = await globalThis.docklands?.callTool?.('features_at', { lon: me.lon, lat: me.lat }); near = f ? { places: (f.nearest || f.places || []).slice?.(0, 5), building: f.building?.name || null, water: f.water || null, park: f.park || null } : null; } catch {}
        const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 20000);
        const r = await fetch(BRAIN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ character: { name: me.name, kind: me.kind, mood: me.mood, doing: me.doing, said: me.said, lon: me.lon, lat: me.lat }, near, moods: Object.keys(MOODS), actions: ACTIONS }), signal: ac.signal });
        clearTimeout(tm); if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(), arg = { id: c.id, duration_s: 30 };
        if (MOODS[j.mood]) arg.mood = j.mood; if (typeof j.say === 'string') arg.say = j.say; if (ACTIONS.includes(j.action)) arg.action = j.action;
        if (j.goal && Number.isFinite(j.goal.lon) && Number.isFinite(j.goal.lat)) { arg.lon = j.goal.lon; arg.lat = j.goal.lat; }
        try { steer(arg, 'ai'); } catch (e) { delete arg.lon; delete arg.lat; steer(arg, 'ai'); }
        asked++; brainErr = '';
      } catch (e) { brainErr = String(e.message || e); nextAsk = now + 60000; }
      busy = false; if (brainNote) brainNote.textContent = `AI endpoint: ${asked} answers${brainErr ? '; last error: ' + brainErr : ''}.`;
    }

    // ---------- tap: the character nearest the ray
    function card(c) {
      const s = summary(c), K = kinds.get(c.kind);
      ctx.showCard(`<h2>${esc(c.name)}</h2><p class="small">SDF character (Lucid S-expression <a href="https://github.com/danbri/londat/blob/main/docklands/sdf/characters/${esc(K.file)}" target="_blank" rel="noopener">${esc(K.file)}</a>), not a real thing</p>` +
        `<table><tr><td>Mood</td><td>${esc(s.mood)}</td></tr><tr><td>Doing</td><td>${esc(s.doing)}</td></tr><tr><td>Said</td><td>${esc(s.said || '-')}</td></tr>` +
        `<tr><td>Steered by</td><td>${esc({ local: 'its own random walk', agent: 'a page tool (steer_character)', ai: 'the AI endpoint' }[s.steered_by])}</td></tr><tr><td>Where</td><td>${s.lat.toFixed(5)}° N, ${s.lon.toFixed(5)}°</td></tr></table>` +
        `<p class="small">An AI with the page tools can move it: list_characters, then steer_character with id ${esc(c.id)}.</p>`);
    }
    ctx.addPick(ray => {
      if (!visible) return null; let best = null; const o = ray.ray.origin, d = ray.ray.direction;
      for (const c of chars) { if (!c.mesh.visible) continue; const h = kinds.get(c.kind).height, cy = c.y + h / 2, t = (c.x - o.x) * d.x + (cy - o.y) * d.y + (c.z - o.z) * d.z; if (t <= 0) continue;
        const px = o.x + d.x * t - c.x, py = o.y + d.y * t - cy, pz = o.z + d.z * t - c.z, r = Math.max(SIZE * .6, t * .01);
        if (px * px + py * py + pz * pz < r * r && (!best || t < best.distance)) best = { distance: t - r, open: () => card(c) }; }
      return best;
    });

    // ---------- the menu
    ctx.ui.section('SDF characters');
    const setVisible = v => { visible = v; group.visible = v; if (!v) for (const c of chars) if (c.bubble) c.bubble.hidden = true; ctx.draw(); };
    ctx.ui.toggle('SDF characters (Lucid S-expressions; AI-steerable)', on, setVisible);
    if (BRAIN) { ctx.ui.toggle(`Ask the AI endpoint for moods and words (${new URL(BRAIN, location.href).host})`, false, v => { brainOn = v; nextAsk = 0; }); brainNote = ctx.ui.note('AI endpoint: off. When on, it is sent each character\'s name, mood, position and nearby named places; nothing about you.'); }
    const note = ctx.ui.note('Loading the characters...');
    await Promise.all(KINDS.map(loadKind)); ready = true;
    const msTxt = [...kinds.values()].map(K => `${K.title} ${K.ms} ms${K.poses ? ` (${K.poses.length} poses)` : ''}`).join(', ');
    note.innerHTML = esc(`${COUNT} characters from ${kinds.size} Lucid S-expression files, meshed in this browser (${msTxt}). They walk round the centre of the view and follow it when it moves more than ${FAR / 1000} km. An AI with the page tools steers them (list_characters, steer_character)${BRAIN ? '' : '; add ?charbrain=URL to ask an AI endpoint for moods and words'}.${failed.length ? ' Not loaded: ' + failed.join('; ') : ''}`);
    group.visible = on; worker.terminate();
    ctx.stats.characters = { kinds: kinds.size, failed, meshes: Object.fromEntries([...kinds].map(([k, K]) => [k, { poses: K.poses ? K.poses.length : 1, ms: K.ms, frameMs: K.frameMs, bytes: K.bytes }])) };
    return { object: group, setVisible, ownUi: true, steer, list: () => chars.map(summary), get on() { return visible; }, moods: Object.keys(MOODS), actions: ACTIONS };
  },
};
