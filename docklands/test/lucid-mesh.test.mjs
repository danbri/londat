// node --test: the Lucid SDF evaluator and mesher behind layers/characters.js (docklands/sdf/lucid-mesh.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sexprToScene } from '../sdf/lucid-sexpr.js';
import { lucidField, meshField, fieldBounds, usesTime } from '../sdf/lucid-mesh.js';

const dir = new URL('../sdf/characters/', import.meta.url);

test('distances follow Lucid: sphere, torus, transforms, $variables', () => {
  const f = lucidField(sexprToScene('(scene "t" (params (r :type scalar :value 2)) (root (union (sphere :r $r) (torus :major 5 :minor 1 :translate [0 10 0]))))'));
  assert.ok(Math.abs(f(3, 0, 0)[0] - 1) < 1e-9);            // sphere of radius $r = 2
  assert.ok(Math.abs(f(5, 10, 0)[0] + 1) < 1e-9);           // inside the torus tube, centre of the tube
  const g = lucidField(sexprToScene('(scene "t" (root (box :size [1 2 3] :rotate [0 0 90])))'));
  assert.ok(Math.abs(g(2, 0, 0)[0]) < 1e-9);                // a 90 degree turn about z swaps the x and y half sizes
});

test('smooth union blends colour and lowers the distance', () => {
  const f = lucidField(sexprToScene('(scene "t" (root (smoothUnion :k 1 (sphere :r 1 :color [1 0 0] :translate [-1 0 0]) (sphere :r 1 :color [0 0 1] :translate [1 0 0]))))'));
  const [d, r, , b] = f(0, 0, 0); assert.ok(d < -.2); assert.ok(Math.abs(r - .5) < 1e-9 && Math.abs(b - .5) < 1e-9);
});

for (const file of readdirSync(dir).filter(f => f.endsWith('.sexpr'))) {
  test('mesh: ' + file, () => {
    const m = meshField(lucidField(sexprToScene(readFileSync(new URL(file, dir), 'utf8'))), { res: 24 });
    assert.ok(m.positions.length > 300 && m.indices.length > 300, 'has triangles');
    assert.equal(m.positions.length, m.colors.length); assert.ok(m.indices.every(i => i < m.positions.length / 3));
  });
}

test('time: walk-test.sexpr reads $time and its legs move; the other five do not read it', () => {
  const docs = Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.sexpr')).map(f => [f, sexprToScene(readFileSync(new URL(f, dir), 'utf8'))]));
  assert.deepEqual(Object.keys(docs).filter(f => usesTime(docs[f])), ['walk-test.sexpr']);
  const d = docs['walk-test.sexpr'], f0 = lucidField(d), f1 = lucidField(d, { time: Math.PI / 4 });   // legSwing * sin(time * 2): 25 degrees at pi/4
  assert.ok(Math.abs(f0(0, 0, 0)[0] - f1(0, 0, 0)[0]) < 1e-12);                 // the body does not move
  assert.ok(Math.abs(f0(.35, -.75, .4)[0] - f1(.35, -.75, .4)[0]) > .05);       // near the front left foot it does
  const b = fieldBounds(f0, 6, 24), m0 = meshField(f0, { res: 24, bounds: b }), m1 = meshField(f1, { res: 24, bounds: b });
  assert.ok(m0.positions.length !== m1.positions.length || m0.positions.some((v, i) => Math.abs(v - m1.positions[i]) > 1e-4), 'the meshes differ');
  const p = lucidField(docs['puppy.sexpr']), q = lucidField(docs['puppy.sexpr'], { time: 1 });
  assert.equal(p(.22, -.3, .4)[0], q(.22, -.3, .4)[0]);                          // a file without $time: time changes nothing
});
