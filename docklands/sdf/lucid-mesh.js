// Lucid SDF scene -> triangle mesh, on the CPU, with no imports (runs in the page and in Node).
// Input: the JSON form of a Lucid scene (sexprToScene in lucid-sexpr.js). Output: positions, normals, vertex colours and
// indices in the scene's own units, for a THREE.BufferGeometry. The distance and colour functions follow Lucid's GLSL
// (lucidleangoose/src/engine/lucid-shape.js and lucid-compiler.js): the same primitives, combiners, rotation order and
// colour mixing. Surface extraction: naive surface nets on a cubic grid (one vertex per crossing cell). `time` is 0 unless
// values.time is given; usesTime(doc) says whether the shape depends on it (then a cycle of poses is meshed, mesh-worker.js).
// Not supported (throws, with the node type): plane, repeat, displace, customExpr, select, mat4/quaternion/axis
// transforms. Skill: docklands-3d-page, "SDF characters".

const DEG = Math.PI / 180;
const fail = m => { throw new Error('lucid-mesh: ' + m); };
const UNARY = { abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, fract: x => x - Math.floor(x), sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, sign: Math.sign, neg: x => -x };
const len2 = (x, y) => Math.hypot(x, y), len3 = (x, y, z) => Math.hypot(x, y, z);

// one value: a number, a vector, a $variable, or a prefix expression; scalars broadcast per component
function value(v, scope) {
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return v.map(x => value(x, scope));
  if (v && typeof v === 'object') {
    if (typeof v.var === 'string') { if (!scope.has(v.var)) fail('unknown variable ' + v.var); return scope.get(v.var); }
    if (typeof v.expr === 'string') {
      const a = (v.args || []).map(x => value(x, scope));
      const map2 = (f, x, y) => Array.isArray(x) || Array.isArray(y) ? [0, 1, 2].slice(0, Math.max(x.length || 1, y.length || 1)).map(i => f(Array.isArray(x) ? x[i] : x, Array.isArray(y) ? y[i] : y)) : f(x, y);
      const map1 = (f, x) => Array.isArray(x) ? x.map(f) : f(x);
      const e = v.expr;
      if (UNARY[e]) return map1(UNARY[e], a[0]);
      const BIN = { add: (x, y) => x + y, sub: (x, y) => x - y, mul: (x, y) => x * y, div: (x, y) => x / y, min: Math.min, max: Math.max, mod: (x, y) => x - y * Math.floor(x / y), pow: Math.pow, step: (e0, x) => x < e0 ? 0 : 1, atan: Math.atan2 };
      if (BIN[e]) return a.length === 1 && e === 'sub' ? map1(x => -x, a[0]) : a.slice(1).reduce((s, y) => map2(BIN[e], s, y), a[0]);
      if (e === 'mix') { const at = (v, i) => Array.isArray(v) ? v[i] : v, f = i => at(a[0], i) + (at(a[1], i) - at(a[0], i)) * at(a[2], i);
        return a.some(Array.isArray) ? [f(0), f(1), f(2)] : f(0); }
      if (e === 'clamp') return map1(x => Math.min(Math.max(x, a[1]), a[2]), a[0]);
      if (e === 'smoothstep') return map1(x => { const t = Math.min(Math.max((x - a[0]) / (a[1] - a[0]), 0), 1); return t * t * (3 - 2 * t); }, a[2]);
      if (e === 'vec3') return a.length === 1 ? [a[0], a[0], a[0]] : a.slice(0, 3);
      fail('unsupported expression ' + e);
    }
  }
  fail('bad value ' + JSON.stringify(v));
}
const num = (v, scope, d) => { const x = v == null ? d : value(v, scope); return Array.isArray(x) ? x[0] : x; };
const vec = (v, scope, d) => { const x = v == null ? d : value(v, scope); return Array.isArray(x) ? (x.length === 1 ? [x[0], x[0], x[0]] : x) : [x, x, x]; };

