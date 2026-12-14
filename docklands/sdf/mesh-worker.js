// Worker for layers/characters.js: a Lucid S-expression in, surface-nets meshes out (transferred arrays), so that a
// slow scene (up to about 15 s for a large CSG file) does not block the page. When the scene reads $time and the layer
// asks for frames, it also meshes `frames` poses over one cycle of `period` s (time = i * period / frames), at `fres`
// cells, all inside one box (the union of the coarse boxes at four times), so the poses swap without a jump.
// Skill: docklands-3d-page, "SDF characters".
import { sexprToScene } from './lucid-sexpr.js';
import { lucidField, meshField, fieldBounds, usesTime } from './lucid-mesh.js';

const bufs = m => [m.positions.buffer, m.normals.buffer, m.colors.buffer, m.indices.buffer];
self.onmessage = ({ data: { id, text, res, frames, period, fres } }) => {
  try {
    const doc = sexprToScene(text), t = performance.now(), anim = !!(frames > 1 && period > 0 && usesTime(doc));
    if (!anim) { const m = meshField(lucidField(doc), { res: res || 40 }); self.postMessage({ id, title: doc.title || '', mesh: m, ms: performance.now() - t }, bufs(m)); return; }
    let b = null;
    for (let i = 0; i < 4; i++) { const q = fieldBounds(lucidField(doc, { time: i * period / 4 }), 6, 24); b = b ? [b[0].map((v, j) => Math.min(v, q[0][j])), b[1].map((v, j) => Math.max(v, q[1][j]))] : q; }
    const tb = performance.now(), out = [];
    for (let i = 0; i < frames; i++) out.push(meshField(lucidField(doc, { time: i * period / frames }), { res: fres || res || 40, bounds: b }));
    const tm = performance.now();
    self.postMessage({ id, title: doc.title || '', mesh: out[0], frames: out, period, ms: tm - t, boundsMs: tb - t, frameMs: (tm - tb) / frames }, out.flatMap(bufs));
  } catch (e) { self.postMessage({ id, error: String(e && e.message || e) }); }
};
