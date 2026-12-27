// Build-time only. Bake a cloth height field on the original MakeHuman UV
// islands, in metres in the rest pose. Rigs and morphs keep those UVs intact.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { BufferAttribute, BufferGeometry } from 'three';

const { abs, exp, min, max, sin, sqrt } = Math;
const gauss = n => exp(-n*n);
const sat = n => min(1,max(0,n));
const byte = n => min(255,max(0,Math.round(n)));
const W = 1024;
const N = W*W;

function shirt({male,pos,uv,prim,id}) {
  const relief = new Float32Array(N);
  const filled = new Uint8Array(N);
  const tone = Buffer.alloc(N,213);
  const neck = new Uint8Array(N);
  const ix = prim.getIndices().getArray();
  const printed = id === 'shirt_print';
  const size = male ? 1.12 : 1;
  const hem = male ? .938 : .86;
  const x = i=>uv[2*i]*W-.5, y=i=>uv[2*i+1]*W-.5;

  // Vary the width, slope and length of folds around each tension point.
  function paint(i,px,py,pz) {
    const u=(male ? -px : px)/size, v=(py-hem)/size, a=abs(u);
    const slope = u*(2*sat((pz-(male ? .015 : .045))/.03)-1);
    const tuck=sin(42*u+7*v)*.003+sin(23*u-3*v)*.005;
    const sag=v+tuck + slope*.045;
    const waist=gauss((v-.11)/.103);
    const side=sat((a-.034)*12);
    const sleeve=sat((a-.158)*42);
    const pit=gauss((a-.148)/.085)*gauss((v-.333)/.083);
    let h = 0;
    // Alternating rounded ridges and narrow cavities at the waist and sides.
    const crease = (d,w) => gauss(d/w) - .56*gauss((d-w*1.22)/(w*.72));
    h += 2.1*crease(sag-.066+.33*slope,.009)*gauss((slope+.042)/.11);
    h += 2.8*crease(sag-.093+.085*slope,.007)*gauss((slope+.085)/.10);
    h += 1.6*crease(sag-.102-.32*slope,.012)*gauss((slope-.068)/.10);
    h += 1.9*crease(sag-.116+.53*slope,.008)*gauss((slope+.124)/.055);
    h += 1.6*crease(sag-.204-.36*slope,.009)*gauss((slope-.10)/.074);
    h += .75*waist*sin(220*sag+4*sin(18*v-11*u)+22*u)*side;
    h -= .7*crease(sag-.037+.084*slope,.004)*gauss((slope-.041)/.080);
    h -= .4*crease(sag-.067-.205*slope,.004)*gauss((slope-.110)/.064);
    h += .54*waist*sin(320*sag+3*sin(52*v-22*u)+34*u)*side;
    h += .47*waist*sin(204*sag+7*sin(11*v)+60*u);
    h += .53*gauss((v-.034)/.046)*sin(203*u+3*sin(32*v));
    h += 1.8*pit*sin(145*(v-.6*a)+sin(u*56));
    h += 1.5*sleeve*sin(125*(v+.52*a)+sin(v*65)+18*pz);
    h += .65*sin(126*u+6*sin(12*v)+49*pz)*gauss((v-.26)/.15);
    h += .5*sin(200*u-29*v+30*pz)*gauss((v-.455)/.045);

    // The pattern wraps around the torso, including the print on each sleeve.
    const stripe=(v+tuck*.52+h*.0007)*16+2;
    const band=stripe-Math.floor(stripe);
    const ink=printed && (band<.19 || band>.31 && band<.353);
    const slub=sin(i*79.333+Math.floor(i/W)*7.37)*5 + sin(i*7.349+Math.floor(i/W)*35.2)*3;
    const weave=sin(i*2.87+Math.floor(i/W)*1.24)*3+slub;
    const ambient=1-.20*pit-.10*gauss((v-.447)/.037)*gauss(u/.085);
    tone[i]=byte(((ink?89:231)+weave+min(h*7,20))*ambient);
    if(id==='shirt_blouse' && pz>.06) {
      const seam=gauss((a-.013)/.0018);
      const dy=(v+.025)% .065-.0325;
      const button=gauss((u*u+dy*dy)/.000043);
      tone[i]=byte(tone[i]-65*seam-130*button);
      h+=.9*seam+3*button;
    }
    relief[i]=h+weave*.018;
    filled[i]=1;
    if (a < .076 && v > .39) neck[i] = 1;
  }

  // Rasterise the unwrapped triangles.
  for(let t=0;t<ix.length;t+=3) {
    const [a,b,c]=ix.subarray(t,t+3);
    const bx=x(b)-x(a), by=y(b)-y(a), cx=x(c)-x(a), cy=y(c)-y(a);
    const det=bx*cy-cx*by;
    if(!det) continue;
    for(let j=Math.ceil(min(y(a),y(b),y(c)));j<=max(y(a),y(b),y(c));j++)
    for(let k=Math.ceil(min(x(a),x(b),x(c)));k<=max(x(a),x(b),x(c));k++) {
      const dx=k-x(a), dy=j-y(a);
      const q=(dx*cy-dy*cx)/det, r=(dy*bx-dx*by)/det;
      if(min(q,r,1-q-r)<-1e-5) continue;
      const p=axis=>pos[3*a+axis]*(1-q-r)+pos[3*b+axis]*q+pos[3*c+axis]*r;
      paint(j*W+k,p(0),p(1),p(2));
    }
  }

  // Estimate distance to island borders for ribbed neck bands, hems and
  // topstitching. Use the UV coverage, since coincident vertices can split
  // edges in the middle of a continuous cloth panel.
  const dist=new Float32Array(N);
  for(let i=W;i<N;i++) if(filled[i]) {
    dist[i]=min(dist[i-W]+1,dist[i-1]+1,dist[i-W-1]+1.414,dist[i-W+1]+1.414);
  }
  for(let i=N-W-1;i>=0;i--) if(filled[i]) {
    dist[i]=min(dist[i],dist[i+W]+1,dist[i+1]+1,dist[i+W+1]+1.414,dist[i+W-1]+1.414);
    if(dist[i]>20) continue;
    const d=dist[i]-(neck[i]?13:5);
    const hem=d<0, stitch=gauss((d+2)/.8);
    const seam=gauss(d/1.3);
    relief[i]+=(hem ? .55 : 0)+stitch*.35-seam*.8;
    tone[i]=byte((hem?(neck[i]?152:193):tone[i])*(1-.24*seam)+stitch*32);
  }

  // Extend UV borders before taking derivatives to avoid dark mipmap seams.
  const offsets=[1,-1,W,-W];
  for(let pass=1;pass<=6;pass++) {
    for(let i=W+1;i<N-W-1;i++) if(!filled[i]) {
      for(const offset of offsets) {
        const j=i+offset;
        if(!filled[j] || filled[j]>pass) continue;
        tone[i]=tone[j]; relief[i]=relief[j]; filled[i]=pass+1; break;
      }
    }
  }
  const normal=Buffer.alloc(3*N);
  for(let i=0;i<N;i++) {
    const dx=filled[i]?(relief[i-1]-relief[i+1])*.42:0;
    const dy=filled[i]?(relief[i-W]-relief[i+W])*.42:0;
    const scale=127/sqrt(dx*dx+dy*dy+1);
    normal[i*3]=byte(128+dx*scale);
    normal[i*3+1]=byte(128+dy*scale);
    normal[i*3+2]=byte(128+scale);
  }
  return {tone,normal};
}

