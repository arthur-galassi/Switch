import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { MeshStandardMaterial, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groom } from '../src/hair.js';

for (const id of ['ana','leo']) {
  test(id + ' • relevo do tecido e integração das mechas com o corte', async () => {
    const file = await readFile(new URL('../assets/' + id + '.glb', import.meta.url));
    const loader = new GLTFLoader();
    // O Chromium valida as texturas reais e a compilação dos shaders.
    loader.register(() => ({
      name:'mockTextures',
      loadMaterial: async () => new MeshStandardMaterial({map: new Texture()})
    }));
    const { scene, parser } = await loader.parseAsync(Uint8Array.from(file).buffer, '');
    for (const name of ['shirt','shirt_print','pants','pants_cargo']) {
      const material = parser.json.materials.find(m => m.name === name);
      assert.ok(Number.isInteger(material.normalTexture.index));
      assert.equal(scene.getObjectByName(name).geometry.attributes.tangent.itemSize, 4);
    }
    groom(scene,id);
    for (const name of ['hair_long','hair_short']) {
      const style = scene.getObjectByName(name);
      const locks = style.children.find(m => m.isSkinnedMesh);
      assert.equal(locks.skeleton,style.skeleton);
      assert.equal(locks.material.color,style.material.color);
      assert.equal(locks.morphTargetInfluences,style.morphTargetInfluences);
      const {position,skinIndex,skinWeight} = locks.geometry.attributes;
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(locks.geometry.index.array.every(i => i < position.count));
      assert.ok(skinIndex.array.every(i => i < locks.skeleton.bones.length));
      for (let i=0; i<position.count; i++) {
        assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6);
      }
    }
  });
}
