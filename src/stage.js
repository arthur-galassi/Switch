import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import ana from '../assets/ana.glb';
import leo from '../assets/leo.glb';
import { createMotion } from './motion.js';
import { wardrobe, hairColors, eyeColors, morphs, describe, places } from './state.js';

// Cache limitado aos dois protagonistas; um único canvas e contexto para a história.
const cast = { ana, leo };
const actors = new Map();
function actor(id) {
  if (!actors.has(id)) {
    actors.set(id, new GLTFLoader().parseAsync(cast[id].buffer, '').then(({scene}) => {
      scene.traverse(node => {
        if (!node.isMesh) return;
        node.frustumCulled = false;
        if (node.name.startsWith('hair_')) node.material.alphaToCoverage = true;
        if (node.name === 'iris' || node.name === 'eyes') node.material.roughness = 0.22;
        node.castShadow = node.receiveShadow = true;
      });
      return { root:scene, update:createMotion(scene) };
    }));
  }
  return actors.get(id);
}

function dress(root, c) {
  const tint = (name, color) => root.getObjectByName(name).material.color.set(color);
  for (const [slot, options] of Object.entries(wardrobe)) {
    const [style, color] = options[c.clothes[slot]];
    for (const [mesh] of Object.values(options)) root.getObjectByName(mesh).visible = mesh === style;
    tint(style, color);
  }
  for (const style of ['long','short']) {
    const name = 'hair_' + style;
    root.getObjectByName(name).visible = c.hair.style === style;
    tint(name,hairColors[c.hair.color][0]);
  }
  tint('iris',eyeColors[c.eyes.color]);
  tint('lips', c.appearance.makeup === 'rose' ? '#ff8293' : '#ffffff');
  root.traverse(node => {
    if (!node.morphTargetDictionary) return;
    const set = (key, value) => {
      const i = node.morphTargetDictionary[key];
      if (i !== undefined) node.morphTargetInfluences[i] = value;
    };
    for (const key of morphs) set(key, (c.body[key] - 50) * 0.015);
    set('hairLength', (c.hair.length - (c.hair.style === 'long' ? 75 : 25)) / 25);
  });
}

function furniture() {
  const chair = new T.Group(), bed = new T.Group();
  function piece(group, x,y,z, w,h,d, color, radius = 0.015) {
    const part = new T.Mesh(new RoundedBoxGeometry(w,h,d,3,radius),
      new T.MeshStandardMaterial({color}));
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    group.add(part);
  }
  piece(chair,0,0.396,0, 0.52,0.108,0.45, 0x864535,0.05);
  piece(chair,0,0.68,-0.23, 0.52,0.43,0.085, 0x71382d,0.04);
  for (const sign of [-1,1]) {
    for (const z of [-0.19,0.19]) piece(chair,sign*0.217,0.175,z,0.032,0.35,0.032,0x402821);
    piece(chair,sign*0.217,0.47,-0.235, 0.033,0.2,0.033,0xc29a60);
  }
  piece(bed,0,0.14,0, 2.12,0.28,0.91,0x5c3932);
  piece(bed,0,0.36,0, 2.12,0.18,0.91,0x9eaea7,0.07);
  return {chair,bed};
}

