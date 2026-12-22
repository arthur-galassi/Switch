import { Float32BufferAttribute, TextureLoader, SRGBColorSpace, MathUtils, ShaderChunk } from 'three';
import portraits from '../assets/faces.png';

// Projeção na pose de repouso, em milímetros. Cada linha contém altura na
// projeção ortográfica de calibração (900 px, 20 cm), altura e centro na
// textura de pele e escala horizontal. Os olhos têm geometria independente.
const calibration = {
  ana: [
    [0, 37, 447, .9], [197, 187, 446, .93], [302, 290, 447, .94],
    [361, 377, 448, .98], [427, 439, 449, .98], [526, 540, 455, .93],
    [567, 576, 456, .99], [638, 658, 455, 1.1], [695, 715, 454, 1.05],
    [810, 824, 452, .89], [900, 860, 452, .8]
  ],
  leo: [
    [0, 15, 1335, .83], [186, 149, 1335, .85], [318, 292, 1334, .86],
    [368, 353, 1335, .92], [452, 421, 1337, .92], [561, 521, 1338, .87],
    [593, 547, 1338, .89], [690, 644, 1340, .99], [763, 707, 1340, .97],
    [866, 840, 1333, .86], [900, 854, 1333, .8]
  ]
};

const smooth = MathUtils.smoothstep;
function coordinates(geo, id) {
  const male = id === 'leo';
  const rows = calibration[id];
  const {position:p} = geo.attributes;
  const data = new Float32Array(p.count * 3);
  for (let i=0; i<p.count; i++) {
    const x = p.getX(i)*4500;
    const y = 450 + ((male ? 1.60 : 1.465) - p.getY(i))*4500;
    const z = p.getZ(i)*1000;
    if (y >= 900 || y < 0 || z < 70) continue;
    const j = rows.findIndex(r => r[0] > y);
    const a = rows[j-1], b=rows[j], t=(y-a[0])/(b[0]-a[0]);
    const lerp = k => MathUtils.lerp(a[k], b[k], t);
    // A largura da boca difere da do maxilar. Preserve a escala da têmpora.
    const u = lerp(2) + x*MathUtils.lerp(lerp(3), male ? .84 : .86, smooth(Math.abs(x),120,296));
    const v = lerp(1);
    const eye = Math.hypot((Math.abs(x)-(male?141:128))/81,(y-(male?369:362))/35);
    const edge = Math.abs(u-lerp(2));
    const blend = smooth(z, male?85:80, male?135:120) * smooth(eye,.85,1.25)
      * smooth(v,80,168) * (1-smooth(edge,207,275)) * (1-smooth(v,male?795:723,male?844:809));
    data.set([u/1774,v/887,blend],3*i);
  }
  geo.setAttribute('complexion', new Float32BufferAttribute(data,3));
}

