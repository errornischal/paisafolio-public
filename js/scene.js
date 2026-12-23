// The landscape behind Home, the lock, sign-in and the welcome. Any .scene element is filled.
const RIDGES=
  {far:{sil:'M-20 232l7 -3 6 -6 6 -3 6 -3 6 -4 6 -2 4 -1 7 -2 9 -3 6 -1 7 -1 4 0 6 1 3 -6 6 -6 5 -4 2 -5 8 -5 6 -8 6 -3 9 -6 6 -4 5 -1 7 -5 4 -5 5 -3 5 -3 5 -8 4 3 3 3 3 6 6 3 5 0 5 5 3 1 6 3 4 2 8 3 5 1 6 4 7 -5 8 -3 7 -4 8 -2 6 -7 5 -3 5 -4 2 -3 6 -3 4 -3 4 -3 6 -4 4 8 6 5 3 4 7 5 4 3 6 2 5 4 2 4 4 5 6 6 4 4 5 3 5 2 7 5 8 2 8 -1 5 2 8 0 5 1 6 3 5 1 5 1 6 1 4 3 5 3 5 2 5 3 5 2 8 3 6 4 6 -1 4 -2 6 0 7 -2 6 -3 9 -1 8 -1 8 -1 8 -2 7 -2 5 0 7 -3 4 2 5 0 8 0 4 -3 6 -1 5 -5 4 -2 6 -4 4 -3 4 -1 7 -2 5 -2 7 -6 5 -3 3 -2 4 -5 5 -3 2 -5 3 -4 5 -4 4 -3 7 -7 4 -7 3 -6 3 -5 2 -4 1 -5 2 -6 6 -7 5 -6 4 -5 7 -4 6 -2 2 -5 2 -5 1 -8 4 -4 0 -5 0 -5 1 6 0 5 2 -4 6 5 5 -7 4 -6 3 -5 3 6 4 4 2 4 3 5 2 7 3 8 3 8 2 5 0 4 5 7 4 5 4 5 3 2 5 2 4 5 3 6 3 3 4 5 2 4 6 6 3 4 6 8 6 6 5 4 3 2 6 4 5 3 5 0 4 1 7 2 6 1 5 0 9 0 7 2 5 -1 6 0 5 0 5 2 8 1 4 -3 6 -3 8 -2 6 -8 6 -4 5 -4 6 -3 7 -2 5 -6 3 -4 3 -5 5 -3 6 -5 6 5 4 4 6 4 6 0 5 -1 5 4 5 3 3 7 7 -2 5 -2 5 -4 7 -3 5 -3 3 -3 5 -4 2 -2 3 -5 6 -3 4 -2 3 -4 3 -5 2 -6 4 4 4 5 6 5 4 3 3 4 3 5 2 4 3 4 5 3 6 5 7 5 7 4 7 5 7 2 7 -2 6 1 9 1 7 -2 6 -4 6 -6 6 -2 4 -2 4 -1 5 -3 7 3 5 4 3 3 2 3 5 3 3 6 3 3 3 3 6 3 2 6 3 4 5 6 4 3 4 3 5 3V320H-20Z',lit:'M142 132l4 3 3 3 3 6 6 3 5 0 5 5 3 1 6 3 4 2 8 3 -7 -2 -6 6 -6 6 -1 7 -2 7 -5 1 -6 1 -3 5 -7 6 -2 -4 -2 -5 -1 -6 -3 -7 0 -6 3 -8 1 -5 2 -5 -1 -5 -1 -5 -1 -4 1 -6ZM268 122l4 8 6 5 3 4 7 5 4 3 6 2 5 4 2 4 4 5 6 6 4 4 5 3 -4 -3 -4 -4 -4 4 -4 0 -7 -3 -5 4 -7 2 -2 4 -6 2 -7 1 0 -6 1 -5 -3 -8 0 -5 1 -5 -2 -7 0 -7 2 -4 -4 -5 -1 -8ZM691 36l3 6 4 4 2 4 3 5 2 7 3 8 3 8 2 5 0 4 5 7 4 5 4 5 3 2 5 2 4 5 3 6 3 3 4 5 2 4 6 6 3 4 6 8 6 6 5 4 3 2 6 4 -4 -6 -4 -3 -5 -3 -8 -3 -8 -1 -4 -4 -5 -3 -6 2 -5 -2 -6 2 -7 0 -7 1 -7 7 -4 5 -4 3 -1 -8 -2 -5 0 -8 1 -7 2 -10 1 -12 1 -7 -1 -10 0 -6 -2 -6 -1 -8 -3 -12 0 -6 -2 -6 -1 -7 -2 -6ZM932 124l6 5 4 4 6 4 6 0 5 -1 5 4 -5 3 -5 -2 -4 6 -6 6 5 7 -5 -1 -5 0 -5 5 0 -5 3 -6 -1 -9 -2 -7 -3 -5 1 -8ZM1032 102l4 4 4 5 6 5 4 3 3 4 3 5 2 4 3 4 5 3 6 5 7 5 7 4 -5 -4 -8 2 -6 2 -3 -5 -8 1 -6 0 -4 0 -5 3 0 5 -3 5 0 -5 -2 -4 -2 -5 -2 -5 -2 -6 -2 -6 1 -6 4 -5 2 -5 -2 -6 -1 -7ZM1160 140l7 3 5 4 3 3 2 3 5 3 3 6 3 3 3 3 6 3 2 6 3 4 -7 -2 1 -6 -6 0 -5 0 -5 2 -2 6 -7 2 -7 -5 -2 -4 -1 -6 2 -5 2 -4 -2 -5 1 -5 -3 -4 -1 -5Z',rib:'M688 41l3 -5 3 6 -5 4 -4 5 -1 4 -1 5 4 5 0 9 3 6 -2 6 -5 4 -4 2 -1 4 2 5 -2 -6 1 -5 1 -5 -2 -9 -1 -6 -1 -5 2 -6 5 -5 3 -7 2 -6ZM602 145l5 -4 4 -3 7 -7 4 -7 3 -6 3 -5 2 -4 1 -5 -1 4 -5 4 -3 7 -1 6 -2 6 -1 7 -3 8 -4 4 -4 6 -1 10 -3 3 -4 7 -4 9 -6 7 -2 7 -1 6 3 -4 0 -5 2 -4 1 -5 2 -6 -2 -8 -1 -5 3 -4 2 -5 2 -4 2 -4 2 -6ZM215 158l7 -4 -5 4 3 5 -1 7 -5 5 -5 7 -1 5 -3 4 1 5 2 5 -3 7 0 -4 2 -5 0 -8 -1 -8 -2 -6 2 -4 3 -4 5 -5 1 -6ZM416 205l8 3 6 4 6 -1 4 -2 6 0 7 -2 -1 4 -3 5 -4 5 -7 -3 -5 4 -5 4 -4 5 -5 4 -3 7 -8 3 2 -4 -1 -6 2 -6 3 -2 3 -6 0 -6 2 -6 -3 -4ZM880 168l6 -8 6 -4 5 -4 6 -3 7 -2 -1 6 -3 3 -5 1 -5 2 -4 3 -3 6 3 8 1 5 -1 5 -2 3 -3 4 -6 6 -5 2 -6 4 0 7 2 -4 3 -4 2 -7 5 -4 2 -7 -5 -7 -1 -6 2 -5Z'},
  mid:{sil:'M-20 262l11 -3 9 -3 9 -5 5 -3 9 -1 6 -3 11 -3 6 -3 6 -1 6 -3 7 -2 4 -1 6 -1 3 1 6 1 6 0 5 1 5 0 6 3 4 -1 8 4 6 2 5 1 5 0 7 2 8 1 8 2 11 0 6 1 4 -1 7 4 5 1 6 -3 4 -3 6 -3 5 -2 6 -1 7 0 5 -3 8 -2 8 -3 5 -3 9 -3 9 -3 6 -4 10 -4 7 -2 9 -3 8 0 7 2 5 1 8 1 9 2 10 4 7 3 5 3 6 2 8 3 5 4 6 3 11 4 11 4 6 2 8 2 7 -1 6 -1 8 0 13 2 6 0 8 -1 12 -2 10 -1 10 -2 8 0 5 -2 7 -1 5 -3 7 -4 8 -2 6 1 7 3 8 1 6 2 4 1 5 3 9 1 7 1 7 2 5 1 4 2 8 1 11 4 7 1 6 2 6 -2 8 -3 4 -2 7 -3 9 -2 6 1 6 -3 7 -1 8 -1 11 -3 6 -1 7 -1 14 -4 12 -4 8 -4 11 -3 5 2 5 2 6 3 5 2 6 2 4 1 10 2 6 1 6 1 7 1 9 2 10 2 8 1 8 1 9 3 6 2 5 -3 3 -2 5 -3 6 -1 7 -4 6 -3 8 -2 6 -2 13 -3 9 -2 5 -2 7 -4 10 -4 9 -3 11 -2 10 -4 6 2 10 2 9 3 6 4 9 0 5 2 8 2 13 2 7 4 5 1 6 3 7 5 7 4 7 2 5 0 7 0 4 0 5 -1 7 0 6 0 7 -2 4 0 7 -2 6 -1 10 -2 13 -3 8 -3 4 0 7 -3 8 -3 7 -4V320H-20Z',lit:'M300 210l8 0 7 2 5 1 8 1 9 2 10 4 7 3 5 3 6 2 -3 8 -7 2 -5 0 -4 -4 -9 0 -5 1 -3 3 -2 4 -4 6 -6 2 -4 -3 -5 2 -4 1 -6 -6 2 -5 -1 -5 2 -6 -1 -4 0 -7 0 -7ZM770 222l5 2 5 2 6 3 5 2 6 2 4 1 10 2 6 1 6 1 -7 -4 -7 -1 -2 7 -7 2 -7 -4 -4 3 -5 4 -2 9 -5 3 -5 -1 2 -5 1 -4 -1 -5 3 -6 -3 -3 0 -6 -4 -5ZM1000 206l6 2 10 2 9 3 6 4 9 0 5 2 8 2 -5 -3 -5 2 -5 5 -7 3 -5 3 -3 3 -2 5 -4 3 -5 2 -8 2 -4 -8 0 -7 3 -6 2 -3 -1 -8 -4 -8Z',rib:'M75 230l3 1 6 1 6 0 5 1 5 0 6 3 4 -1 8 4 6 2 -7 1 -6 -5 -3 5 -4 1 -4 5 -3 6 -7 0 -8 1 -9 1 -2 8 3 -4 2 -7 3 -8 1 -7 -1 -5 -4 -3ZM540 232l6 1 7 3 8 1 6 2 4 1 5 3 -8 1 -4 6 -6 -2 -4 -5 -5 2 -6 6 -1 5 -6 4 -1 -8 3 -4 -3 -8 4 -4 1 -4Z'},
  hill:{sil:'M-20 290l18 -2 26 -4 25 -5 27 -4 24 -2 22 -2 16 -2 22 -1 17 2 21 1 28 3 31 4 23 4 21 4 17 2 22 2 23 -3 29 -3 20 -2 18 -3 30 -1 21 -3 23 -1 16 0 23 1 24 3 23 3 31 4 18 1 20 4 24 2 17 0 23 -2 22 -3 28 -3 26 -3 25 -3 25 -1 24 -3 27 -4 26 3 30 3 23 3 29 3 22 2 20 4 15 0 15 2 15 -1 16 -2 14 -3 13 -2 19 0 23 -3 17 -3 23 -2V320H-20Z'}};
