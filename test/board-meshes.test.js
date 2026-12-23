// The simplified pieces the board loads belong to the models they were made from: node test/board-meshes.test.js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readMeshes } from '../src/board/3d/meshes.js';
import { pieceModels } from '../src/board/models/index.js';
import { bake } from '../tools/bake-pieces.js';

const file = new URL('../src/board/slim.js', import.meta.url);

test('src/board/slim.js matches src/board/models', async () => {
  const { source } = await bake();
  assert.ok(
    source === readFileSync(file, 'utf8'),
    'The models have changed. Run: node tools/bake-pieces.js',
  );
});

test('every piece has the size of its model and normals of length one', () => {
  const meshes = readMeshes();
  const models = pieceModels();
  assert.equal(Object.keys(meshes).join(''), 'prnbqk');
  for (const [type, mesh] of Object.entries(meshes)) {
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox;
    const box = models[type].map((part) => {
      part.computeBoundingBox();
      return part.boundingBox;
    });
    for (const axis of ['x', 'y', 'z']) {
      const low = Math.min(...box.map((b) => b.min[axis]));
      const high = Math.max(...box.map((b) => b.max[axis]));
      assert.ok(Math.abs(min[axis] - low) < 0.004, `${type} ${axis} ${min[axis]} ${low}`);
      assert.ok(Math.abs(max[axis] - high) < 0.004, `${type} ${axis} ${max[axis]} ${high}`);
    }
    const { array } = mesh.attributes.normal;
    for (let i = 0; i < array.length; i += 3) {
      const length = Math.hypot(array[i], array[i + 1], array[i + 2]);
      assert.ok(Math.abs(length - 1) < 1e-5, `${type} ${i}`);
    }
  }
});