// Bake the tangent basis together with the normal map so that the result
// does not depend on the renderer's screen-space derivatives.
function tangents({doc,prim,uv,pos}) {
  const geo = new BufferGeometry();
  geo.setIndex(new BufferAttribute(prim.getIndices().getArray(),1));
  geo.setAttribute('position',new BufferAttribute(pos,3));
  geo.setAttribute('normal',new BufferAttribute(prim.getAttribute('NORMAL').getArray(),3));
  geo.setAttribute('uv',new BufferAttribute(uv,2));
  geo.computeTangents();
  prim.setAttribute('TANGENT',doc.createAccessor().setType('VEC4')
    .setArray(geo.getAttribute('tangent').array).setBuffer(prim.getIndices().getBuffer()));
}

export async function textiles(part) {
  const {id,male,pos,material,doc,path}=part;
  const bump=(data,scale)=>material.setNormalTexture(
    doc.createTexture().setImage(data).setMimeType('image/webp')).setNormalScale(scale);
  if(id.startsWith('shirt')) {
    tangents(part);
    const {tone,normal}=shirt(part);
    const encode=(data,channels)=>sharp(data,{raw:{width:W,height:W,channels}}).webp({quality:87}).toBuffer();
    bump(await encode(normal,3),1.2);
    material.setRoughnessFactor(.84);
    return encode(tone,1);
  }
  if(id.startsWith('pants')) {
    // The companion CC0 normal atlas retains the original folds and pockets.
    bump(readFileSync(path.replace('.webp','_n.webp')),1.4);
    material.setRoughnessFactor(.81);
    if(id==='pants_cargo') {
      for(let i=0;i<pos.length;i+=3) {
        const y=pos[i+1],x=pos[i],k=male ? .9 : 1;
        const pocket=sat((.72-y*k)*100)*sat((y*k-.55)*100);
        pos[i]+= Math.sign(x)*sat((abs(x)-.10)/.07)*(.016*pocket+.009);
      }
    }
    tangents(part);
    return sharp(path).greyscale().linear(1.72,id==='pants_cargo'?65:46).webp({quality:90}).toBuffer();
  }
  // Keep the upper sock inside the hem on the tapered jeans.
  for(let i=0;i<pos.length;i+=3) {
    const t=sat((pos[i+1]-.11)/.08)*.25;
    pos[i]+=(Math.sign(pos[i])*(male ? .19 : .16)-pos[i])*t;
    pos[i+2]+=(.03-pos[i+2])*t;
  }
  const boot=id==='shoes_boot';
  material.setRoughnessFactor(boot ? .42 : .62);
  return sharp(path).greyscale().linear(boot?5:1.15,boot?63:11).webp({quality:88}).toBuffer();
}