function studio() {
  const gl = new T.WebGLRenderer({alpha:true, antialias:true});
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const set = new T.Group();
  const camera = new T.PerspectiveCamera(28,1,0.1,18);
  const key = new T.DirectionalLight(0xffe0c1,2.65);
  key.position.set(3.2,3.4,2.75);
  key.target.position.y = 1;
  key.castShadow = true;
  Object.assign(key.shadow.camera, {left:-1.6,right:1.6,bottom:-1.6,top:1.6,near:0.2,far:10});
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.0003;
  key.shadow.mapSize.set(1024,1024);
  const rim = new T.DirectionalLight(0xffc181,4.25);
  rim.position.set(-1.4,2,-1.9);
  const fill = new T.HemisphereLight(0xd6ecff,0xffd4b2,1.5);
  const floor = new T.Mesh(new T.PlaneGeometry(10,10), new T.ShadowMaterial({opacity:0.55}));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -0.018;
  floor.receiveShadow = true;
  const {chair, bed} = furniture();
  scene.add(set, key, key.target, rim, fill);
  set.add(chair,bed,floor);
  return {gl,scene,set,camera,key,rim,fill,chair,bed};
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let stage, current, generation = 0, frame, observer;
export function leave() {
  generation++;
  cancelAnimationFrame(frame);
  observer?.disconnect();
  reduceMotion.onchange = null;
  if (current) {
    stage.set.remove(current.root);
    stage.gl.domElement.remove();
    current = null;
  }
}

export async function show(host, character, shot) {
  leave();
  const request = generation;
  const [tile, name] = places[shot.location];
  host.dataset.location = shot.location;
  host.style.setProperty('--tile-x', (tile%3)*50+'%');
  host.style.setProperty('--tile-y', Math.floor(tile/3)*100+'%');
  host.setAttribute('aria-label', name + '. ' + describe(character));
  const status = host.querySelector('.status');
  try {
    stage ??= studio();
    const model = await actor(character.id);
    if (request !== generation || !host.isConnected) return;
    const {gl,set,camera,chair,bed,scene,key,rim,fill} = stage;
    current = model;
    const canvas = gl.domElement;
    Object.assign(canvas.dataset,{ready:'false',actor:character.id, hair:character.hair.color});
    host.append(canvas);
    set.add(model.root);
    dress(model.root,character);

    chair.visible = shot.pose === 'sitting' || ['sit_down','stand_up'].includes(shot.animation);
    bed.visible = shot.pose === 'lying_down' || shot.animation === 'sleep';
    const night = tile >= 4;
    fill.intensity = night ? 0.80 : 1.08;
    key.color.set(night ? 0xffcc97 : 0xffe6cc);
    rim.color.set(night ? 0x88dcff : 0xffc181);
    const mirror = shot.camera === 'mirror';
    const walking = shot.pose === 'walking' || shot.animation === 'walk';
    const entering = walking && shot.location === 'cabin';
    const height = character.body.height/100;
    set.scale.setScalar(height/(character.id === 'ana' ? 1.60 : 1.74));
    set.rotation.y = mirror || bed.visible ? 0 : chair.visible ? -0.47 : -0.19;
    const close = shot.camera === 'portrait';
    const focus = close ? height*0.89 : mirror ? height*0.758 : height*(chair.visible ? 0.45 : 0.49);
    let elapsed = 0, last = 0;

    function draw(time) {
      if (request !== generation) return;
      const still = reduceMotion.matches;
      if (!still && canvas.dataset.ready === 'true' && time-last < 1000/32) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const dt = still || !last ? 0 : Math.min((time-last)/1000,0.25);
      last = time;
      elapsed += dt;
      // No plantão a entrada dura dois segundos, até a segunda marca do roteiro.
      set.position.z = entering && !still ? Math.min(0, (elapsed - 2) * 0.82) : 0;
      model.update(shot,elapsed,dt,still);
      gl.render(scene,camera);
      if (canvas.dataset.ready !== 'true') {
        status.hidden = true;
        canvas.dataset.ready = 'true';
      }
      if (!still) frame = requestAnimationFrame(draw);
    }
    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h || request !== generation) return;
      camera.aspect = w/h;
      const full = Math.max(2.08, height*(chair.visible ? 1.32 : 1.21));
      const span = bed.visible ? Math.max(1.7,2.6*set.scale.x/camera.aspect) :
        Math.max(close ? 0.66 : mirror ? 1.1 : full, (close ? 0.39 : 0.78)/camera.aspect);
      camera.position.set(0, bed.visible ? 1.6 : focus+0.15, span*2);
      camera.lookAt(0,bed.visible ? 0.52 : focus,0);
      camera.updateProjectionMatrix();
      gl.setPixelRatio(Math.min(devicePixelRatio, 2, 1440/Math.max(w,h)));
      gl.setSize(w,h,false);
      cancelAnimationFrame(frame);
      last = 0;
      draw(performance.now());
    }
    canvas.dataset.tile = tile;
    observer = new ResizeObserver(resize);
    observer.observe(host);
    reduceMotion.onchange = resize;
  } catch (e) {
    if (request !== generation) return;
    console.warn('Cena 3D indisponível.',e);
    status.textContent = describe(character) + ' Visualização 3D indisponível. Use um navegador com WebGL 2.';
    status.hidden = false;
  }
}

// Ferramenta do autor. Captura um quadro em PNG sem menus nem texto da passagem.
// As coordenadas do mosaico acompanham o recorte do CSS (.stage:before).
export async function capture() {
  const canvas = stage?.gl.domElement;
  if (!current || canvas.dataset.ready !== 'true') throw Error('Aguarde a cena 3D.');
  const request = generation;
  const image = new Image();
  const host = canvas.parentElement;
  image.src = getComputedStyle(host, '::before').backgroundImage.slice(5,-2);
  await image.decode();
  if (request !== generation) throw Error('A cena mudou durante a captura.');
  const output = document.createElement('canvas');
  const w = output.width = canvas.width, h = output.height = canvas.height;
  const ctx = output.getContext('2d');
  const tile = Number(canvas.dataset.tile);
  const size = image.naturalWidth/3;
  const side = Math.max(w,h)*1.015;
  ctx.drawImage(image, (tile%3)*size, Math.floor(tile/3)*size, size, size,
    (w-side)/2, (h-side)/2, side, side);
  if (host.dataset.location === 'bedroom_mirror') {
    ctx.translate(w,0);
    ctx.scale(-1,1);
  }
  stage.gl.render(stage.scene,stage.camera);
  ctx.drawImage(canvas,0,0);
  const link = document.createElement('a');
  link.download = 'switch-' + canvas.dataset.actor + '-' + host.dataset.location + '.png';
  link.href = output.toDataURL('image/png');
  link.click();
}
