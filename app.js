'use strict';
const $ = s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const root=document.documentElement;
const device=matchMedia('(prefers-color-scheme: dark)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const gallery=$('#gallery'), canvas=$('#waves'), ctx=canvas.getContext('2d');

// App previews: sample screens in the current colours.
const screens={
 Breathe:[['Today',8,'Daily breathing and meditation activity'],['Breathing',10,'Breathing timer with three duration options'],['Meditation',11,'Guided meditation and audio controls']],
 Routine:[['Habits',4,'Daily habits and streaks'],['Details',5,'Habit details and monthly calendar'],['Stats',6,'Monthly habit statistics']],
 Gym:[['Today',0,'Weekly training plan and next workout'],['History',1,'Workout history with sets and personal records'],['Progress',2,'Run and strength progress over twelve weeks']]
};
let selectedApp, selectedFrame=0;
function showFrame(index){
 selectedFrame=index;
 const [name,n,description]=screens[selectedApp][index];
 const offset=(root.classList.contains('light')?24:0)+(root.dataset.accent==='funky'?12:0);
 $('#frame').src='assets/frame-'+(n+offset)+'.png';
 $('#frame').alt=selectedApp+', '+name+' screen. '+description+'. Sample screen.';
 $$('.slides button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
}
$$('[data-app]').forEach(button=>button.onclick=()=>{
 selectedApp=button.dataset.app;
 $('#galleryTitle').textContent=selectedApp+' preview';
 $('.slides').replaceChildren(...screens[selectedApp].map(([label],i)=>{
  const b=document.createElement('button');b.textContent=label;b.onclick=()=>showFrame(i);return b;
 }));
 showFrame(0);gallery.showModal();
});
gallery.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 showFrame((selectedFrame+(e.key==='ArrowRight'?1:2))%3);
 $('.slides button[aria-pressed=true]').focus();
};
let touch;
$('#frame').ontouchstart=e=>touch=e.touches[0].clientX;
$('#frame').ontouchend=e=>{const delta=e.changedTouches[0].clientX-touch;if(Math.abs(delta)>48)showFrame((selectedFrame+(delta<0?1:2))%3)};
gallery.querySelector('.close').onclick=()=>gallery.close();
gallery.onclick=e=>{if(e.target===gallery){const r=gallery.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)gallery.close()}};

// Menus
function hideMenus(){
 $$('.tools button').forEach(b=>{b.setAttribute('aria-expanded','false');document.getElementById(b.getAttribute('aria-controls')).hidden=true});
}
$$('.tools button').forEach(b=>b.onclick=()=>{
 const panel=document.getElementById(b.getAttribute('aria-controls')), reveal=panel.hidden;
 hideMenus();panel.hidden=!reveal;b.setAttribute('aria-expanded',String(reveal));
});
document.addEventListener('click',e=>{if(!e.target.closest('.tools,#prefs'))hideMenus();if(e.target.closest('#mobile a'))hideMenus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const active=$('.tools [aria-expanded=true]');if(active){hideMenus();active.focus()}}});

