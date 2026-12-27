// O roteiro escolhe um plano. Cada plano só depende do que aparece no quadro.
import { character, morphs } from './state.js';

const colors = ['brown', 'blonde', 'copper', 'black'];

// Chave compartilhada entre a fila de produção e o catálogo incorporado ao jogo.
// "fitting" usa o mesmo quadro no armário e no espelho, que inverte a imagem.
export function genesisKey(c, shot) {
  return [c.id, shot.render, c.hair.style, c.hair.length, c.hair.color, c.eyes.color,
    c.appearance.makeup, c.clothes.shirt, c.clothes.pants, c.clothes.shoes,
    c.body.height, ...morphs.map(k=>c.body[k])].join('_');
}

// Uma encomenda por estado alcançado. Os valores dos controles são metas
// normalizadas para calibração na cena mestre, não instruções clínicas.
export function genesisJob(c, shot) {
  if (!shot.render || shot.render === 'recorder') return null;
  const {bust,glutes} = c.body;
  return {
    file:genesisKey(c,shot)+'.png', actor:c.id,
    preset:c.id==='ana' ? 'Laura' : 'Matt', camera:shot.render,
    clothes:{...c.clothes}, hair:{...c.hair}, eyes:{...c.eyes},
    makeup:c.appearance.makeup, body:{...c.body},
    dials:{'Breasts Small':Math.max(0,(50-bust)/50),
      'Breasts Large':Math.max(0,(bust-50)/50),'Glute Size':(glutes-50)/50}
  };
}

export function selectRender(c, shot, catalog = {}) {
  const key = shot.render;
  if (!key) return null;
  if (key === 'recorder') {
    return { sheet:'recorder', video:'recorder', label:'Gravador de fita da Linha 04' };
  }
  const file = genesisKey(c, shot);
  if (Object.hasOwn(catalog,file)) {
    return { sheet:file, video:catalog[file].video ? file : undefined };
  }
  if (key === 'profile' || key === 'rear') return null;

  const base = character(c.id);
  const tile = colors.indexOf(c.hair.color);
  if (tile < 0 || c.hair.style !== base.hair.style || c.hair.length !== base.hair.length ||
      c.eyes.color !== base.eyes.color || c.appearance.makeup !== 'natural') return null;

  // Sem foto compatível, mantenha as deformações e a roupa da partida no 3D.
  if (key === 'room' || key === 'fitting') {
    if (Object.keys(base.body).some(k => c.body[k] !== base.body[k]) ||
        c.clothes.shoes !== base.clothes.shoes) return null;
    const column = ['blouse','crop'].indexOf(c.clothes.shirt);
    const row = ['jeans','mini'].indexOf(c.clothes.pants);
    if (row >= 0 && column >= 0 && c.hair.color === 'brown') {
      return { sheet:c.id+'-fashion', tile:row*2+column, zoom:1, top:0 };
    }
    if (c.clothes.pants !== base.clothes.pants) return null;
  } else {
    const visible = key === 'detail' ? ['weight'] : ['weight', 'bust', 'shoulders', 'muscle'];
    if (visible.some(k => c.body[k] !== base.body[k])) return null;
  }
  if (c.clothes.shirt !== base.clothes.shirt) return null;

  // [folha, lado relativo do recorte quadrado, distância do topo].
  const [sheet, zoom, top] = {
    room:['room',1,0], fitting:['room',1,0], mirror:['mirror',1,0],
    detail:['mirror',.72,.014],
    salon:['salon',.76,0], finish:['salon',.63,0]
  }[key];
  return { sheet:c.id + '-' + sheet, tile, zoom, top };
}