let texture;
export async function portrait(root,id) {
  texture ??= new TextureLoader().loadAsync(portraits);
  const atlas = await texture;
  atlas.colorSpace = SRGBColorSpace;
  atlas.flipY = false;
  atlas.anisotropy = 2;
  const male = id === 'leo';
  for (const name of ['body','lips']) {
    const {material,geometry} = root.getObjectByName(name);
    coordinates(geometry,id);
    material.roughness = name === 'body' ? .58 : .46;
    material.customProgramCacheKey = () => 'skin-' + id;
    material.onBeforeCompile = program => {
      program.uniforms.skinDetail = { value:atlas };
      program.vertexShader = 'attribute vec3 complexion; varying vec3 vSkin;\n' +
        program.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSkin=complexion;');
      program.fragmentShader = 'uniform sampler2D skinDetail; varying vec3 vSkin;\n' +
        program.fragmentShader.replace('#include <map_fragment>', `
          vec3 base = texture2D(map,vMapUv).rgb * ${male ? 'vec3(.78,.62,.58)' : 'vec3(.84,.66,.61)'};
          vec3 detail = texture2D(skinDetail,vSkin.xy).rgb;
          diffuseColor.rgb *= mix(base,detail*1.08,vSkin.z);
        `)
        // Variações finas do relevo e da oleosidade mantêm o reflexo irregular.
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          float grain = dot(detail,vec3(.29,.55,.16))*vSkin.z;
          vec3 dx = dFdx(-vViewPosition);
          vec3 dy = dFdy(-vViewPosition);
          vec3 r1 = cross(dy,normal), r2 = cross(normal,dx);
          float det = dot(dx,r1);
          vec3 grad = sign(det)*(dFdx(grain)*r1+dFdy(grain)*r2);
          normal = normalize(normal - .00019*grad / max(abs(det),.00000001));
          roughnessFactor = clamp(roughnessFactor + (.30-grain)*.25,.40,.67);
        `)
        // Aproxima a difusão na pele, com transição mais larga no canal vermelho.
        .replace('#include <lights_physical_pars_fragment>',
          ShaderChunk.lights_physical_pars_fragment.replace(
            'vec3 irradiance = dotNL * directLight.color;',
            `vec3 wrap = vec3(.22,.085,.04);
            vec3 irradiance = saturate((dot(geometryNormal,directLight.direction)+wrap)/(1.+wrap))*directLight.color;`
          ));
    };
  }
  root.getObjectByName('eyebrows').visible = false;
  const lashes = root.getObjectByName('eyelashes').material;
  lashes.opacity = male ? .32 : .65;
  lashes.transparent = true;
  lashes.depthWrite = false;
  lashes.color.set('#472723');

  // A íris e a esclera usam o mesmo material para evitar bordas triangulares
  // na troca de cor. O brilho da córnea é independente da pigmentação.
  const iris = root.getObjectByName('iris').material;
  const whites = root.getObjectByName('eyes');
  iris.map = whites.material.map;
  whites.material = iris;
  iris.roughness = .38;
  iris.customProgramCacheKey = () => 'cornea-' + id;
  iris.onBeforeCompile = program => {
    program.vertexShader = 'varying vec2 vSocket;\n' +
      program.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vSocket = (vec2(abs(position.x),position.y) -
          ${male ? 'vec2(.031,1.618)' : 'vec2(.0285,1.485)'}) / vec2(.012,.0047);
      `);
    program.fragmentShader = 'varying vec2 vSocket;\n' +
      program.fragmentShader.replace('#include <map_fragment>', `
        vec2 p = (vMapUv - (vMapUv.x > vMapUv.y ? vec2(.706,.294) : vec2(.294,.706))) / .113;
        float r = length(p);
        vec3 texel = texture2D(map,vMapUv).rgb;
        float light = dot(texel, vec3(.28,.55,.17));
        vec3 ring = diffuse * (.10 + light * 1.5) * (.82 + .4 * p.y);
        ring *= 1.-.72*smoothstep(.71,1.,r);
        vec3 pupil = mix(vec3(.004,.003,.002), ring, smoothstep(.31,.385,r));
        vec3 sclera = mix(texel,vec3(.50,.46,.44),.53);
        float width = clamp(fwidth(r)*.65,.017,.19);
        float lid = length(vSocket*vec2(1.,.83)+vec2(0.,.19));
        float cavity = smoothstep(.45,1.19,lid);
        sclera = mix(sclera,vec3(.27,.115,.083),smoothstep(.54,1.15,abs(vSocket.x)));
        diffuseColor.rgb = mix(pupil,sclera,smoothstep(.99-width, .99+width,r));
        diffuseColor.rgb *= (1.-.54*cavity)*(.52 + .48*smoothstep(-.19,.58,p.y));
      `).replace('#include <opaque_fragment>', `
        // A janela do lado do rosto deixa um pequeno reflexo na córnea.
        vec2 q = p-vec2(.28,-.17);
        vec2 d = abs(q)-vec2(.106,.119);
        float windowLight = 1.-smoothstep(-.02,.03+width*.4, max(d.x,d.y));
        float shine = windowLight * (.55 + .32*smoothstep(.006,.02,abs(q.x)));
        shine += .52*exp(-140.*dot(p+vec2(.23,.24),p+vec2(.23,.24)));
        outgoingLight = outgoingLight * .9 + vec3(.89,.93,1.)*shine*(1.-cavity)*(1.-.82*smoothstep(.13,.48,fwidth(r)));
        #include <opaque_fragment>
      `);
  };
}
