import preview from '../Transformacao.html';
import leo from '../docs/leo.png';
import dawn from '../docs/ana.png';
import {character} from './state.js';

Macro.add('acordar',{handler(){
  const v=State.variables;
  const {name,age,clothes}=v.character;
  v.character={...character('ana'),name,age,clothes:{...clothes}};
}});

function race(canvas,replay) {
  // Pista original desenhada em pixels na tela da sala.
  canvas.width=canvas.height=360;
  const ctx=canvas.getContext('2d');
  const rect=(x,y,w,h,c)=>{
    ctx.fillStyle=c;
    ctx.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h));
  };
  const sky=ctx.createLinearGradient(0,0,0,188);
  sky.addColorStop(0,'#100c30');
  sky.addColorStop(.55,'#814071');
  sky.addColorStop(1,'#fa7c66');
  rect(0,0,360,360,sky);
  let seed=93;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<96;i++) rect(rand()*360,rand()*132,1,1,'#fff0c9');
  for(let y=-51;y<51;y++){
    const w=Math.sqrt(51*51-y*y);
    if(y<0 || y%7<5)rect(180-w,132+y,w*2,1,'#ffce80');
  }
  for(const s of [-1,1]){
    for(let x=0;x<170;x+=10){
      const h=(170-x)*(.12+.55*rand())+9;
      const left=s<0?x:350-x;
      rect(left,188-h,11,h,'#221939');
      for(let y=185;y>192-h;y-=5)for(let j=1;j<10;j+=3)
        if(rand()<.38)rect(left+j,y,1,2,rand()<.5?'#ffaf83':'#56d5dc');
    }
  }
  rect(0,188,360,172,'#16172e');
  for(let y=0;y<172;y++){
    const center=180+24*Math.sin(y/48),width=1.37*y;
    rect(center-width,y+188,2*width,1,'#372c45');
    for(const s of [-1,1]){
      rect(center+s*width,188+y,1+y*.12,1,Math.sqrt(y)%2>1?'#f25368':'#fff5d3');
      if(Math.sqrt(y)%2<1)rect(center+s*.36*width,188+y,1+y*.04,1,'#c4a6a4');
    }
  }
  function car(x,y,scale,paint){
    const r=(i,j,w,h,c)=>rect(x+i*scale,y+j*scale,w*scale,h*scale,c);
    r(-21,0,42,4,'#100e23');
    for(const side of [-18,12])r(side,-8,6,10,'#101122');
    r(-13,-15,26,9,paint); r(-11,-14,22,6,'#191e3c');
    r(-19,-10,38,9,paint); r(-17,-8,34,6,'#28142e');
    for(const side of [-16,6])r(side,-7,10,3,'#ff5369');
    r(-4,-5,8,3,'#ffe5bf');
  }
  if(!replay)car(223,230,1.12,'#ff9551');
  car(149,294,3,replay?'#ea8249':'#39cbd9');
  ctx.textAlign='center';
  ctx.font='bold 17px monospace';
  ctx.fillStyle='#fff0d6';
  ctx.fillText(replay?'REPLAY   /   03:17':'LÉO      ×      RYAN',180,47);
  ctx.fillStyle='#a0ffec';
  ctx.fillText(replay?'PILOTO 03':'ÚLTIMA VOLTA',180,331);
}

function mirror(host) {
  const frame=document.createElement('iframe');
  frame.title='Transformação de Léo em 3D';
  // Os controles de gravação e câmera continuam na versão independente.
  const compact=`<style>
    header,article>p,article>small,h1,figcaption,details,#restart,#record,#download{display:none}
    body{background:transparent}
    main{display:block;width:100%;margin:0;padding:8px;min-height:0}
    figure{width:min(100%,calc(100vh - 145px));margin:auto}
    article{width:100%}
    .timeline{margin:12px 0 0}input{margin:0;height:26px}
    .buttons{margin-top:0}button{padding:9px}
    #status{min-height:0;margin:2px 0}
  </style>`;
  frame.srcdoc=preview.replace('</style>','</style>'+compact);
  frame.onload=()=>{
    const doc=frame.contentDocument;
    if(!doc) return;
    const message=doc.getElementById('status');
    if(!message) return;
    const fallback=()=>{
      if(doc.getElementById('play').disabled && message.textContent.startsWith('Não foi possível')){
        const image=new Image();
        image.src=dawn;
        image.alt='O reflexo de Léo na manhã seguinte';
        const btn=document.createElement('button');
        btn.textContent='Ver antes';
        btn.onclick=()=>{
          const old=btn.textContent==='Ver antes';
          image.src=old?leo:dawn;
          image.alt=old?'Léo à noite':'Léo pela manhã';
          btn.textContent=old?'Ver depois':'Ver antes';
        };
        host.replaceChildren(image,btn);
      }
    };
    new MutationObserver(fallback).observe(message,{childList:true,subtree:true});
    fallback();
  };
  host.append(frame);
}

Macro.add('plano',{handler(){
  const shot=this.args[0];
  const host=document.createElement('div');
  host.className='chapter-shot '+shot;
  if(shot==='espelho') mirror(host);
  else if(shot==='corrida'||shot==='registro'){
    const screen=document.createElement('canvas');
    screen.setAttribute('role','img');
    screen.setAttribute('aria-label',shot==='registro'?'Replay de um terceiro piloto às 03h17':'Léo e Ryan na última volta da corrida');
    race(screen,shot==='registro');
    host.append(screen);
  }else if(shot==='sono'||shot==='despertar'){
    host.innerHTML=shot==='sono'?'<span>03:17</span><label>Controle conectado</label>':'<span>07:12</span><label>Alarme · sábado</label>';
  }else{
    const image=new Image();
    image.alt=shot==='noite'?'Léo antes de dormir':'Léo depois da transformação';
    image.src=shot==='noite'?leo:dawn;
    host.append(image);
  }
  this.output.append(host);
}});