// Appearance: one setting shared with the Stedel apps ('stedel.appearance').
// First visit: Light with Funky colours. Dark, or Device (follows the phone), can be picked later.
const KEY='stedel.appearance';
function theme(){
 const light=root.dataset.mode==='light'||(root.dataset.mode==='system'&&!device.matches);
 root.classList.toggle('light',light);
 $('meta[name=theme-color]').content=light?'#FFFFFF':'#0A0E15';
 $('.appearance use').setAttribute('href',light?'#moon':'#sun');
 $$('#prefs [data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===root.dataset.mode)));
 $('#funky').setAttribute('aria-checked',String(root.dataset.accent==='funky'));
 if(gallery.open)showFrame(selectedFrame);
 renderArt();
}
function choose(mode,funky){
 root.dataset.mode=mode;root.dataset.accent=funky?'funky':'classic';
 try{localStorage.setItem(KEY,JSON.stringify({mode,funky}))}catch{}
 theme();
}
addEventListener('storage',e=>{
 if(e.key!==KEY)return;
 try{const s=JSON.parse(e.newValue||'null');if(s&&['light','dark','system'].includes(s.mode)){root.dataset.mode=s.mode;root.dataset.accent=s.funky===false?'classic':'funky';theme()}}catch{}
});
device.onchange=theme;
$$('#prefs [data-mode]').forEach(b=>b.onclick=()=>choose(b.dataset.mode,root.dataset.accent==='funky'));
$('#funky').onclick=()=>choose(root.dataset.mode,root.dataset.accent!=='funky');

// FAQ: a link like stedel.app/#backup opens that answer.
function openFromHash(){
 const d=location.hash&&document.getElementById(location.hash.slice(1));
 if(d&&d.tagName==='DETAILS'){d.open=true;d.scrollIntoView({block:'start'})}
}
addEventListener('hashchange',openFromHash);

// The hero is a continuous 10-second breathing demonstration. Only the inner ring sets the pace.
const art=$('.art'), motion=$('.motion'), tau=Math.PI*2;
let paused=reduced.matches, progress=0,last=0,visible=true;
let shapes=[];
for(let j=0;j<=240;j++){
 const t=tau*j/240;
 shapes.push([Math.cos(t),Math.sin(t),Math.sin(3*t-.7),Math.cos(3*t-.7),Math.sin(2*t+1.6),Math.cos(2*t+1.6)]);
}
function renderArt(){
 const t=progress/10000*tau;
 const scale=reduced.matches?1:.93-.07*Math.cos(t);
 art.style.setProperty('--scale',scale);
 const inhale=progress%10000<5000, sec=5-Math.floor((progress%5000)/1000);
 const cue=paused?'5s in · 5s out':inhale?'Breathe in':'Breathe out';
 const count=paused?'Paused':sec+(sec===1?' second':' seconds');
 if($('#phase').textContent!==cue)$('#phase').textContent=cue;
 if($('#seconds').textContent!==count)$('#seconds').textContent=count;
 const funky=root.dataset.accent==='funky';
 const grad=ctx.createLinearGradient(-280,-280,280,280);
 grad.addColorStop(0,'#ff2164');grad.addColorStop(.5,'#fb3dff');grad.addColorStop(1,'#9b23ea');
 ctx.clearRect(-500,-500,1000,1000);
 ctx.strokeStyle=funky?grad:root.classList.contains('light')?'#4e576a':'#bfc6d4';
 ctx.lineWidth=1.35;
 for(let i=0;i<42;i++){
  const u=i/41, a=t*.5+u*3.2,b=t*.25-u*2.7;
  const p=Math.cos(a)*53,q=Math.sin(a)*53,r=Math.cos(b)*25,s=Math.sin(b)*25;
  ctx.globalAlpha=(funky?.48:.23)*(1-u*.68);
  ctx.beginPath();
  for(const [x,y,j,k,v,w] of shapes){
   const radius=317*scale+12+u*69+(j*p+k*q+v*r+w*s)*(.48+u*.58);
   ctx.lineTo(x*radius,y*radius);
  }
  ctx.closePath();ctx.stroke();
 }
}
ctx.translate(500,500);
function motionLabel(){
 const label=(paused?'Play':'Pause')+' breathing preview';
 motion.title=label;motion.setAttribute('aria-label',label);
 motion.querySelector('use').setAttribute('href',paused?'#play':'#pause');
}
motion.onclick=()=>{paused=!paused;motionLabel();renderArt()};
reduced.onchange=()=>{paused=reduced.matches;motionLabel();renderArt()};
theme();motionLabel();openFromHash();
new IntersectionObserver(entries=>visible=entries[0].isIntersecting).observe(art);
function animate(now){
 if(!paused&&visible&&!gallery.open&&!document.hidden){progress+=Math.min(80,now-last);renderArt()}
 last=now;
}
setInterval(()=>animate(performance.now()),1000/30);