function prim(type, x, y, z, P, s) {
  switch (type) {
    case 'sphere': return len3(x, y, z) - num(P.r, s, 1);
    case 'box': { const h = vec(P.size, s, [1, 1, 1]), dx = Math.abs(x) - h[0], dy = Math.abs(y) - h[1], dz = Math.abs(z) - h[2]; return len3(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0); }
    case 'torus': return len2(len2(x, z) - num(P.major, s, 1), y) - num(P.minor, s, .3);
    case 'capsule': { const h = num(P.h, s, 1), r = num(P.r, s, .25); return len3(x, Math.max(Math.abs(y) - h, 0), z) - r; }
    case 'cylinder': { const h = num(P.h, s, 1), r = num(P.r, s, .5), u = len2(x, z) - r, v = Math.abs(y) - h; return len2(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0); }
    case 'ellipsoid': { const R = vec(P.radii, s, [1, .5, .5]).map(v => Math.max(Math.abs(v), 1e-6)), qx = x / R[0], qy = y / R[1], qz = z / R[2], k = len3(qx, qy, qz);
      return k < 1e-6 ? -Math.min(...R) : (k - 1) * k / Math.max(len3(qx / R[0], qy / R[1], qz / R[2]), 1e-20); }
    case 'cone': case 'roundCone': {
      if (P.r1 != null || P.r2 != null) { const r1 = num(P.r1, s, .5), r2 = num(P.r2, s, 0), h = num(P.h, s, 1), qx = len2(x, z), b = (r1 - r2) / h, a = Math.sqrt(Math.max(1 - b * b, 0)), k = -b * qx + a * y;   // iq's round cone, base at y=0
        if (k < 0) return len2(qx, y) - r1; if (k > a * h) return len2(qx, y - h) - r2; return qx * a + y * b - r1; }
      const h = num(P.h, s, 1), r = num(P.r, s, .5), qx = len2(x, z), qy = -y, dot = (qx * r + qy * h) / Math.max(r * r + h * h, 1e-12), t = Math.min(Math.max(dot, 0), 1),
        sx = qx - r * t, sy = qy - h * t, bx = Math.max(qx - r, 0), by = qy - h, d = Math.sqrt(Math.min(bx * bx + by * by, sx * sx + sy * sy));
      return d * (qx * h < qy * r && qy < h ? -1 : 1); }
  }
  fail('unsupported node ' + type);
}

// Lucid's lcRotate: angles in degrees, applied to the sample point as z, then y, then x, with the sign of sin reversed
function rotate(p, ang) {
  const [ax, ay, az] = ang.map(a => a * DEG); let [x, y, z] = p, c, s;
  c = Math.cos(az); s = -Math.sin(az); [x, y] = [c * x + s * y, -s * x + c * y];
  c = Math.cos(ay); s = -Math.sin(ay); [z, x] = [c * z + s * x, -s * z + c * x];
  c = Math.cos(ax); s = -Math.sin(ax); [y, z] = [c * y + s * z, -s * y + c * z];
  return [x, y, z];
}

const COMB = new Set(['group', 'union', 'intersect', 'subtract', 'smoothUnion', 'smoothIntersect', 'smoothSubtract']);
const mix4 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function combine(type, a, b, k) {
  switch (type) {
    case 'group': case 'union': return b[0] < a[0] ? b : a;
    case 'intersect': return a[0] < b[0] ? b : a;
    case 'subtract': return [Math.max(a[0], -b[0]), a[1], a[2], a[3]];
    case 'smoothUnion': { k = Math.max(k, 1e-9); const t = Math.min(Math.max(.5 + .5 * (a[0] - b[0]) / k, 0), 1), r = mix4(a, b, t); r[0] -= k * t * (1 - t); return r; }
    case 'smoothIntersect': { k = Math.max(k, 1e-9); const t = Math.min(Math.max(.5 + .5 * (b[0] - a[0]) / k, 0), 1), r = mix4(a, b, t); r[0] += k * t * (1 - t); return r; }
    case 'smoothSubtract': return combine('smoothIntersect', a, [-b[0], a[1], a[2], a[3]], k);
  }
}

