// Run from a pinned checkout of HumanForge. See tools/MODELS.md.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, sparse } from '@gltf-transform/functions';
import { Texture, Vector3 } from 'three';
import sharp from 'sharp';
import runtime from './src/human/runtime.ts';
import { textiles } from './textiles.mts';

const { DEFAULT_HUMAN, loadHumanPackage, HumanAvatar } = runtime;
const destination = process.argv[2];
if (!destination) throw Error('Supply an output directory for ana.glb and leo.glb');
mkdirSync(destination, { recursive: true });
const pkg = await loadHumanPackage('assets/human', {
  fetch: async path => Uint8Array.from(readFileSync(path)).buffer,
  loadTexture: async path => Object.assign(new Texture(), { name: path })
});

const expressions = ['mouthSmile', 'mouthFrown', 'eyeBlinkLeft', 'eyeBlinkRight',
  'browDownLeft', 'browDownRight', 'browInnerUpLeft', 'browInnerUpRight',
  'eyeWideLeft', 'eyeWideRight', 'jawOpen'];
const clamp = x => Math.min(1, Math.max(0, x));

// Compute signed blend shapes from two MakeHuman states, including the fitted
// clothes. Freeze the head (to keep eyes and hair seated) and the soles.
async function bodies(actor, config) {
  const forms = {
    weight: t => ({ weight: .5 + t * .37 }),
    muscle: t => ({ muscle: .5 + t * .45 }),
    bust: t => ({ cupSize: .5 + t * .35, detail: { chest: t * .28 } }),
    waist: t => ({ detail: { waist: t * .45 } }),
    hips: t => ({ detail: { hips: t * .42 } }),
    glutes: t => ({ detail: { buttocks: t * .40 } }),
    shoulders: t => ({ detail: { shoulders: t * .35 } }),
  };
  const shape = async delta => {
    await actor.setConfig({...config, ...delta, clothes:[...config.clothes,'dress_knee01'], detail:{...config.detail,
      waist:0, hips:0, shoulders:0, chest:0, buttocks:0, ...delta.detail}});
    return [actor.body, actor.group.children.find(c=>c.name.includes('casualsuit')),
      actor.group.children.find(c=>c.name.includes('dress_knee01'))]
      .map(m => m.geometry.attributes.position.array.slice());
  };
  const base = await shape({});
  const [neck, hip, knee] = ['Neck','Hips','LeftLeg'].map(k =>
    actor.bones.find(b=>b.name.endsWith(k)).getWorldPosition(new Vector3()).y);
  const shapes = [{},{},{}];
  for (const [name, fn] of Object.entries(forms)) {
    const lo = await shape(fn(-1)), hi = await shape(fn(1));
    base.forEach((p,j) => {
      shapes[j][name] = p.map((_,i) => {
        const y = p[i-i%3+1];
        // Avoid stretching the limb lengths of the fixed skeleton.
        const factor = clamp((neck+.02-y)/.10) * clamp((y-.16)/.2);
        let d = (hi[j][i] - lo[j][i]) * .5 * factor;
        // Local projection, shared by adjacent garments. The stock glute
        // morph has very little depth, as does cup size on the masculine rig.
        const x = p[i-i%3], z = p[i-i%3+2];
        if (name === 'glutes' && i%3 === 2) {
          const t = (y-hip*.925)/.115;
          d -= .044*Math.exp(-t*t)*clamp((.015-z)/.075)*clamp((.25-Math.abs(x))/.12);
        }
        if (name === 'bust' && i%3 === 2) {
          const t = (y-(config.gender ? 1.27 : 1.15))/.084;
          const lateral = (Math.abs(x)-.075)/.082;
          d += (config.gender ? .042 : .027)*Math.exp(-t*t-lateral*lateral)*clamp((z-.06)/.06);
        }
        return Math.abs(d) < .00015 ? 0 : d;
      });
    });
  }
  // Thigh volume with a smooth falloff to the knees and pelvis.
  const thigh = base[1].map((v,i,p) => {
    const y = p[i-i%3+1], t = (y-knee)/(hip-knee);
    const f = Math.sin(Math.PI*clamp(t))**2;
    if(i%3===0) return (v - Math.sign(v)*hip*.14)*.25*f;
    return i%3===2 ? (v-.025)*.25*f : 0;
  });
  shapes[1].thighs = thigh;
  await shape({});
  await actor.setConfig(config);
  return shapes;
}

