import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MeshBasicMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { direction } from '../src/state.js';
import { createMotion } from '../src/motion.js';

for (const id of ['ana', 'leo']) {
  test(id + ' • equilíbrio, olhar e movimento reduzido', async () => {
    const bytes = await readFile(new URL('../assets/' + id + '.glb', import.meta.url));
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'node', loadMaterial: async () => new MeshBasicMaterial() }));
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    const update = createMotion(scene);
    const joint = part => scene.getObjectByName('mixamorig' + part).getWorldPosition(new Vector3());
    const body = scene.getObjectByName('body');
    const morph = name => body.morphTargetInfluences[body.morphTargetDictionary[name]];
    const iris = () => new Vector3().fromBufferAttribute(scene.getObjectByName('iris').geometry.attributes.position, 0);
    const shot = direction('bedroom');
    update(shot, 0, 0, true);
    const stillHip = joint('Hips'), stillEye = iris();
    const feet = ['LeftFoot', 'RightFoot'].map(joint);
    const positions = [];
    for (let i = 0; i < 60; ++i) {
      update(shot, i / 10, 0.1, false);
      positions.push(joint('Hips').x);
      assert.ok(joint('LeftFoot').distanceTo(feet[0]) < 0.001);
      assert.ok(joint('RightFoot').distanceTo(feet[1]) < 0.001);
    }
    assert.ok(Math.max(...positions) - Math.min(...positions) > 0.005);
    update(shot, 1.94, 0.1, false);
    assert.ok(morph('eyeBlinkLeft') > 0.95);
    update(shot, 2.2, 0.1, false);
    assert.ok(morph('eyeBlinkLeft') < 0.1);
    assert.ok(iris().distanceTo(stillEye) > 0.0002);
    // Retornar à pose estática restaura o olhar sem acumular deslocamentos.
    update(shot, 2.2, 0, true);
    assert.ok(joint('Hips').distanceTo(stillHip) < 1e-6);
    assert.ok(iris().distanceTo(stillEye) < 1e-6);
    update({ ...shot, expression: 'surprised' }, 0, 0, true);
    assert.ok(morph('jawOpen') < 0.12);
    assert.ok(morph('browInnerUpLeft') > 0);
  });
}
