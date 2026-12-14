// node --test: the Lucid SDF evaluator and mesher behind layers/characters.js (docklands/sdf/lucid-mesh.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sexprToScene } from '../sdf/lucid-sexpr.js';
import { lucidField, meshField } from '../sdf/lucid-mesh.js';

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
