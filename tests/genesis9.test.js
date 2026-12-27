import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { character, apply } from '../src/state.js';
import { genesisKey, selectRender } from '../src/renders.js';
import { jobs, indexRenders, genesisPlugin } from '../tools/genesis9.mjs';

for (const id of ['ana','leo']) {
  test(id+' • intervenções independentes e limites, inclusive depois de treino', () => {
    const v = {character:character(id)};
    const c = v.character;
    for(const area of ['bust','glutes']) {
      for (const change of ['increase','increase']) apply(v,'surgery',area,change);
      assert.equal(c.body[area],100);
      const last = c.lastProcedure;
      assert.throws(()=>apply(v,'surgery',area,'increase'));
      assert.equal(c.lastProcedure,last);
      for(let i=0;i<4;i++) apply(v,'surgery',area,'reduce');
      assert.equal(c.body[area],0);
      assert.throws(()=>apply(v,'surgery',area,'reduce'));
      apply(v,'setBody',area,50);
    }
    apply(v,'changeBody','glutes',5);
    apply(v,'surgery','glutes','reduce');
    assert.equal(c.body.glutes,30);
    assert.equal(c.body.bust,50);
    assert.deepEqual(c.lastProcedure,{area:'glutes',change:'reduce',before:55,after:30});
    assert.throws(()=>apply(v,'surgery','hips','increase'));
    assert.throws(()=>apply(v,'surgery','bust','other'));
    assert.deepEqual(JSON.parse(JSON.stringify(c)),c);
  });

  test(id+' • peças independentes, sem reutilizar fotos de outra silhueta', () => {
    const v = {character:character(id)};
    for (const [i,[top,bottom]] of [['blouse','jeans'],['crop','jeans'],['blouse','mini'],['crop','mini']].entries()) {
      apply(v,'wear','shirt',top);
      apply(v,'wear','pants',bottom);
      for (const render of ['room','fitting']) {
        const result = selectRender(v.character,{render});
        assert.equal(result.tile,i);
        assert.equal(result.sheet,id+'-fashion');
      }
    }
    apply(v,'surgery','glutes','increase');
    assert.equal(selectRender(v.character,{render:'fitting'}),null);
    assert.equal(selectRender(v.character,{render:'room'}),null);
    assert.equal(v.character.clothes.shirt,'crop');
    assert.equal(v.character.clothes.pants,'mini');
  });
}

test('a fila completa gera chaves únicas e o catálogo prioriza apenas o estado exato', async t => {
  const queue = [...jobs('all')];
  assert.equal(new Set(queue.map(j=>j.file)).size,1200);
  assert.equal(queue.length,1200);
  const v = {character:character('ana'),scene:{render:'profile'}};
  apply(v,'surgery','glutes','increase');
  apply(v,'wear','shirt','blouse');
  apply(v,'wear','pants','mini');
  const key = genesisKey(v.character,v.scene);
  const job = queue.find(j=>j.file===key+'.png');
  assert.equal(job.dials['Glute Size'],.5);
  const dir=mkdtempSync(join(tmpdir(),'g9-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  copyFileSync('assets/renders/recorder.webm',join(dir,key+'.webm'));
  assert.throws(()=>indexRenders(dir),/quadro estático/);
  copyFileSync('docs/ana.png',join(dir,job.file));
  const catalog=indexRenders(dir);
  assert.deepEqual(selectRender(v.character,v.scene,catalog),{sheet:key,video:key});
  apply(v,'setHairColor','black');
  assert.equal(selectRender(v.character,v.scene,catalog),null);
  const result = await build({stdin:{contents:"import g from 'switch:genesis9'; console.log(g)"},
    bundle:true,write:false,loader:{'.png':'dataurl','.webm':'dataurl'},plugins:[genesisPlugin(dir)]});
  const code = result.outputFiles[0].text;
  assert.ok(code.includes(key) && code.includes('data:image/png') && code.includes('data:video/webm'));
  writeFileSync(join(dir,'outro.png'),'');
  assert.throws(()=>indexRenders(dir),/outro.png/);
});