// Night, dawn, day or dusk by the local clock, plus where the sun or moon stands.
function skyPhase(d){
  const h=(d||new Date()).getHours()+(d||new Date()).getMinutes()/60;
  const p=h<5||h>=19?'night':h<8?'dawn':h<16.5?'day':'dusk';
  const y=p==='night'?20:p==='dawn'?52-(h-5)*10:p==='dusk'?26+(h-16.5)*10:24-3*Math.sin((h-8)/8.5*Math.PI);
  return {p,x:p==='night'?86:91-Math.max(0,Math.min(1,(h-5)/14))*9,y};
}
function syncSky(){
  const s=skyPhase(),r=document.documentElement,set=typeof siteLook==='object'&&siteLook.sky;
  if(set&&set!=='none')Object.assign(s,skyPhase(new Date(2026,0,1,{night:22,dawn:6,day:12,dusk:18}[set])));
  if(r.dataset.phase!==s.p)r.dataset.phase=s.p;
  r.style.setProperty('--orb-x',s.x.toFixed(1)+'%');r.style.setProperty('--orb-y',s.y.toFixed(1)+'%');
}
function sceneMarkup(){
  const svg=(...d)=>`<i><svg viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice">${d.map(p=>`<path d="${p}"/>`).join('')}</svg></i>`;
  // Fixed star field: positions come from a small generator, so it never reshuffles.
  let seed=9,stars='';const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<54;i++)stars+=`<circle cx="${(rnd()*100).toFixed(1)}%" cy="${(rnd()*96).toFixed(1)}%" r="${(.5+rnd()*rnd()*1.1).toFixed(2)}" opacity="${(.35+rnd()*.65).toFixed(2)}"/>`;
  return `<div class="sky"><svg class="stars">${stars}</svg><span class="orb"></span></div>`
    +`<div class="far">${svg(RIDGES.far.sil,RIDGES.far.rib,RIDGES.far.lit)}</div><div class="mist"></div>`
    +`<div class="mid">${svg(RIDGES.mid.sil,RIDGES.mid.rib+RIDGES.mid.lit)}</div><div class="hill">${svg(RIDGES.hill.sil)}</div>`;
}
const FRONT_RIDGE='M-1400 100L-900 92l260-14 220 18 230-10L0 100l52-3 43-5 22-6 17-8 21-2 21-9 15 2 24-15 15-6 13-13 22-19 19 17 15 5 23 21 26 6 42 12 260 6 240-14 280 18 420-8';
function fillScenes(){
  document.querySelectorAll('.front-ridge:empty').forEach(n=>{n.innerHTML=`<svg viewBox="-505 0 1400 112" preserveAspectRatio="none"><path class="land" d="${FRONT_RIDGE}V113H-1400z"/><path class="crest" vector-effect="non-scaling-stroke" d="${FRONT_RIDGE}"/></svg>`;});
  document.querySelectorAll('.scene:empty').forEach(n=>{n.innerHTML=sceneMarkup();});}
// A mouse moves the layers a few pixels, eased, on the inner element so scroll keeps the outer.
function setupSceneParallax(host){
  if(!host||!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
  const parts=[['.sky .orb',3],['.far i',7],['.mid i',14],['.hill i',22]];
  let tx=0,x=0,raf=0,nodes=null;
  const step=()=>{x+=(tx-x)*.08;const done=Math.abs(tx-x)<.002;if(done)x=tx;
    nodes.forEach(([n,k])=>{n.style.transform=`translateX(${(-x*k).toFixed(2)}px)`;});
    raf=done?0:requestAnimationFrame(step);};
  const go=v=>{if(motionOff())return;tx=v;nodes=nodes||parts.map(([s,k])=>[host.querySelector(s),k]).filter(a=>a[0]);if(!raf)raf=requestAnimationFrame(step);};
  host.addEventListener('pointermove',e=>{const r=host.getBoundingClientRect();go((e.clientX-r.left)/r.width*2-1);},{passive:true});
  host.addEventListener('pointerleave',()=>go(0));
}
syncSky();fillScenes();
setInterval(syncSky,5*60*1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncSky();});