// Crop UV islands into distinct material slots before exporting. Coordinates
// refer to the MPFB base, eye atlas and the two casualsuit atlases.
// Inner contour of MPFB2 lips_solid, without the outer skin rings.
const lipVertices = new Set([
  [402,415],[417,417],[419,419],[421,427],[439,442],[447,474],[477,478],[480,480],
  [483,484],[486,486],[489,490],[492,516],[520,525],[528,528],[531,540],[542,542],
  [548,552],[554,557],[568,569],[574,574],[585,586],[591,591],[3702,3705],[3730,3730],
  [3734,3737],[5350,5354],[5359,5362],[7162,7175],[7177,7177],[7179,7179],[7181,7187],
  [7199,7202],[7207,7229],[7232,7233],[7235,7235],[7238,7239],[7241,7241],[7244,7263],
  [7267,7270],[7273,7273],[7276,7283],[7285,7285],[7291,7295],[7297,7298],[7309,7310],
  [7324,7325],[10370,10373],[10398,10398],[10402,10405],[11952,11956],[11961,11964]
].flatMap(([a,b])=>Array.from({length:b-a+1},(_,i)=>i+a)));
function slot(name, u, v, y, male, face) {
  if(name === 'body')
    return face.every(i=>lipVertices.has(pkg.body.attributes._MH.array[i])) ? 'lips' : 'body';
  if(name.startsWith('eyes-')) return Math.min(...[.294,.706]
    .map(c=>Math.hypot(u-c, v-(1-c)))) < .127 ? 'iris' : 'eyes';
  if(name.includes('casualsuit'))
    return (male ? v < .40 : v < .43 || y > 1.10) ? 'shirt' : 'pants';
  return name.split('-')[0];
}

function groups(mesh, male, force) {
  const index=mesh.geometry.index.array, {position,uv}=mesh.geometry.attributes;
  const parts = new Map();
  for (let i=0; i<index.length; i+=3) {
    const face = index.subarray(i,i+3);
    const avg = get => (get(face[0])+get(face[1])+get(face[2]))/3;
    const id=force || slot(mesh.name, avg(j=>uv.getX(j)), avg(j=>uv.getY(j)),
                            avg(j=>position.getY(j)),male,face);
    if(!parts.has(id)) parts.set(id, []);
    parts.get(id).push(...face);
  }
  return parts;
}

