import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { character, apply, morphs, directions } from '../src/state.js';
import { genesisKey, genesisJob } from '../src/renders.js';

// Lê somente os quadros entregues pelo artista, nunca cenas DUF ou malhas.
function validate(key) {
  const [id, render, style, length, color, eyes, makeup, shirt, pants, shoes, ...body] = key.split('_');
  const v = {character:character(id),scene:{}};
  if (render === 'recorder') throw Error('Plano sem personagem');
  apply(v,'render',render);
  apply(v,'setHairStyle',style);
  apply(v,'changeHairLength',Number(length)-v.character.hair.length);
  apply(v,'setHairColor',color);
  apply(v,'setEyeColor',eyes);
  apply(v,'setMakeup',makeup);
  for (const [slot,item] of Object.entries({shirt,pants,shoes})) apply(v,'wear',slot,item);
  ['height', ...morphs].forEach((k,i)=>apply(v,'setBody',k,Number(body[i])));
  if (key !== genesisKey(v.character,v.scene)) throw Error('Nome ou medidas inconsistentes');
}

export function indexRenders(folder) {
  const catalog = {};
  if (!existsSync(folder)) return catalog;
  for (const file of readdirSync(folder).sort()) {
    if (!/\.(webp|png|webm)$/i.test(file)) continue;
    const key = file.slice(0,file.lastIndexOf('.'));
    try { validate(key); }
    catch (e) { throw Error(file+' — '+e.message); }
    const item = catalog[key] ??= {};
    const slot = /\.webm$/i.test(file) ? 'video' : 'image';
    if (item[slot]) throw Error('Render duplicado em '+file);
    item[slot] = file;
  }
  for (const [key, item] of Object.entries(catalog)) {
    if (!item.image) throw Error('Falta o quadro estático de '+key);
  }
  return catalog;
}

export function genesisPlugin(folder) {
  return {name:'genesis9', setup(build) {
    build.onResolve({filter:/^switch:genesis9$/}, () => ({path:'catalog',namespace:'g9'}));
    build.onLoad({filter:/.*/,namespace:'g9'}, () => {
      const rows = Object.entries(indexRenders(folder)).map(([key,item]) => {
        const fields = Object.entries(item).map(([slot,file]) =>
          slot + ':require(' + JSON.stringify('./'+file) + ')');
        return JSON.stringify(key) + ':{' + fields.join(',') + '}';
      });
      return {resolveDir:resolve(folder),contents:'export default {'+rows.join(',')+'}'};
    });
  }};
}

// Gere os planos necessários em lotes. A cena mestre de cada ator é local.
export function* jobs(mode = 'starter') {
  if (!['starter','body','fashion','all'].includes(mode)) throw Error('Use starter, body, fashion ou all');
  for (const id of ['ana','leo']) {
    const base = character(id);
    const sizes = ['body','all'].includes(mode) ? [0,25,50,75,100] : [50];
    const tops = ['fashion','all'].includes(mode) ? [base.clothes.shirt,'blouse','crop'] : [base.clothes.shirt];
    const bottoms = ['fashion','all'].includes(mode) ? ['jeans','mini'] : ['jeans'];
    const shots = mode === 'starter' ? directions.render.filter(k=>k!=='recorder') : ['room','fitting','profile','rear'];
    for (const bust of sizes) for (const glutes of sizes)
    for (const shirt of tops) for (const pants of bottoms) for (const render of shots) {
      const c = character(id);
      Object.assign(c.body,{bust,glutes});
      Object.assign(c.clothes,{shirt,pants});
      yield genesisJob(c,{render});
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const existing = indexRenders(process.env.SWITCH_G9 || 'assets/genesis9');
  const missing = [...jobs(process.argv[2])].filter(job=>!existing[job.file.slice(0,-4)]);
  console.log(JSON.stringify(missing,null,2));
}
