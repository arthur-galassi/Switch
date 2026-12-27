// O histórico guarda apenas dados serializáveis. Nenhum objeto WebGL vai para o save.
export const wardrobe = {
  shirt: {
    blouse: ['shirt_blouse', '#fff0db', 'blusa marfim com botões'],
    crop: ['shirt_crop', '#882d40', 'cropped vinho'],
    sage: ['shirt', '#90a27e', 'camiseta verde'],
    blue: ['shirt', '#427ab2', 'camiseta azul'],
    charcoal: ['shirt', '#403e46', 'camiseta grafite'],
    stripe: ['shirt_print', '#e9d6ad', 'camiseta listrada']
  },
  pants: {
    mini: ['skirt', '#302934', 'minissaia preta com meia-calça'],
    jeans: ['pants', '#384d67', 'jeans'],
    black: ['pants', '#393439', 'calça preta'],
    cargo: ['pants_cargo', '#817758', 'calça cargo']
  },
  shoes: {
    white: ['shoes', '#f5ebd3', 'tênis claros'],
    brown: ['shoes_boot', '#784a30', 'botas de couro'],
    black: ['shoes', '#373038', 'tênis pretos']
  }
};
export const hairColors = {
  brown: ['#543324','castanho'], black: ['#241c20','preto'],
  blonde: ['#edc47d','loiro'], copper: ['#b84d28','ruivo']
};
export const eyeColors = { green: '#699667', brown: '#734630', blue: '#589bc4', gray: '#9eabad' };
export const places = {
  bedroom: [0,'Quarto'], bedroom_mirror: [0,'Espelho'],
  salon: [1,'Salão'], gym: [2,'Academia'], cafe: [3,'Café'],
  cabin: [4,'Cabine'], platform: [5,'Plataforma']
};
export const directions = {
  render: ['room','mirror','detail','salon','finish','recorder','fitting','profile','rear'],
  pose: ['standing','sitting','walking','arms_crossed','hands_hips','lying_down','back','side','leaning'],
  expression: ['neutral','happy','sad','surprised','angry'],
  animation: ['idle','walk','sit_down','stand_up','look_mirror','touch_hair','cross_arms','smile','sleep','workout'],
  camera: ['full_body','mirror','portrait']
};
export const morphs = ['weight','muscle','bust','waist','hips','glutes','thighs','shoulders'];
// Unidades visuais do roteiro. Não representam medidas clínicas.
export const surgerySteps = { increase:25, reduce:-25 };
export function character(id) {
  if (!['leo','ana'].includes(id)) throw Error('Protagonista inválido');
  const ana = id === 'ana';
  return {
    id, name: ana ? 'Ana' : 'Léo', age: ana ? 28 : 31,
    hair: {style: ana ? 'long' : 'short', length: ana ? 80 : 20, color: 'brown'},
    eyes: {color: ana ? 'green' : 'brown'},
    body: {height: ana ? 160 : 174, weight: 50, muscle: 50, bust: 50, waist: 50,
      hips: 50, glutes: 50, thighs: 50, shoulders: 50},
    clothes: {shirt: ana ? 'sage' : 'charcoal', pants:'jeans', shoes:'white'},
    appearance: {makeup:'natural', expression:'neutral'}
  };
}

export function direction(location) {
  if (!Object.hasOwn(places,location)) throw Error('Cenário desconhecido: ' + location);
  return {location, camera:location === 'bedroom_mirror' ? 'mirror' : 'full_body',
    pose:'standing', animation:'idle', expression:'neutral'};
}

function choose(value, options) {
  if (!options.includes(value)) throw Error('Opção inválida: ' + String(value));
  return value;
}

function limit(value, min=0, max=100) {
  if (!Number.isFinite(value)) throw Error('Valor numérico inválido');
  return Math.max(min, Math.min(value, max));
}

export function apply(v, action, key, value) {
  const c = v.character;
  switch (action) {
    case 'scene':
      v.scene = direction(key);
      c.appearance.expression = 'neutral';
      break;
    case 'render': v.scene.render = choose(key, directions.render); break;
    case 'camera': case 'animation': case 'pose': case 'expression':
      v.scene[action] = choose(key, directions[action]);
      delete v.scene.render;
      if (action === 'expression') c.appearance.expression = key;
      break;
    case 'wear':
      choose(key, Object.keys(wardrobe));
      c.clothes[key] = choose(value, Object.keys(wardrobe[key]));
      break;
    case 'surgery': {
      choose(key, ['bust','glutes']);
      choose(value, Object.keys(surgerySteps));
      const before = c.body[key];
      const after = limit(before + surgerySteps[value]);
      if (before === after) throw Error('Limite de volume atingido');
      c.body[key] = after;
      c.lastProcedure = { area:key, change:value, before, after };
      break;
    }
    case 'setHairColor': c.hair.color = choose(key,Object.keys(hairColors)); break;
    case 'setEyeColor': c.eyes.color = choose(key,Object.keys(eyeColors)); break;
    case 'setMakeup': c.appearance.makeup = choose(key,['natural','rose']); break;
    case 'setHairStyle':
      c.hair.style = choose(key,['long','short']);
      c.hair.length = key === 'long' ? 80 : 20;
      break;
    case 'changeHairLength':
      c.hair.length = limit(c.hair.length + limit(key,-100,100));
      c.hair.style = c.hair.length >= 50 ? 'long' : 'short';
      break;
    case 'setBody': case 'changeBody': {
      choose(key, [...morphs, 'height']);
      const next = action === 'setBody' ? value : c.body[key] + limit(value,-200,200);
      c.body[key] = key === 'height' ? limit(next,135,210) : limit(next);
      break;
    }
    default: throw Error('Ação desconhecida: ' + action);
  }
}

export function describe(c) {
  const clothes = Object.keys(wardrobe).map(k => wardrobe[k][c.clothes[k]][2]);
  return c.name + ' com cabelo ' + hairColors[c.hair.color][1] + ' ' +
    (c.hair.style === 'long' ? 'comprido' : 'curto') + ', ' + clothes.join(', ') + '.';
}