// a scene -> f(x, y, z) = [distance, r, g, b]
export function lucidField(doc, values = {}) {
  const scope = new Map([['time', +values.time || 0]]);
  for (const [n, p] of Object.entries(doc.params || {})) scope.set(n, p.value);
  for (const [n, v] of Object.entries(values)) scope.set(n, v);
  const defs = doc.defs || {};
  function visit(node, p, sc, overrides, depth) {
    if (depth > 64) fail('too deep');
    if (!node || typeof node.type !== 'string') fail('invalid node');
    const type = node.type, P = { ...(node.params || {}), ...(overrides || {}) }, tr = node.transform || {};
    for (const k of Object.keys(tr)) if (!['translate', 'rotate', 'scale'].includes(k)) fail('unsupported transform ' + k);
    if (tr.translate != null) { const t = vec(tr.translate, sc, [0, 0, 0]); p = [p[0] - t[0], p[1] - t[1], p[2] - t[2]]; }
    if (tr.rotate != null) p = rotate(p, vec(tr.rotate, sc, [0, 0, 0]));
    let sMin = 1;
    if (tr.scale != null) { const s = vec(tr.scale, sc, [1, 1, 1]), a = s.map(v => Math.max(Math.abs(v), 1e-5)); sMin = Math.min(...a); p = p.map((v, i) => v * Math.sign(s[i] || 1) / a[i]); }
    let r;
    if (COMB.has(type)) {
      const kids = node.children || []; if (!kids.length) fail('empty ' + type);
      const k = num(node.k ?? P.k, sc, .1);
      for (const c of kids) { const b = visit(c, p, sc, null, depth + 1); r = r ? combine(type, r, b, k) : b; }
    } else switch (type) {
      case 'ref': {
        if (!Object.hasOwn(defs, node.id)) fail('missing definition ' + node.id);
        const inner = new Map(sc), fields = {};
        for (const [n, v] of Object.entries(P)) { inner.set(n, value(v, sc)); fields[n] = { var: n }; }
        r = visit(defs[node.id], p, inner, fields, depth + 1); break; }
      case 'transform': r = visit(node.child, p, sc, null, depth + 1); break;
      case 'material': { r = visit(node.child, p, sc, null, depth + 1).slice(); if (P.color != null) { const c = vec(P.color, sc), e = num(P.emit ?? P.emission, sc, 0); r[1] = c[0] * (1 + 2 * e); r[2] = c[1] * (1 + 2 * e); r[3] = c[2] * (1 + 2 * e); } break; }
      case 'mirror': { const ax = node.axis || 'x'; p = p.map((v, i) => ax.includes('xyz'[i]) ? Math.abs(v) : v); r = visit(node.child, p, sc, null, depth + 1); break; }
      case 'radial': { const pair = { x: [1, 2], y: [0, 2], z: [0, 1] }[node.axis || 'y']; if (!pair) fail('bad radial axis'); const n = Math.max(1, num(node.count, sc, 6)), st = 2 * Math.PI / n, u = p[pair[0]], v = p[pair[1]];
        const a0 = Math.atan2(v, u + 1e-8) + .5 * st, a = a0 - st * Math.floor(a0 / st) - .5 * st, L = len2(u, v), q = p.slice(); q[pair[0]] = L * Math.cos(a); q[pair[1]] = L * Math.sin(a); r = visit(node.child, q, sc, null, depth + 1); break; }
      case 'round': r = visit(node.child, p, sc, null, depth + 1).slice(); r[0] -= num(node.r ?? P.r, sc, .05); break;
      case 'shell': r = visit(node.child, p, sc, null, depth + 1).slice(); r[0] = Math.abs(r[0]) - num(node.thickness ?? P.thickness, sc, .05); break;
      default: { const c = vec(P.color ?? node.material?.color, sc, [.8, .8, .8]); r = [prim(type, p[0], p[1], p[2], P, sc), c[0], c[1], c[2]]; }
    }
    if (sMin !== 1) { r = r.slice(); r[0] *= sMin; }
    return r;
  }
  return (x, y, z) => visit(doc.root, [x, y, z], scope, null, 0);
}

