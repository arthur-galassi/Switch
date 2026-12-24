import test from 'node:test';
import assert from 'node:assert/strict';
import { character, direction, apply } from '../src/state.js';
import { selectRender } from '../src/renders.js';

for (const id of ['ana','leo']) {
  test(id + ' • quatro tinturas em cada plano, sem gravar arquivos no save', () => {
    const v = {character:character(id),scene:direction('bedroom')};
    for (const [key,sheet] of Object.entries({
      room:'room', salon:'salon', finish:'salon', mirror:'mirror', detail:'mirror'
    })) {
      apply(v,'render',key);
      for (const [tile,color] of ['brown','blonde','copper','black'].entries()) {
        apply(v,'setHairColor',color);
        const saved = JSON.stringify(v);
        const render = selectRender(v.character,v.scene);
        assert.equal(render.sheet, id + '-' + sheet);
        assert.equal(render.tile,tile);
        assert.ok(render.top + render.zoom <= 1);
        assert.equal(JSON.stringify(v),saved);
      }
    }
    apply(v,'animation','walk');
    assert.equal(selectRender(v.character,v.scene),null);
    apply(v,'render','room');
    apply(v,'scene','gym');
    assert.equal(selectRender(v.character,v.scene),null);
    assert.throws(() => apply(v,'render','unknown'));
  });
}

test('a fotografia só é usada quando os atributos visíveis correspondem', () => {
  for (const action of [
    ['setHairStyle','short'], ['changeHairLength',1], ['setEyeColor','blue'],
    ['wear','shirt','stripe'], ['setMakeup','rose'], ['changeBody','weight',10]
  ]) {
    const v = {character:character('ana'),scene:direction('bedroom_mirror')};
    apply(v,'render','mirror');
    apply(v,...action);
    assert.equal(selectRender(v.character,v.scene),null);
    apply(v,'render','recorder');
    assert.equal(selectRender(v.character,v.scene).video,'recorder');
  }
  const c = character('leo');
  c.clothes.shoes = 'brown';
  assert.equal(selectRender(c,{render:'room'}),null);
  assert.equal(selectRender(c,{render:'mirror'}).sheet,'leo-mirror');
});
