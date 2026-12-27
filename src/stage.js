import { portrait } from './portrait.js';
import { selectRender } from './renders.js';
import { prepareMedia, captureMedia, catalog } from './media.js';
import { groom } from './hair.js';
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
    actors.set(id, new GLTFLoader().parseAsync(cast[id].buffer, '').then(async ({scene}) => {
      scene.traverse(node => {
        if (!node.isMesh) return;
        node.frustumCulled = false;
        node.castShadow = node.receiveShadow = true;
      });
      await portrait(scene,id);
      groom(scene,id);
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
  root.getObjectByName('midriff').visible = c.clothes.shirt === 'crop';
  root.getObjectByName('tights').visible = c.clothes.pants === 'mini';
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
  key.shadow.normalBias = 0.0025;
  key.shadow.bias = -0.0003;
  key.shadow.mapSize.set(1024,1024);
  const rim = new T.DirectionalLight(0xffc181,4.25);
  rim.position.set(-1.4,2,-1.9);
  const fill = new T.HemisphereLight(0xd6ecff,0xffd4b2,1.5);
  const floor = new T.Mesh(new T.PlaneGeometry(10,10), new T.ShadowMaterial({opacity:0.42}));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -0.018;
  floor.receiveShadow = true;
  // Penumbra de contato sob o corpo. O plano de sombras ainda acompanha
  // a silhueta do esqueleto e a direção da luz.
  const contact = new T.Mesh(new T.PlaneGeometry(1.35,1.12),
    new T.ShaderMaterial({
      transparent:true, depthWrite:false,
      vertexShader:`varying vec2 ground;
        void main() {
          ground = uv*2.-1.;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 ground;
        void main() {
          float shade = 1. - smoothstep(.02,1.,length(ground));
          gl_FragColor = vec4(.018,.009,.006,.44*shade*shade);
        }`
    }));
  contact.rotation.x = -Math.PI/2;
  contact.position.set(0,-.016,.04);
  const {chair, bed} = furniture();
  scene.add(set, key, key.target, rim, fill);
  set.add(chair,bed,floor,contact);
  return {gl,scene,set,camera,key,rim,fill,chair,bed,contact};
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let stage, current, media, generation = 0, frame, observer;
export function leave() {
  generation++;
  cancelAnimationFrame(frame);
  observer?.disconnect();
  reduceMotion.onchange = null;
  media?.dispose();
  media = null;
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
  host.dataset.camera = shot.camera;
  const render = selectRender(character, shot, catalog);
  if (render) {
    try {
      const prepared = await prepareMedia(render);
      if (request !== generation || !host.isConnected) return;
      media = prepared;
      host.dataset.media = shot.render;
      if (render.label) host.setAttribute('aria-label',render.label);
      Object.assign(media.canvas.dataset, {
        ready:'true', actor:character.id, hair:character.hair.color, sheet:render.sheet
      });
      host.append(media.canvas);
      status.hidden = true;
      media.motion(reduceMotion.matches);
      reduceMotion.onchange = event => media.motion(event.matches);
      return;
    } catch (error) {
      if (request !== generation) return;
      console.warn('Falha ao carregar o plano. Usando a cena 3D.', error);
    }
  }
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
    const reflected = shot.location === 'bedroom_mirror';
    const night = tile >= 4;
    // Ajusta os tons e a direção da luz à janela ou luminária da imagem.
    const [azimuth,elevation,temperature,power] = [
      [3.35,2.5,0xfff0dd,2.6], [2.5,2.3,0xffebd7,2.7],
      [3.8,3.5,0xfff5e3,3.1], [-3,2.5,0xffd5ad,2.25],
      [-2.8,2.8,0xffcf9e,2.05], [2.5,3.1,0xffd3aa,2.35]
    ][tile];
    const side = reflected ? -azimuth : azimuth;
    key.position.set(side,1+elevation,3.2);
    key.color.set(temperature);
    key.intensity = power;
    fill.color.set(night ? 0x9ed4fe : 0xd8eaff);
    fill.groundColor.set(night ? 0xac8878 : 0xf6dcd1);
    fill.intensity = night ? .8 : 1.02;
    rim.color.set(night ? 0x86d7ff : 0xffcf97);
    rim.position.set(-Math.sign(side)*1.4,2.4,-2);
    rim.intensity = night ? 4.4 : 3.2;
    stage.contact.position.z = chair.visible ? .18 : .04;
    stage.contact.scale.x = bed.visible ? 2 : 1;
    const mirror = shot.camera === 'mirror';
    const walking = shot.pose === 'walking' || shot.animation === 'walk';
    const entering = walking && shot.location === 'cabin';
    const height = character.body.height/100;
    set.scale.setScalar(height/(character.id === 'ana' ? 1.60 : 1.74));
    set.rotation.y = mirror || bed.visible ? 0 : chair.visible ? -0.47 : -0.19;
    const close = shot.camera === 'portrait';
    const focus = close ? height*0.888 : mirror ? height*0.773 : height*(chair.visible ? 0.45 : 0.49);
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
        Math.max(close ? 0.425 : mirror ? 0.92 : full, (close ? 0.31 : mirror ? 0.58 : 0.78)/camera.aspect);
      camera.fov = close ? 16 : mirror ? 21 : 28;
      const distance = span/(2*Math.tan(camera.fov*Math.PI/360));
      const depth = close || mirror ? .115 : 0;
      const offset = (close ? -.053 : mirror ? -.026 : 0) * set.scale.x;
      camera.position.set(offset,bed.visible ? 1.6 : focus+(close ? .04 : .15),distance+depth);
      camera.lookAt(offset,bed.visible ? .52 : focus,depth);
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
  if (media) return download(captureMedia(media),media.canvas);
  const canvas = stage?.gl.domElement;
  if (!current || canvas.dataset.ready !== 'true') throw Error('Aguarde a cena.');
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
  if (host.dataset.camera === 'portrait') ctx.filter = 'blur(' + Math.max(w,h)*.006 + 'px)';
  ctx.drawImage(image, (tile%3)*size, Math.floor(tile/3)*size, size, size,
    (w-side)/2, (h-side)/2, side, side);
  ctx.filter = 'none';
  if (host.dataset.location === 'bedroom_mirror') {
    ctx.translate(w,0);
    ctx.scale(-1,1);
  }
  stage.gl.render(stage.scene,stage.camera);
  ctx.drawImage(canvas,0,0);
  download(output,canvas);
}

function download(output,canvas) {
  const host = canvas.parentElement;
  const link = document.createElement('a');
  link.download = 'switch-' + canvas.dataset.actor + '-' + host.dataset.location + '.png';
  link.href = output.toDataURL('image/png');
  link.click();
}