async function build(male) {
  const name = male ? 'leo' : 'ana';
  const config = { ...DEFAULT_HUMAN, gender: Number(male),
    skin: male ? 'young_caucasian_male2' : 'young_caucasian_female',
    eyes:'ice', hair:male?'short02':'culturalibre_hair_01',
    eyebrows:'eyebrow001',
    detail: male ? {
      headSquare:.22, cheekBones:.15, headWidth:.14, jaw:.15, chinWidth:.25,
      chinCleft:.23, browDepth:.18, noseBridge:.08, noseDepth:.11,
      eyeOpening:-.10, upperLip:.08, lowerLip:.09
    } : {
      cheekBones:.2, headOval:.18, chinWidth:-.17, jaw:-.13, eyeTilt:.18,
      eyeSize:.08, eyeOpening:-.12, noseWidth:-.12, noseTip:.15,
      upperLip:.2, lowerLip:.18, mouthWidth:-.08
    },
    eyebrowColor: '#482619', eyelashes:'eyelashes01',
    clothes:[male?'male_casualsuit04':'female_casualsuit01','shoes05'] };
  const actor = new HumanAvatar(pkg);
  const [body, suit, skirt] = await bodies(actor, config);
  const doc = new Document();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const buf = doc.createBuffer(), scene = doc.createScene(name);
  doc.getRoot().setDefaultScene(scene);
  const attr = (type,data) => doc.createAccessor().setType(type).setArray(data).setBuffer(buf);

  const skin = doc.createSkin('rig');
  const joints = actor.bones.map(b => doc.createNode(b.name.replace(':',''))
    .setTranslation(b.position.toArray()).setRotation(b.quaternion.toArray()));
  joints.forEach((node, i) => {
    const parent = pkg.manifest.bones[i].parent;
    (parent < 0 ? scene : joints[parent]).addChild(node);
    skin.addJoint(node);
  });
  skin.setSkeleton(joints[0]).setInverseBindMatrices(attr('MAT4',
    Float32Array.from(actor.body.skeleton.boneInverses.flatMap(m=>m.elements))));

  async function add(mesh, forcedName) {
    const geo=mesh.geometry, attrs=geo.attributes, mat=mesh.material;
    const shapes=forcedName==='skirt' ? skirt : mesh.name.includes('casualsuit') ? suit : mesh.name==='body' ? body : {};
    if(mesh.morphTargetDictionary && !forcedName) {
      for(const name of expressions) {
        const delta = geo.morphAttributes.position[mesh.morphTargetDictionary[name]].array;
        if(delta.some(x=>x!==0)) shapes[name]=delta;
      }
    }
    if(forcedName?.startsWith('hair')) {
      geo.computeBoundingBox();
      const top=geo.boundingBox.max.y;
      shapes.hairLength = attrs.position.array.map((v,i) =>
        i%3===1 ? Math.min(0, v-top+.09)*.35 : 0);
    }
    const parts = groups(mesh,male,forcedName);
    if(parts.has('shirt')) {
      parts.set('shirt_print',parts.get('shirt'));
      parts.set('shirt_blouse',parts.get('shirt'));
      parts.set('shirt_crop',parts.get('shirt'));
      parts.set('pants_cargo',parts.get('pants'));
      parts.set('tights',parts.get('pants'));
    }
    for(const [id, faces] of parts) {
      let indices = faces;
      if (id === 'skirt' || id === 'midriff') {
        const [low,high] = id==='skirt' ? (male?[.674,1.05]:[.594,.95]) :
                                            (male?[.91,1.16]:[.83,1.055]);
        indices = [];
        for (let i=0;i<faces.length;i+=3) {
          const tri = faces.slice(i,i+3);
          if (tri.every(k=>attrs.position.getY(k)>=low && attrs.position.getY(k)<=high &&
            (id==='skirt'||Math.abs(attrs.position.getX(k))<.2))) indices.push(...tri);
        }
      }
      const ids = Array.from(new Set(indices)), remap = new Map(ids.map((i,j)=>[i,j]));
      const packed = (data,n,Type=Float32Array) => {
        const array=new Type(ids.length*n);
        ids.forEach((i,j)=>array.set(data.subarray(i*n,i*n+n),j*n));
        return array;
      };
      const pos=packed(attrs.position.array,3);
      if (id === 'midriff') {
        // Hide the overlap behind the belt and the shortened shirt.
        for(let i=0;i<pos.length;i+=3) {
          const y=pos[i+1]-(male ? .09 : 0);
          const overlap=clamp(Math.max(.91-y,y-.954)/.035);
          const scale=1-.14*overlap;
          pos[i]*=scale;
          const center=male ? .03 : .062;
          pos[i+2]=center+(pos[i+2]-center)*scale;
        }
      }
      if (id === 'shirt_crop') {
        // Shorten the existing hem without removing the ribbed edge.
        const start=male ? .94 : .86, stop=male ? 1.205 : 1.086;
        for(let i=0;i<pos.length;i+=3) {
          const f=clamp((stop-pos[i+1])/(stop-start));
          pos[i+1]+=.135*f;
          pos[i]*=1-.135*f;
          pos[i+2]+=((male ? .026 : .065)-pos[i+2])*(male ? .135 : .09)*f;
        }
      }
      if (id === 'skirt') {
        for(let i=0;i<pos.length;i+=3) {
          const y=pos[i+1]=Math.max(male ? .696 : .616,Math.min(male ? 1.026 : .926,pos[i+1]));
          const flare=clamp(((male?1.024:.93)-y-.035)/.25);
          const phi=Math.atan2(pos[i],pos[i+2]-.035);
          const scale=1.065+flare*.045*Math.cos(phi*22);
          pos[i]*=scale;
          pos[i+2]=.035+(pos[i+2]-.035)*scale;
        }
      }
      const prim=doc.createPrimitive()
        .setIndices(attr('SCALAR',Uint16Array.from(indices,i=>remap.get(i))))
        .setAttribute('POSITION',attr('VEC3',pos))
        .setAttribute('NORMAL',attr('VEC3',packed(attrs.normal.array,3)))
        .setAttribute('JOINTS_0',attr('VEC4',packed(attrs.skinIndex.array,4,Uint8Array)))
        .setAttribute('WEIGHTS_0',attr('VEC4',packed(attrs.skinWeight.array,4)));
      const piece=doc.createMesh(id).addPrimitive(prim);
      const names=[];
      for(const [key,delta] of Object.entries(shapes)) {
        const data=packed(delta,3);
        if(!data.some(x=>x!==0)) continue;
        names.push(key);
        prim.addTarget(doc.createPrimitiveTarget(key).setAttribute('POSITION',attr('VEC3',data)));
      }
      if(names.length) piece.setWeights(names.map(()=>0)).setExtras({targetNames:names});
      const material = doc.createMaterial(id).setDoubleSided(true)
        .setMetallicFactor(0).setRoughnessFactor(id==='lips' ? .36 : mat.roughness);
      if(id.startsWith('hair')) material.setAlphaMode('MASK').setAlphaCutoff(.34);
      else if(mat.transparent) material.setAlphaMode('BLEND');
      if(id==='eyebrows') material.setBaseColorFactor([...mat.color.toArray(),1]);
      const uv=packed(attrs.uv.array,2);
      let data;
      if (id === 'skirt' || id === 'tights') {
        material.setBaseColorFactor(id==='tights'?[.032,.024,.029,1]:[.027,.023,.032,1]);
        material.setRoughnessFactor(.86);
        prim.setMaterial(material);
        scene.addChild(doc.createNode(id).setSkin(skin).setMesh(piece));
        continue;
      }
      data=readFileSync(mat.map.name);
      if (/^(shirt|pants|shoes)/.test(id)) {
        data=await textiles({id,male,pos,uv,prim,material,doc,path:mat.map.name});
      } else if(id.startsWith('hair')) {
        data=await sharp(data).resize(640,640).webp({quality:84}).toBuffer();
      }
      prim.setAttribute('TEXCOORD_0',attr('VEC2',uv));
      const texture=doc.createTexture().setImage(data).setMimeType('image/webp');
      prim.setMaterial(material.setBaseColorTexture(texture));
      scene.addChild(doc.createNode(id).setSkin(skin).setMesh(piece));
    }
  }
  for(const m of actor.group.children) {
    if(m.userData.softPass || m.name.startsWith('tongue') || m.name.startsWith('teeth')) continue;
    const key = m.name.startsWith('hair') ? male?'hair_short':'hair_long'
              : m.name.includes('shoes')?'shoes':undefined;
    await add(m,key);
  }
  await actor.setConfig({...config,hair:male?'culturalibre_hair_01':'toigo_blunt_bob',clothes:[config.clothes[0],'shoes03']});
  await add(actor.group.children.find(m=>m.name.startsWith('hair')),male?'hair_long':'hair_short');
  await add(actor.group.children.find(m=>m.name.includes('shoes03')),'shoes_boot');
  await actor.setConfig({...config,clothes:['shoes05']});
  await add(actor.body,'midriff');
  await actor.setConfig({...config,clothes:['dress_knee01','shoes05']});
  await add(actor.group.children.find(m=>m.name.includes('dress_knee01')),'skirt');
  await doc.transform(dedup(),sparse({ratio:.50}));
  const io=new NodeIO().registerExtensions([EXTTextureWebP]);
  await io.write(join(destination,name+'.glb'),doc);
}
await build(false);
await build(true);
