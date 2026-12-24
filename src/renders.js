// O roteiro escolhe um plano. Cada plano só depende do que aparece no quadro.
import { character } from './state.js';

const colors = ['brown', 'blonde', 'copper', 'black'];

export function selectRender(c, shot) {
  const key = shot.render;
  if (!key) return null;
  if (key === 'recorder') {
    return { sheet:'recorder', video:'recorder', label:'Gravador de fita da Linha 04' };
  }

  const base = character(c.id);
  const tile = colors.indexOf(c.hair.color);
  if (tile < 0 || c.hair.style !== base.hair.style || c.hair.length !== base.hair.length ||
      c.eyes.color !== base.eyes.color || c.appearance.makeup !== 'natural' ||
      c.clothes.shirt !== base.clothes.shirt) return null;

  // Sem foto compatível, mantenha as deformações e a roupa da partida no 3D.
  if (key === 'room') {
    if (Object.keys(base.body).some(k => c.body[k] !== base.body[k]) ||
        c.clothes.pants !== base.clothes.pants || c.clothes.shoes !== base.clothes.shoes) return null;
  } else {
    const visible = key === 'detail' ? ['weight'] : ['weight', 'bust', 'shoulders', 'muscle'];
    if (visible.some(k => c.body[k] !== base.body[k])) return null;
  }

  // [folha, lado relativo do recorte quadrado, distância do topo].
  const [sheet, zoom, top] = {
    room:['room',1,0], mirror:['mirror',1,0],
    detail:['mirror',.72,.014],
    salon:['salon',.76,0], finish:['salon',.63,0]
  }[key];
  return { sheet:c.id + '-' + sheet, tile, zoom, top };
}
