// Worker for layers/characters.js: a Lucid S-expression in, a surface-nets mesh out (transferred arrays), so that a
// slow scene (up to about 15 s for a large CSG file) does not block the page. Skill: docklands-3d-page, "SDF characters".
import { sexprToScene } from './lucid-sexpr.js';
import { lucidField, meshField } from './lucid-mesh.js';

self.onmessage = ({ data: { id, text, res } }) => {
  try {
    const doc = sexprToScene(text), t = performance.now(), m = meshField(lucidField(doc), { res: res || 40 });
    self.postMessage({ id, title: doc.title || '', mesh: m, ms: performance.now() - t }, [m.positions.buffer, m.normals.buffer, m.colors.buffer, m.indices.buffer]);
  } catch (e) { self.postMessage({ id, error: String(e && e.message || e) }); }
};
