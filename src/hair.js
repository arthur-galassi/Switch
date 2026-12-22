import * as T from 'three';

const { sin, cos, PI } = Math;
const clamp = x => Math.max(0, Math.min(1,x));
const point = (x,y,z) => new T.Vector3(x,y,z);
function sequence(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
}

let grain;
function fibres() {
  if (grain) return grain;
  const random = sequence(512), w = 44, h = 192, pixels = new Uint8Array(w*h*4);
  const strand = Array.from({length:w}, () => random());
  for (let j=0; j<h; j++) {
    const t = j/h;
    for (let i=0; i<w; i++) {
      const u = i/w;
      const index = (i + j*w)*4;
      const v = Math.round(i + sin(22*u + 12*t)*.5 + sin(9*u + 5*t)*2);
      const n = strand[(w+v)%w];
      const value = Math.min(255, 53 + 177*n + 43*cos(v*2.1) + 13*random());
      pixels.set([value, value, value, 255*clamp(Math.min(u,1-u)*3.9 + n*.74 - .43)],index);
    }
  }
  grain = new T.DataTexture(pixels,w,h);
  grain.colorSpace = T.SRGBColorSpace;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.generateMipmaps = true;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  return grain;
}

// Curves are in millimetres from the top of the scalp. The fitted hair mesh
// underneath fills gaps between the tapered locks and follows the head rig.
function style(mesh, male, long, crown) {
  const random = sequence(82 + Number(male) + Number(long)*2);
  const v = (n) => (random()-.5)*2*n;
  const pos = [], nor = [], uv = [], tint = [], index = [], joints = [], weights = [], length = [];
  const head = mesh.skeleton.bones.findIndex(b=>b.name.endsWith('Head'));
  const torso = mesh.skeleton.bones.findIndex(b=>b.name.endsWith('Spine2'));
  function lock(coords, radius, amplitude, brightness=1) {
    const path = new T.CatmullRomCurve3(coords.map(([x,y,z]) => point(x+v(amplitude),y+v(amplitude),z+v(amplitude))));
    const steps = (coords.length-1)*6;
    const blend = (.83+v(.45))*brightness;
    const start = pos.length / 3;
    let previous;
    for(let j=0; j<=steps; j++) {
      const t = j/steps;
      const center = path.getPoint(t);
      const tangent = path.getTangent(t);
      const outward = point(center.x, Math.max(0,center.y+98),center.z-43);
      const side = tangent.clone().cross(outward).normalize();
      if(previous && side.dot(previous)<0) side.negate();
      previous = side;
      const n = side.clone().cross(tangent).normalize();
      const width = radius * (.64 + .36*sin(PI*t)) * (.02+.98*clamp((1-t)*3.1));
      const value = blend*(.6+.58*clamp(t*3));
      for (let k=0; k<=2; k++) {
        const s = k-1;
        const p = center.clone().addScaledVector(side,s*width).addScaledVector(n,(1-s*s)*width*.21);
        pos.push(p.x*(male ? .00105 : .001),crown+p.y*.001,(p.z+(male?5:0))*.001);
        nor.push(...n.clone().addScaledVector(side, s*.42).normalize().toArray());
        uv.push(k/2,t);
        tint.push(value*1.08,value,value*.96);
        const torsoWeight = clamp((-p.y-160)/140);
        joints.push(head,torso,0,0);
        weights.push(1-torsoWeight,torsoWeight,0,0);
        length.push(0, Math.min(0,p.y+90)*.00035,0);
        if(j && k) {
          const i = start + j*3+k;
          index.push(i-4,i-3,i,i-4,i,i-1);
        }
      }
    }
  }

  const base = mesh.geometry.attributes.position;
  for(let i=0;i<base.count;i++) {
    const y = 1000*(base.getY(i)-crown), z = base.getZ(i)*1000;
    const x = base.getX(i)*1000;
    if(long) {
      // Graduate the blunt ends of the stock style into a shorter underlayer.
      const f = clamp((-y-212)/200);
      base.setY(i,base.getY(i)+f*(.051+.009*sin(x*.17)+.007*cos(z*.16)));
      if(z>25) {
        base.setX(i,.001*(x+(Math.sign(x)*78-x)*f*.57));
        base.setZ(i,base.getZ(i)-.005*f);
      }
    } else if (!male) {
      const f = clamp((-y-155)/70);
      base.setY(i,base.getY(i)+f*(.012+.005*sin(x*.25)));
    } else {
      const front = clamp((z-90)/30);
      base.setY(i,base.getY(i)+front*(.015+.004*sin(x*.08)));
      base.setZ(i,base.getZ(i)-.004*front);
    }
  }
  // Recover strand contrast on the stock underlayer, especially near the part.
  mesh.material.roughness = .64;
  mesh.material.map.anisotropy = 4;
  mesh.material.onBeforeCompile = program => {
    program.fragmentShader = program.fragmentShader.replace('#include <opaque_fragment>', `
      float variation = texture2D(map, vMapUv, -.65).r;
      outgoingLight *= .59+.71*variation;
      #include <opaque_fragment>
    `);
  };
  mesh.material.alphaToCoverage = true;
  const bob = !male && !long;

  if (long || bob) {
    // An offset part, loose waves over the shoulder and fine temple curls.
    for (const s of [-1,1]) {
      for(let i=0;i<42;i++) {
        const d = i/41;
        const x = v(18);
        const wave = v(8);
        const path = [[-21,-37+24*d,114-d*77],[-18+s*26,-30+22*d+(s<0?-10:0),118-d*79],
          [s*61,-43+26*d,105-d*90],[s*(83+v(6)),-77,92-d*62],
          [s*(81+v(8)),-133,100-d*70],[s*(72+x*.32),-184,105-d*46]];
        if(long) path.push([s*(77+x),-230+wave,105-d*21],
          [s*(85+x+v(9)),-280+wave,120-d*18],[s*(84+x+v(12)),-333+wave,138-d*18],
          [s*(76+x+v(16)),-386+v(19),135-d*27]);
        else path.push([s*(63+v(9)),-224+v(12),72-d*52]);
        lock(path,7+v(4),4,1.3);
      }
      for(let i=0;i<20;i++) {
        const d=i/19;
        const path = [[0,-8,60-d*45],[s*45,-12,52-d*54],[s*72,-35,36-d*66],
          [s*89,-91,10-d*53],[s*85,-146,8-d*67],[s*77,-186+v(8),-30-d*42]];
        if (long) path.push([s*88,-237+v(15),-49-d*35],[s*78,-300+v(13),-86-d*29],[s*69,-408+v(36),-93]);
        else path.push([s*57,-224+v(11),-39]);
        lock(path,9+v(5),5);
      }
      for(let i=0;i<15;i++) {
        const d=i/14;
        lock([[-21,-31+20*d,93-30*d],[s*36,-24+9*d,108-53*d],[s*72,-66+26*d,103-36*d],
          [s*84,-113,81-40*d],[s*90,-162,86-75*d],[s*81,-230+v(25),73-65*d]],
          6+v(3),5,1.2);
      }
      for(let i=0;i<8;i++) {
        lock([[-18,-36,109],[s*41,-46,110],[s*67,-81,91],[s*64,-129,101],
          [s*72,-166+v(11),93]],2.3+v(1.5),4,1.55);
      }
    }
    for(let i=0;i<33;i++) {
      const x=(i/32-.5)*148;
      const z=x*x*.004;
      const path=[[x*.26,-3,43],[x*.77,-21,-13+z*.5],[x,-74,-57+z],
        [x,-153,-65+z],[x,-197,-66+z]];
      if(long) path.push([x*1.26,-268,-96+z],[x*1.14,-330,-108+z],[x*1.14,-408+v(23),-102+z]);
      else path.push([x,-222+v(9),-65+z]);
      lock(path,12+v(4),7);
    }
  } else {
    // Swept fringe, graduated sides and crown.
    for(let i=0;i<60;i++) {
      const d = i/59;
      const x = d*107-55;
      const z = (x*x)/2400;
      lock([[x,-52+v(6),111-14*z],[x+6,-35,140-17*z],
        [x+16,-3,125-20*z],[x*.80+21,15-8*z,85-7*d],[x*.95+10,-1,30],[x,-35,-5]],
        7+v(4),6,1.25);
    }
    for(let i=0;i<18;i++) {
      const x=-31+i*3.4;
      lock([[x+25,-3,66],[x+24,3,103],[x+14,-16,130],[x,-35,131],[x-10,-43+v(4),112]],
        3+v(2),3,1.15);
    }
    for(const s of [-1,1]) {
      for(let i=0;i<32;i++) {
        const d=i/31;
        lock([[s*49,-53,109-31*d],[s*61,-64*d-22,106-43*d],
          [s*78,-35-57*d,55-51*d],[s*65,-53-47*d,-13-16*d],
          [s*50,-110-45*d,-33]],7+v(4),3,1.3);
      }
    }
    for(let i=0;i<28;i++){
      const x=i*4.5-60;
      lock([[x*.35,-1,55],[x*.6,2,14],[x,-27,-28+x*x*.006],[x,-76,-59+x*x*.006],
      [x,-142+v(13),-35+x*x*.004]], 10+v(5),4);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(index);
  for (const [key, values, size] of [['position',pos,3],['normal',nor,3],['uv',uv,2],['color',tint,3],['skinWeight',weights,4]]) {
    geo.setAttribute(key,new T.Float32BufferAttribute(values,size));
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position=[new T.Float32BufferAttribute(length,3)];
  const mat = new T.MeshStandardMaterial({map:fibres(),roughness:.56,vertexColors:true,
    side:T.DoubleSide,alphaTest:.43});
  // Vary gloss along the strands, breaking up the flat highlights on the cards.
  mat.alphaToCoverage = true;
  mat.onBeforeCompile = program => {
    program.fragmentShader = program.fragmentShader
      .replace('#include <alphatest_fragment>', `
        float fade = smoothstep(.02, .23, vMapUv.y)*(1.-smoothstep(.82,1.,vMapUv.y));
        diffuseColor.a *= .7+.3*fade;
        diffuseColor.a = smoothstep(.27,.68,diffuseColor.a);
        if (diffuseColor.a < .01) discard;
      `)
      .replace('#include <roughnessmap_fragment>', `
        float fibre = sampledDiffuseColor.r;
        float roughnessFactor = .69-.32*fibre;
      `)
      .replace('#include <opaque_fragment>', `
        float glancing = 1. - abs(dot(normal, normalize(vViewPosition)));
        outgoingLight *= .64+.94*fibre;
        outgoingLight += diffuseColor.rgb * glancing * glancing * .6;
        #include <opaque_fragment>
      `);
  };
  mat.color = mesh.material.color;
  const locks = new T.SkinnedMesh(geo,mat);
  locks.bind(mesh.skeleton,mesh.bindMatrix);
  locks.morphTargetInfluences=mesh.morphTargetInfluences;
  locks.frustumCulled=false;
  locks.receiveShadow=true;
  mesh.add(locks);
}

export function groom(root,id) {
  const body = root.getObjectByName('body').geometry;
  const box = new T.Box3().setFromBufferAttribute(body.attributes.position);
  for (const length of ['short','long']) {
    style(root.getObjectByName('hair_'+length), id==='leo', length==='long', box.max.y);
  }
}
