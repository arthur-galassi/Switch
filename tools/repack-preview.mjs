// Atualiza só os buffers da prévia. Rode com Node 24 na raiz do projeto.
// A cena, os shaders e os controles são editáveis diretamente em Transformacao.html.
// Modelos locais e texturas conforme tools/MODELS.md.
import { readFileSync, writeFileSync } from 'node:fs';

const load = file => readFileSync(file).toString('base64');

// Leitor específico do layout de assets/{ana,leo}.glb produzido por actors.mts.
// Lê atributos entrelaçados e as chaves de expressão esparsas.
function readGLB(name) {
  const raw = new Uint8Array(readFileSync('assets/'+name+'.glb'));
  const len = new DataView(raw.buffer).getUint32(12,true);
  const glb = JSON.parse(new TextDecoder().decode(raw.subarray(20,20+len)));
  const offset = 28 + len;

  function read(index,count,type,relative=0,width=1) {
    const view = glb.bufferViews[index];
    const ArrayType = {5126:Float32Array,5123:Uint16Array,5121:Uint8Array,5125:Uint32Array}[type];
    if (!view) return new ArrayType(width*count);
    const start = offset + (view.byteOffset || 0) + relative;
    const data = new ArrayType(raw.buffer,start,(view.byteLength-relative)/ArrayType.BYTES_PER_ELEMENT);
    const stride = view.byteStride / ArrayType.BYTES_PER_ELEMENT || width;
    return ArrayType.from({length:count*width},(_,k)=>data[Math.floor(k/width)*stride+k%width]);
  }

  function attr(index) {
    const a = glb.accessors[index];
    const width = {VEC3:3,VEC2:2,SCALAR:1}[a.type];
    const out = read(a.bufferView,a.count,a.componentType,a.byteOffset,width);
    if (a.sparse) {
      const {indices,values,count} = a.sparse;
      const ids = read(indices.bufferView,count,indices.componentType,indices.byteOffset);
      const deltas = read(values.bufferView,count,a.componentType,values.byteOffset,width);
      ids.forEach((id,k)=>out.set(deltas.subarray(k*width,(k+1)*width),id*width));
    }
    return out;
  }

  function mesh(id) {
    const m = glb.meshes.find(m=>m.name===id);
    const p = m.primitives[0];
    const color = glb.materials[p.material].pbrMetallicRoughness.baseColorTexture;
    const texture = glb.textures[color.index].extensions.EXT_texture_webp.source;
    const img = glb.bufferViews[glb.images[texture].bufferView];
    const start = offset + (img.byteOffset || 0);
    return {
      v:attr(p.attributes.POSITION),
      normal:attr(p.attributes.NORMAL),
      uv:attr(p.attributes.TEXCOORD_0),
      index:attr(p.indices),
      texture:Buffer.from(raw.subarray(start,start+img.byteLength)).toString('base64'),
      key(k) {
        const i = m.extras?.targetNames.indexOf(k) ?? -1;
        return i<0 ? null : attr(p.targets[i].POSITION);
      }
    };
  }
  return {mesh};
}