// does any expression in the scene (params, defs, root) read $time?
export function usesTime(doc) {
  const seen = o => o && typeof o === 'object' && (o.var === 'time' || Object.values(o).some(seen));
  return seen(doc.root) || seen(doc.defs) || seen(doc.params);
}

// the occupied box of a field within +-search units (coarse grid of n cells), padded by one coarse cell
export function fieldBounds(f, search = 6, n = 40) {
  const h = 2 * search / n; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let k = 0; k <= n; k++) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = -search + i * h, y = -search + j * h, z = -search + k * h; if (f(x, y, z)[0] < h) { lo = [Math.min(lo[0], x), Math.min(lo[1], y), Math.min(lo[2], z)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y), Math.max(hi[2], z)]; } }
  if (lo[0] > hi[0]) fail('empty field within ' + search + ' units');
  return [lo.map(v => v - h), hi.map(v => v + h)];
}

// a field -> mesh by surface nets. bounds: [[x0,y0,z0],[x1,y1,z1]] (found by sampling when absent); res: cells on the longest side
export function meshField(f, { res = 48, bounds = null, search = 6 } = {}) {
  if (!bounds) bounds = fieldBounds(f, search);   // then padded by two fine cells below
  const [b0, b1] = bounds, size = [0, 1, 2].map(i => b1[i] - b0[i]), cell = Math.max(...size) / res, pad = 2 * cell;
  const o = b0.map(v => v - pad), N = size.map(s => Math.ceil((s + 2 * pad) / cell) + 1), [nx, ny, nz] = N;
  const D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[id(i, j, k)] = f(o[0] + i * cell, o[1] + j * cell, o[2] + k * cell)[0];
  const V = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [], nor = [], col = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const g = (x, y, z) => { const e = cell * .5; return [f(x + e, y, z)[0] - f(x - e, y, z)[0], f(x, y + e, z)[0] - f(x, y - e, z)[0], f(x, y, z + e)[0] - f(x, y, z - e)[0]]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const d = C.map(([a, b, c]) => D[id(i + a, j + b, k + c)]); let inside = 0; for (const v of d) if (v < 0) inside++;
    if (!inside || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { const da = d[a], db = d[b]; if ((da < 0) === (db < 0)) continue; const t = da / (da - db); sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    const x = o[0] + (i + sx / n) * cell, y = o[1] + (j + sy / n) * cell, z = o[2] + (k + sz / n) * cell;
    const gr = g(x, y, z), gl = Math.hypot(...gr) || 1, c = f(x, y, z);
    V[cid(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gr[0] / gl, gr[1] / gl, gr[2] / gl);
    col.push(...[c[1], c[2], c[3]].map(v => Math.min(Math.max(v, 0), 1)));
  }
  // one quad for each grid edge with a sign change, joining the four cells round it; wound so that it faces outwards
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (flip) idx.push(a, c, b, a, e, c); else idx.push(a, b, c, a, c, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const d0 = D[id(i, j, k)] < 0;
    if (d0 !== (D[id(i + 1, j, k)] < 0)) quad(V[cid(i, j - 1, k - 1)], V[cid(i, j, k - 1)], V[cid(i, j, k)], V[cid(i, j - 1, k)], !d0);
    if (d0 !== (D[id(i, j + 1, k)] < 0)) quad(V[cid(i - 1, j, k - 1)], V[cid(i - 1, j, k)], V[cid(i, j, k)], V[cid(i, j, k - 1)], !d0);
    if (d0 !== (D[id(i, j, k + 1)] < 0)) quad(V[cid(i - 1, j - 1, k)], V[cid(i, j - 1, k)], V[cid(i, j, k)], V[cid(i - 1, j, k)], !d0);
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nor), colors: new Float32Array(col), indices: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), bounds, cell };
}
