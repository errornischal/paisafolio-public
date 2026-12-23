// FOLIO'S FACE. A soft star with two eyes: it blinks, glances at what you touch, rolls while
// it thinks and hops when an answer is ready. Every move is short and started from here, so
// nothing runs while it only sits there.
function folioMark(size){return `<svg class="fo" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path class="fo-b" d="${FO_BODY}"/><g class="fo-e"><rect x="8" y="9.5" width="2.6" height="5" rx="1.3"/><rect x="13.4" y="9.5" width="2.6" height="5" rx="1.3"/></g></svg>`;}
const FO_BODY='M12 1.2c1.8 0 2.5 1.5 3.2 3 .9 2.1 2.5 3.7 4.6 4.6 1.5.7 3 1.4 3 3.2s-1.5 2.5-3 3.2c-2.1.9-3.7 2.5-4.6 4.6-.7 1.5-1.4 3-3.2 3s-2.5-1.5-3.2-3c-.9-2.1-2.5-3.7-4.6-4.6-1.5-.7-3-1.4-3-3.2s1.5-2.5 3-3.2c2.1-.9 3.7-2.5 4.6-4.6.7-1.5 1.4-3 3.2-3z';
const foAll=()=>[...document.querySelectorAll('.fo')].filter(f=>f.getClientRects().length);
const foStill=()=>document.hidden||motionOff();
let _foRest=0,_foLooked=0;
// Where the eyes point, from -1 to 1 each way.
function foLook(f,x,y){f.style.setProperty('--ex',x.toFixed(2));f.style.setProperty('--ey',y.toFixed(2));}
function foLookAt(cx,cy){
  _foLooked=Date.now();
  foAll().forEach(f=>{const r=f.getBoundingClientRect(),dx=cx-r.left-r.width/2,dy=cy-r.top-r.height/2,far=Math.hypot(dx,dy)||1,k=Math.min(1,far/60);foLook(f,dx/far*k,dy/far*k);});
  clearTimeout(_foRest);_foRest=setTimeout(()=>foAll().forEach(f=>foLook(f,0,0)),1100);
}
// One short movement: blink, hop, press.
function foDo(f,what,ms){f.classList.remove(what);void f.getBoundingClientRect();f.classList.add(what);setTimeout(()=>f.classList.remove(what),ms);}
function foIdle(){
  setTimeout(foIdle,3200+Math.random()*4200);
  if(foStill()||document.querySelector('.modal-overlay.open'))return;
  foAll().forEach(f=>foDo(f,'blink',190));
  if(Math.random()<.35&&Date.now()-_foLooked>4000){const x=Math.random()<.5?-1:1;foAll().forEach(f=>foLook(f,x,-.3));setTimeout(()=>{if(Date.now()-_foLooked>1500)foAll().forEach(f=>foLook(f,0,0));},900);}
}
// Folio is answering, or has answered while its sheet was closed.
function folioBusy(on){document.documentElement.classList.toggle('fo-busy',on);if(on)document.documentElement.classList.remove('fo-new');}
function folioDone(){
  folioBusy(false);
  if(!el('aiModal').classList.contains('open'))document.documentElement.classList.add('fo-new');
  if(!foStill())foAll().forEach(f=>foDo(f,'hop',620));
}
function setupFace(){
  setTimeout(foIdle,2600);
  let raf=0;
  const follow=e=>{if(raf||foStill())return;const {clientX:x,clientY:y}=e;raf=requestAnimationFrame(()=>{raf=0;foLookAt(x,y);});};
  document.addEventListener('pointerdown',follow,{passive:true,capture:true});
  if(matchMedia('(hover:hover) and (pointer:fine)').matches)document.addEventListener('pointermove',follow,{passive:true});
}