// Correspondência pelas UV da face e dos olhos. Os dois GLBs têm costuras
// diferentes. A roupa do primeiro quadro é a mesma camiseta com ombros mais largos.
function pack(read, calibration) {
  const first=read('leo'), last=read('ana');
  const fade=(a,b,x)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)};
  function colorUV(v,m){
    const x=v[0]*4500,y=450+((m?1.6:1.465)-v[1])*4500,z=v[2]*1000;
    if(y>=900||y<0||z<70)return [.25,.5,0];
    const rows=calibration[m?'leo':'ana'], j=rows.findIndex(r=>r[0]>y), a=rows[j-1], b=rows[j], t=(y-a[0])/(b[0]-a[0]);
    const [,h,c,r]=a.map((v,i)=>v+(b[i]-v)*t);
    const u=c+x*(r+((m ? 0.84:.86)-r)*fade(120,296,Math.abs(x)));
    const eye=Math.hypot((Math.abs(x)-(m?141:128))/81,(y-(m?369:362))/35);
    return [u/1774,h/887,fade(m?85:80,m?135:120,z)*fade(.85,1.25,eye)*fade(80,168,h)*(1-fade(207,275,Math.abs(u-c)))*(1-fade(m?795:723,m?844:809,h))];
  }
  const textures=[],parts=[];
  for(const name of ['body','lips','eyes','iris','shirt','eyelashes','hair_long']){
    const m=first.mesh(name),f=last.mesh(name);
    const uvKey=(mesh,i)=>mesh.uv[i*2]+','+mesh.uv[i*2+1];
    const lookup=new Map();
    for(let i=0;i<m.v.length/3;i++) lookup.set(uvKey(m,i),i);
    const remap=new Map(),index=[],vertices=[];
    const left=f.key('eyeBlinkLeft'),right=f.key('eyeBlinkRight');
    const get=(arr,i)=>Array.from(arr.subarray(i*3,i*3+3));
    for(let k=0;k<f.index.length;k+=3){
        const tri=f.index.subarray(k,k+3);
        if(tri.every(i=>f.v[i*3+1]<1.18||Math.abs(f.v[3*i])>.32)) continue;
        for(const i of tri){
          if(!remap.has(i)){
            const j=name==='shirt'?i:lookup.get(uvKey(f,i));
            if(j==null)throw Error(name+' missing UV '+i);
            const end=get(f.v,i), begin=name==='shirt'?[end[0]*1.12,end[1]+.139,end[2]*1.05]:get(m.v,j);
            const n0=get(name==='shirt'?f.normal:m.normal,j),n1=get(f.normal,i);
            const skin=name==='body'||name==='lips',uv0=skin?colorUV(begin,true):[0,0,0],uv1=skin?colorUV(end,false):[0,0,0];
            begin[1]-=.133;
            if(name==='hair_long'){
                const t=fade(0,.16,1.53-begin[1]);
                if(begin[1]<1.53)begin[1]=1.53+(begin[1]-1.53)*.22;
                begin[0]*=.97-t*.48;
                begin[2]=begin[2]*(1-t)-.018*t;
                end[0]+=.006*Math.sin(end[1]*37+end[2]*16)*fade(0,.22,1.54-end[1]);
            }
            const blink=left?get(left,i).map((x,k)=>x+right[3*i+k]):[0,0,0];
            remap.set(i,remap.size);
            vertices.push(...begin,...end,...n0,...n1,...f.uv.subarray(2*i,2*i+2),...uv0,...uv1,...blink);
          }
          index.push(remap.get(i));
        }
    }
    if(!vertices.every(Number.isFinite)||vertices.length!==23*remap.size)throw Error('Invalid buffer '+name);
    if(!textures.includes(f.texture))textures.push(f.texture);
    const encode=arr=>Buffer.from(arr.buffer).toString('base64');
    parts.push({name,tex:textures.indexOf(f.texture),v:encode(Float32Array.from(vertices)),idx:encode(Uint16Array.from(index))});
  }
  return {textures,parts}
};

const projection = readFileSync('src/portrait.js','utf8');
const match = projection.match(/const calibration = (\{[\s\S]*?\});/);
if (!match) throw new Error('Confira a calibração de src/portrait.js');
const calibration = JSON.parse(match[1].replace(/(ana|leo):/g,'"$1":').replace(/(^|\s)\./g,(_,space)=>space+'0.'));
const data = pack(readGLB,calibration);
data.skin = load('assets/faces.png');
const path = 'Transformacao.html';
const html = readFileSync(path,'utf8');
const start = '<script id="assets" type="application/json">';
const first = html.indexOf(start);
const end = html.indexOf('</script>',first);
if (first < 0 || end < 0) throw new Error('Bloco de dados não encontrado');
writeFileSync(path,html.slice(0,first+start.length)+JSON.stringify(data)+html.slice(end));
