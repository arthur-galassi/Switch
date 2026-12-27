// Empacota o capítulo independente com o mesmo SugarCube 2.30 e as mesmas
// fontes já incorporados à distribuição. Execute na raiz com Node 24.
import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path,'utf8');
const png = path => 'data:image/png;base64,' + readFileSync(path).toString('base64');
const shell = read('Switch.html');
const name = 'Switch · Até amanhã';
const uuid = 'A984972D-3499-4879-A871-F31BCE49382E';
const prefix = shell.indexOf('<!-- UUID://');
const engine = shell.indexOf('<script id="script-sugarcube"');
if(prefix<0 || engine<0) throw Error('Formato SugarCube não encontrado');

const sources = read('Prologo.twee').trim()
  .replace(/<<if !setup\.apenasPrologo>>.*?<<\/if>>/g,'');
const passages = sources.split(/^:: /m).filter(Boolean).map(block=>{
  const [header,...lines] = block.split('\n');
  const title = header.split(' {')[0];
  const position = JSON.parse(header.slice(title.length)).position;
  return {title,position,body:lines.join('\n').trim()};
});
if(passages[0].title !== 'Até amanhã') throw Error('Abertura inválida');
const names = new Set(passages.map(p=>p.title));
const escape = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');
const nodes = passages.map(({title,position,body},i)=>{
  for(const [,destination,link] of body.matchAll(/\[\[.*?->([^\]]+)\]\]|<<link "[^"]+" "([^"]+)">>/g)){
    const target=destination||link;
    if(target && !names.has(target))throw Error('Passagem ausente: '+target);
  }
  return '<tw-passagedata pid="'+(i+1)+'" name="'+escape(title)+'" tags="" position="'+position+'" size="100,100">'+escape(body)+'</tw-passagedata>';
}).join('');

const style = read('src/style.css');
const fonts = shell.match(/@font-face\{[^}]+\}/g).filter(rule=>rule.includes('data:font/woff2')).join('');
const css = fonts + style.slice(style.indexOf(':root'),style.indexOf('body.cover {'))
  + style.slice(style.indexOf('#mast,'),style.indexOf('.stage {'))
  + style.slice(style.indexOf('#ui-dialog {'),style.indexOf('/* As folhas'))
  + style.slice(style.indexOf('.chapter-shot{'));

const state = read('src/state.js').replace(/^export /gm,'');
const story = read('src/story.js');
const header = story.slice(story.indexOf('Config.passages.nobr'),story.indexOf("Macro.add('reflection'"))
  .replace(/^setup\.(captureScene|genesisJob).*$/gm,'');
const prologue = read('src/prologue.js').replace(/^import .*$/gm,'');
const script = [
  '(()=>{',
  state,header,
  'Macro.add("wear",{handler(){apply(State.variables,"wear",...this.args)}});',
  '$(document).on(":passagedisplay",()=>{if(!header.isConnected)document.body.prepend(header);header.querySelector("#previous").disabled=State.length<=1});',
  'const preview='+JSON.stringify(read('Transformacao.html'))+';',
  'const leo='+JSON.stringify(png('docs/leo.png'))+';',
  'const dawn='+JSON.stringify(png('docs/ana.png'))+';',
  prologue,
  '})();'
].join('\n').replace(/<\/script/gi,'<\\/script');
new Function(script);
const output = shell.slice(0,prefix).replace('<title>Switch</title>','<title>'+name+'</title>')
  + '<!-- UUID://'+uuid+'// --><tw-storydata name="'+name+'" startnode="1" creator="Switch" creator-version="1" ifid="'+uuid+'" zoom="1" format="SugarCube" format-version="2.30.0" options="" hidden>'
  + '<style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css">'+css+'</style>'
  + '<script role="script" id="twine-user-script" type="text/twine-javascript">'+script+'</script>'
  + nodes+'</tw-storydata>\n'+shell.slice(engine);
writeFileSync('Ate-amanha.html',output);
