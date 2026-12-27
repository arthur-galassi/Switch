import './prologue.js';
import { character, direction, apply, hairColors, wardrobe } from './state.js';
import { show, leave, capture } from './stage.js';
import { genesisJob } from './renders.js';

Config.passages.nobr = true;
Config.saves.slots = 6;
Config.history.maxStates = 60;
UIBar.destroy();
setup.captureScene = capture;
setup.genesisJob = () => genesisJob(State.variables.character,State.variables.scene);

Object.assign(l10nStrings, {
  savesTitle:'Partidas', savesEmptySlot:'Espaço livre', savesLabelSlot:'Espaço',
  savesLabelSave:'Salvar', savesLabelLoad:'Carregar', savesLabelDelete:'Excluir',
  savesLabelExport:'Exportar', savesLabelImport:'Importar', savesLabelClear:'Apagar tudo',
  restartTitle:'Recomeçar', restartPrompt:'Voltar ao início e perder o progresso não salvo?',
  cancel:'Cancelar', ok:'Confirmar', close:'Fechar'
});

const header = document.createElement('header');
header.id = 'mast';
header.innerHTML = `
  <div class="brand"><svg width="36" height="28" viewBox="0 0 36 28" aria-hidden="true">
    <path fill="currentColor" d="M0 26 14 2h8L8 26zm14 0L28 2h8L22 26z"/>
  </svg>Switch</div>
  <nav aria-label="Partida">
    <button id="previous" aria-label="Voltar" title="Voltar"><svg viewBox="0 0 24 24"><path d="m9 5-7 7 7 7M2 12h13a6 6 0 0 1 6 6"/></svg><span>Voltar</span></button>
    <button id="slots" aria-label="Partidas" title="Salvar ou carregar"><svg viewBox="0 0 24 24"><path d="M5 3h14v18l-7-5-7 5z"/></svg><span>Partidas</span></button>
    <button id="restart" aria-label="Recomeçar" title="Recomeçar"><svg viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 0 3-6L4 8m0-6v6h6"/></svg></button>
  </nav>`;
header.querySelector('#previous').onclick = () => Engine.backward();
header.querySelector('#slots').onclick = () => UI.saves();
header.querySelector('#restart').onclick = () => UI.restart();
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && Dialog.isOpen()) Dialog.close();
});

Macro.add('protagonist', {handler() {
  const v = State.variables;
  v.character = character(this.args[0]);
  v.scene = direction('bedroom');
  v.day = 1;
}});
Macro.add('reflection', {handler() {
  const c = State.variables.character;
  this.output.append('Cabelo ' + hairColors[c.hair.color][1] + (c.hair.style === 'long' ? ' comprido' : ' curto'));
}});

Macro.add('outfit', {handler() {
  const clothes = State.variables.character.clothes;
  const [top,bottom,shoes] = Object.keys(wardrobe).map(k => wardrobe[k][clothes[k]][2]);
  this.output.append(top + ', ' + bottom + ' e ' + shoes);
}});

let visible, host, refreshQueued;
function refresh() {
  const v = State.variables;
  if (host && host.isConnected && visible) show(host,v.character,{...v.scene});
}

for (const action of ['scene','render','camera','pose','animation','expression','showCharacter',
  'setHairColor','setEyeColor','setMakeup','setHairStyle','changeHairLength','wear','changeBody','setBody','surgery']) {
  Macro.add(action, {handler() {
    const v = State.variables;
    try {
      if (action !== 'showCharacter') apply(v,action,...this.args);
      if (action === 'scene' || action === 'showCharacter') visible = true;
      // Agrupa alterações de uma mesma macro <<timed>> antes do próximo quadro.
      if (host && !refreshQueued) {
        refreshQueued = true;
        queueMicrotask(() => { refreshQueued = false; refresh(); });
      }
    } catch (e) { return this.error(e.message); }
  }});
}

$(document).on(':passageinit', () => {
  // Partidas da primeira versão começavam diretamente na cabine.
  const v = State.variables;
  v.character ??= character('ana');
  v.scene ??= direction('cabin');
  v.day ??= 1;
  leave();
  host = null;
  visible = false;
}).on(':passagedisplay', () => {
  if (!header.isConnected) document.body.prepend(header);
  header.querySelector('#previous').disabled = State.length <= 1;
  const cover = State.passage === 'Início';
  document.body.classList.toggle('cover',cover);
  if (visible) {
    host = document.createElement('div');
    host.className = 'stage';
    host.setAttribute('role','img');
    host.innerHTML = '<span class="status">Preparando cena…</span>';
    document.querySelector("#passages .passage:last-child").prepend(host);
    refresh();
  }
});
