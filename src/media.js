import roomA from '../assets/renders/ana-room.webp';
import roomL from '../assets/renders/leo-room.webp';
import mirrorA from '../assets/renders/ana-mirror.webp';
import mirrorL from '../assets/renders/leo-mirror.webp';
import salonA from '../assets/renders/ana-salon.webp';
import salonL from '../assets/renders/leo-salon.webp';
import fashionA from '../assets/renders/ana-fashion.webp';
import fashionL from '../assets/renders/leo-fashion.webp';
import recorder from '../assets/renders/recorder.webp';
import film from '../assets/renders/recorder.webm';
import catalog from 'switch:genesis9';
export { catalog };

const sheets = {
  'ana-fashion':fashionA, 'leo-fashion':fashionL,
  'ana-room':roomA, 'leo-room':roomL,
  'ana-mirror':mirrorA, 'leo-mirror':mirrorL,
  'ana-salon':salonA, 'leo-salon':salonL, recorder
};
const videos = { recorder:film };

export async function prepareMedia(render) {
  const image = new Image();
  image.src = catalog[render.sheet]?.image ?? sheets[render.sheet];
  await image.decode();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let x = 0, y = 0, w = image.naturalWidth, h = image.naturalHeight;
  if (render.tile != null) {
    // Quatro cores em uma grade 2 × 2. Descarte os pixels da divisória.
    const cell = w / 2;
    const inset = 3;
    const side = cell - 2 * inset;
    w = h = Math.round(side * render.zoom);
    x = Math.round((render.tile % 2) * cell + (cell - w) / 2);
    y = Math.round(Math.floor(render.tile / 2) * cell + inset + side * render.top);
  }
  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(image,x,y,w,h,0,0,w,h);

  let video;
  function motion(reduced) {
    if (!render.video) return;
    if (reduced) {
      video?.pause();
      video?.remove();
      return;
    }
    if (!video) {
      video = document.createElement('video');
      video.loop = video.muted = video.playsInline = true;
      video.src = catalog[render.video]?.video ?? videos[render.video];
      video.setAttribute('aria-hidden','true');
    }
    const clip = video;
    // O cartaz fica visível até a primeira reprodução, inclusive sem codec.
    clip.play().then(() => {
      if (video === clip && !clip.paused && canvas.isConnected) canvas.after(clip);
    }).catch(() => clip.remove());
  }
  function dispose() {
    motion(true);
    video = null;
    delete canvas.parentElement?.dataset.media;
    canvas.remove();
  }
  return { canvas, motion, dispose, frame:() => video?.isConnected ? video : canvas };
}

export function captureMedia(media) {
  const {canvas} = media;
  const host = canvas.parentElement;
  const width = canvas.width, height = canvas.height;
  const ratio = host.clientWidth / host.clientHeight;
  const out = document.createElement('canvas');
  // Mesmo recorte central de object-fit: cover.
  out.width = Math.round(Math.min(width,height*ratio));
  out.height = Math.round(Math.min(height,width/ratio));
  const ctx = out.getContext('2d');
  if (host.dataset.location === 'bedroom_mirror') {
    ctx.translate(out.width,0);
    ctx.scale(-1,1);
  }
  ctx.drawImage(media.frame(),(out.width-width)/2,(out.height-height)/2,width,height);
  return out;
}
