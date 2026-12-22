import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { apply, character, direction, directions, morphs, wardrobe } from '../src/state.js';
import { createMotion } from '../src/motion.js';

test('o espelho preserva a aparência, mas redefine a direção da cena', () => {
  const v = { character: character('ana'), scene: direction('salon') };
  apply(v, 'setHairColor', 'blonde');
  apply(v, 'setHairStyle', 'short');
  apply(v, 'setEyeColor', 'blue');
  apply(v, 'wear', 'shirt', 'blue');
  apply(v, 'pose', 'sitting');
  apply(v, 'animation', 'smile');
  apply(v, 'expression', 'happy');
  apply(v, 'scene', 'bedroom_mirror');
  assert.equal(v.scene.camera, 'mirror');
  assert.equal(v.scene.pose, 'standing');
  assert.equal(v.scene.animation, 'idle');
  assert.equal(v.character.appearance.expression, 'neutral');
  assert.equal(v.character.hair.color, 'blonde');
  assert.equal(v.character.hair.style, 'short');
  assert.equal(v.character.eyes.color, 'blue');
  assert.equal(v.character.clothes.shirt, 'blue');
  assert.deepEqual(JSON.parse(JSON.stringify(v)), v);
  assert.equal(character('ana').hair.color, 'brown');
});

test('as mudanças se acumulam dentro dos limites de cada característica', () => {
  const v = { character: character('leo') };
  for (const key of morphs) {
    apply(v, 'setBody', key, 98);
    apply(v, 'changeBody', key, 4);
    assert.equal(v.character.body[key], 100);
    apply(v, 'changeBody', key, -150);
    assert.equal(v.character.body[key], 0);
  }
  apply(v, 'setBody', 'height', 500);
  assert.equal(v.character.body.height, 210);
  apply(v, 'changeHairLength', 90);
  assert.equal(v.character.hair.length, 100);
  assert.equal(v.character.hair.style, 'long');
});

test('opções desconhecidas e medidas inválidas não alteram o estado', () => {
  const v = { character: character('leo'), scene: direction('gym') };
  const original = structuredClone(v);
  for (const args of [
    ['setHairColor', 'constructor'], ['wear', 'shirt', 'jeans'], ['scene', 'rua'],
    ['animation', 'x'], ['setBody', 'id', 1], ['changeBody', 'muscle', NaN]
  ]) assert.throws(() => apply(v, ...args));
  assert.deepEqual(v, original);
});

for (const id of ['ana', 'leo']) {
  test(id + ' • roupas, deformações, poses e gestos no esqueleto real', async () => {
    const glb = await readFile(new URL('../assets/' + id + '.glb', import.meta.url));
    const loader = new GLTFLoader();
    // A decodificação de imagens e o WebGL são testados no Chromium.
    loader.register(() => ({ name: 'node', loadMaterial: async () => new MeshBasicMaterial() }));
    const { scene } = await loader.parseAsync(Uint8Array.from(glb).buffer, '');
    const find = name => scene.getObjectByName(name);
    for (const slot of Object.values(wardrobe)) {
      for (const [mesh] of Object.values(slot)) assert.ok(find(mesh)?.isSkinnedMesh, mesh);
    }
    for (const style of ['hair_short', 'hair_long']) {
      assert.ok('hairLength' in find(style).morphTargetDictionary);
    }
    for (const key of morphs) {
      assert.ok(scene.children.some(node => key in (node.morphTargetDictionary ?? {})), key);
    }

    const update = createMotion(scene);
    const shot = direction('bedroom');
    for (const field of ['pose', 'animation', 'expression']) {
      for (const value of directions[field]) {
        update({ ...shot, [field]: value }, 0, 0, true);
        scene.updateMatrixWorld();
        scene.traverse(node => {
          assert.ok(node.matrixWorld.elements.every(Number.isFinite), value + ' ' + node.name);
          assert.ok((node.morphTargetInfluences ?? []).every(Number.isFinite), value + ' ' + node.name);
        });
      }
    }
    const hips = find('mixamorigHips');
    update(shot, 0, 0, true);
    const height = hips.position.y;
    update({ ...shot, animation: 'workout' }, 1.25, 0.5, false);
    assert.ok(hips.position.y < height);
    update({ ...shot, expression: 'happy' }, 0, 0, true);
    const face = find('body');
    assert.ok(face.morphTargetInfluences[face.morphTargetDictionary.mouthSmile] > 0);
  });
}
