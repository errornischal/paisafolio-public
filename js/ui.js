// TICKER
let modalStack=[],lastFocus=null;
// Only the top sheet is visible; the ones beneath are covered.
function syncModalCover(){
  const top=modalStack[modalStack.length-1];
  modalStack.forEach(id=>{
    const m=el(id);if(!m)return;
    m.classList.toggle('covered',id!==top);
    // Covered sheets take no taps and are hidden from screen readers.
    m.setAttribute('aria-hidden',id===top?'false':'true');
  });
}
// The PIN, sign-in and welcome screens cover everything, the scrollbar's place too.
function syncFront(){document.documentElement.classList.toggle('front-on',!!document.querySelector('.front.open,.tour-overlay.open.welcoming'));}
function syncBodyScrollLock(){
  const anyOpen=modalStack.length>0||
    (el('lockScreen')&&el('lockScreen').classList.contains('open'))||
    (el('confirmDialog')&&el('confirmDialog').classList.contains('open'))||
    (el('authModal')&&el('authModal').classList.contains('open'));
  document.body.classList.toggle('modal-open',!!anyOpen);syncFront();
  document.documentElement.classList.toggle('modal-open',!!anyOpen);
}
// SHEETS AND THE BACK BUTTON
// Each open sheet pushes one history entry so Back closes it. Entries carry a token;
// closing only unwinds history if the top entry is still this sheet's, so stacked
// sheets and same-tick close+open stay in step.
let _suppressHistoryPop=false,_selfPop=false;
let _modalHistIds=[];
function pushModalHistory(){
  const id='mh'+(Date.now().toString(36))+Math.random().toString(36).slice(2,7);
  _modalHistIds.push(id);
  try{history.pushState({pfModal:true,mhId:id},'');}catch(e){}
}
function closeTopmostOverlay(){
  if(el('lockScreen')&&el('lockScreen').classList.contains('open')&&lockDismissable){hideLockScreen();return true;}
  if(el('authModal')&&el('authModal').classList.contains('open')&&!authRequired){closeAuthModal();return true;}
  if(el('tourOverlay')&&el('tourOverlay').classList.contains('open')){endTour();return true;}
  if(modalStack.length){closeModal(modalStack[modalStack.length-1]);return true;}
  return false;
}
window.addEventListener('popstate',()=>{
  // Our own unwind, from the close that pushed us here. Already accounted for.
  if(_selfPop){_selfPop=false;return;}
  _suppressHistoryPop=true;
  const closed=closeTopmostOverlay();
  if(closed)_modalHistIds.pop();
  setTimeout(()=>{_suppressHistoryPop=false;},50);
});
window.addEventListener('beforeunload',(e)=>{
  const formModalIds=['addAssetModal','addDebtModal','addGoalModal','addRecurModal'];
  const hasUnsaved=formModalIds.some(id=>{
    const m=el(id);if(!m||!m.classList.contains('open'))return false;
    return Array.from(m.querySelectorAll('input[type="text"],input[type="number"],input:not([type]),textarea')).some(inp=>inp.value&&inp.value.trim()!=='');
  });
  if(hasUnsaved){e.preventDefault();e.returnValue='';return '';}
  // Flush a pending cloud push before unload (best effort).
  if(supabaseUser&&pendingSyncCount())pushToCloud();
});
// Ignore overlay clicks on a sheet that has only just opened.
function justOpened(m){
  const t=m&&Number(m.dataset&&m.dataset.openedAt);
  return !!t&&(Date.now()-t)<400;
}
function openModal(id){const m=el(id);if(!m)return;lastFocus=document.activeElement; /* Stamp the open time so the opening tap's synthetic click is ignored (justOpened). */ m.dataset.openedAt=String(Date.now());m.classList.add('open');m.setAttribute('aria-hidden','false');modalStack.push(id);syncModalCover();haptic('tap');syncBodyScrollLock();pushModalHistory();
  // Focus the sheet, not an input, so the keyboard does not cover it. A sheet that put it somewhere keeps it.
  setTimeout(()=>{const f=m.querySelector('.modal-sheet')||m;
    if(!m.contains(document.activeElement))try{f.setAttribute('tabindex','-1');f.focus({preventScroll:true});}catch(e){}
    // Re-measure scroll hints now the sheet has a width.
    try{ bindScrollHints(m); }catch(e){}},120);}
function closeModal(id,skipHistoryPop){const m=el(id);if(!m)return;if(id==='syncConfirmModal'&&_syncConfirmResolve)return syncConfirmRespond('cancel');if(id==='assetDetailModal')parkPnlCal();m.classList.remove('open');m.classList.remove('covered');m.setAttribute('aria-hidden','true');modalStack=modalStack.filter(x=>x!==id);syncModalCover();syncBodyScrollLock();if(!skipHistoryPop)popModalHistoryIfNeeded();if(lastFocus&&!modalStack.length){try{lastFocus.focus();}catch(e){}}}
// Sheets stack: closing one uncovers the one beneath.
function popModalHistoryIfNeeded(){
  if(_suppressHistoryPop)return;
  const want=_modalHistIds.pop();
  if(!want)return;
  let cur=null;try{cur=history.state;}catch(e){}
  if(!(cur&&cur.pfModal&&cur.mhId===want))return;
  _selfPop=true;_suppressHistoryPop=true;
  try{history.back();}catch(e){}
  setTimeout(()=>{_suppressHistoryPop=false;_selfPop=false;},50);
}
function bindModalOverlays(){document.querySelectorAll('.modal-overlay').forEach(o=>o.addEventListener('click',e=>{if(e.target===o)closeModal(o.id);}));}
// CUSTOM SELECT
function buildCustomSelect(cid,options,cur,onChange){const wrap=el(cid);if(!wrap)return;const c=options.find(o=>o.value===cur)||options[0];
  wrap.innerHTML=`<div class="custom-select-trigger" id="cst-${cid}" tabindex="0" role="button" aria-haspopup="listbox"><span class="cst-label">${esc(c.label)}</span><svg class="caret" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg></div><div class="custom-select-dropdown" id="csd-${cid}" role="listbox">${options.map(o=>`<div class="csd-opt ${o.value===cur?'active':''}" data-val="${esc(o.value)}" role="option"><span class="csd-opt-name">${esc(o.label)}</span>${o.sub?`<span class="csd-opt-sub">${esc(o.sub)}</span>`:''}</div>`).join('')}</div>`;
  const trig=el('cst-'+cid),dd=el('csd-'+cid);trig.addEventListener('click',e=>{e.stopPropagation();document.querySelectorAll('.custom-select-trigger.open').forEach(t=>{if(t!==trig){t.classList.remove('open');const d=el('csd-'+t.id.replace('cst-',''));if(d){d.classList.remove('open');d.classList.remove('drop-up');}}});
    const opening=!trig.classList.contains('open');
    if(opening){const r=trig.getBoundingClientRect();const estH=Math.min(220,options.length*40+8);dd.classList.toggle('drop-up',r.bottom+estH>window.innerHeight-16&&r.top-estH>8);trig.scrollIntoView({block:'center',behavior:'smooth'});}
    trig.classList.toggle('open');dd.classList.toggle('open');});
  const opts=()=>[...dd.querySelectorAll('.csd-opt')];
  const choose=opt=>{
    if(!opt)return;
    const v=opt.dataset.val,ch=options.find(o=>o.value===v)||options[0];
    trig.querySelector('.cst-label').textContent=ch.label;
    opts().forEach(o=>{o.classList.remove('active');o.setAttribute('aria-selected','false');});
    opt.classList.add('active');opt.setAttribute('aria-selected','true');
    trig.classList.remove('open');dd.classList.remove('open');
    trig.setAttribute('aria-expanded','false');
    if(onChange)onChange(v);
  };
  opts().forEach(opt=>opt.addEventListener('click',e=>{e.stopPropagation();choose(opt);}));
  // Keyboard: arrows move, Enter/Space pick, Escape closes and refocuses the trigger.
  let hi=Math.max(0,options.findIndex(o=>o.value===cur));
  const paintHi=()=>{
    const list=opts();
    list.forEach((o,i)=>o.classList.toggle('hi',i===hi));
    const n=list[hi];
    if(n){n.scrollIntoView({block:'nearest'});
      if(!n.id)n.id='csd-'+cid+'-opt'+hi;
      dd.setAttribute('aria-activedescendant',n.id);}
  };
  const openIt=()=>{ if(!trig.classList.contains('open'))trig.click(); paintHi(); };
  trig.addEventListener('keydown',e=>{
    const k=e.key;
    // The document handler also clicks role=button on Enter/Space; stop it here.
    if(k==='Enter'||k===' '||k==='Spacebar'||k==='Escape'||k.startsWith('Arrow')||k==='Home'||k==='End')e.stopPropagation();
    if(k==='Enter'||k===' '||k==='Spacebar'){
      e.preventDefault();
      if(trig.classList.contains('open'))choose(opts()[hi]); else openIt();
      return;
    }
    if(k==='ArrowDown'||k==='ArrowUp'){
      e.preventDefault();
      if(!trig.classList.contains('open')){openIt();return;}
      hi=Math.max(0,Math.min(options.length-1,hi+(k==='ArrowDown'?1:-1)));
      paintHi();return;
    }
    if(k==='Home'||k==='End'){
      if(!trig.classList.contains('open'))return;
      e.preventDefault();hi=k==='Home'?0:options.length-1;paintHi();return;
    }
    if(k==='Escape'&&trig.classList.contains('open')){
      e.preventDefault();trig.classList.remove('open');dd.classList.remove('open');
      trig.setAttribute('aria-expanded','false');trig.focus();return;
    }
    // Type the first letter to jump, like a real select.
    if(k.length===1&&/\S/.test(k)){
      const q=k.toLowerCase();
      const from=(hi+1)%options.length;
      for(let i=0;i<options.length;i++){
        const j=(from+i)%options.length;
        if(String(options[j].label||'').toLowerCase().startsWith(q)){
          hi=j; if(!trig.classList.contains('open'))openIt(); else paintHi(); break;
        }
      }
    }
  });
  trig.addEventListener('click',()=>{
    trig.setAttribute('aria-expanded',trig.classList.contains('open')?'true':'false');
    if(trig.classList.contains('open'))paintHi();
  });
  opts().forEach((o,i)=>{o.setAttribute('aria-selected',o.classList.contains('active')?'true':'false');
    o.addEventListener('mousemove',()=>{hi=i;paintHi();});});
  trig.setAttribute('aria-expanded','false');
}
// CONFETTI
function fireConfetti(){if(motionOff())return;const cv=el('confetti');cv.style.display='block';const ctx=cv.getContext('2d'),W=cv.width=innerWidth,H=cv.height=innerHeight;const cols=['#f5a623','#16d6a4','#5aa6ff','#b39bff','#ff5b75','#ff7b3a'];let p=[];for(let i=0;i<120;i++)p.push({x:W/2+(Math.random()-.5)*120,y:H*.32,vx:(Math.random()-.5)*9,vy:Math.random()*-9-3,g:.28,s:Math.random()*7+4,c:cols[i%cols.length],r:Math.random()*6,vr:(Math.random()-.5)*.4,a:1});
  let t0=performance.now();(function f(t){ctx.clearRect(0,0,W,H);let alive=false;p.forEach(o=>{o.vy+=o.g;o.x+=o.vx;o.y+=o.vy;o.r+=o.vr;o.a=Math.max(0,1-(t-t0)/2200);if(o.a>0&&o.y<H+20){alive=true;ctx.save();ctx.globalAlpha=o.a;ctx.translate(o.x,o.y);ctx.rotate(o.r);ctx.fillStyle=o.c;ctx.fillRect(-o.s/2,-o.s/2,o.s,o.s*.6);ctx.restore();}});if(alive)requestAnimationFrame(f);else cv.style.display='none';})(t0);}
// GESTURES
function noSwipe(t){return t.closest&&t.closest('.tx-summary,.cat-bar,#habitChart,.habit-scroll,.hb-trend,.pnl-scopes,.ridge,.asset-type-row,.custom-select-dropdown,.ccy-sel-dropdown,.coin-suggestions,.cs-wrap,input,canvas,.modal-overlay,.assets-table-wrap,.assets-summary-scroll,table,th,td');}
function hasScrollableParent(el){let n=el;while(n&&n!==document.body){const s=window.getComputedStyle(n);const ox=s.overflowX;if((ox==='auto'||ox==='scroll')&&n.scrollWidth>n.clientWidth+1)return true;n=n.parentElement;}return false;}
// Pull down at the top of a page to refresh prices (phones, touch only).
function setupPullRefresh(){
  const ind=document.createElement('div');ind.className='ptr';ind.setAttribute('aria-hidden','true');
  ind.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>';
  document.body.appendChild(ind);const ico=ind.firstChild;
  const MAX=100,TRIG=66;let sx=0,sy=0,pull=0,on=false,armed=false;
  const blocked=t=>modalStack.length||document.documentElement.classList.contains('modal-open')||el('lockScreen').classList.contains('open')||innerWidth>=880||(t.closest&&t.closest('input,textarea,select,.modal-overlay'))||scrolledParent(t);
  const set=(d,anim)=>{ind.style.transition=anim?'':'none';ind.style.transform=`translate(-50%,${d}px)`;ind.style.opacity=Math.min(1,d/TRIG);ico.style.transform=`rotate(${d*3.2}deg)`;ind.classList.toggle('armed',d>=TRIG);};
  addEventListener('touchstart',e=>{on=false;if(e.touches.length!==1||scrollY>0||_refreshInFlight||blocked(e.target))return;const t=e.touches[0];sx=t.clientX;sy=t.clientY;pull=0;armed=false;on=true;},{passive:true});
  addEventListener('touchmove',e=>{if(!on)return;const t=e.touches[0],dy=t.clientY-sy,dx=t.clientX-sx;
    if(scrollY>0||dy<=0||Math.abs(dx)*1.4>dy){if(pull){pull=0;set(0,true);}if(Math.abs(dx)>12)on=false;return;}
    pull=Math.min(MAX,dy*.5);set(pull,false);
    if(pull>=TRIG&&!armed){armed=true;haptic('tap');}else if(pull<TRIG)armed=false;},{passive:true});
  const end=()=>{if(!on)return;on=false;
    if(pull>=TRIG){set(TRIG,true);if(!motionOff())ind.classList.add('spin');Promise.resolve(refreshAll()).finally(()=>{ind.classList.remove('spin');set(0,true);});}
    else set(0,true);pull=0;};
  addEventListener('touchend',end,{passive:true});addEventListener('touchcancel',()=>{if(on){on=false;pull=0;set(0,true);}},{passive:true});
}
function scrolledParent(n){while(n&&n!==document.body){if(n.scrollTop>0)return true;n=n.parentElement;}return false;}
function setupGestures(){const pagesEl=document.querySelector('.pages');let sx=0,sy=0,sw=false;
  pagesEl.addEventListener('touchstart',e=>{if(e.touches.length!==1){sw=false;return;}const t=e.touches[0];sx=t.clientX;sy=t.clientY;sw=!noSwipe(e.target)&&!hasScrollableParent(e.target);},{passive:true});
  pagesEl.addEventListener('touchmove',e=>{if(!sw)return;const t=e.touches[0],dx=t.clientX-sx,dy=t.clientY-sy;if(Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)&&hasScrollableParent(e.target)){sw=false;}},{passive:true});
  pagesEl.addEventListener('touchend',e=>{
    // changedTouches can be empty.
    const ch=e.changedTouches&&e.changedTouches[0];if(!ch)return;
    const dx=ch.clientX-sx,dy=ch.clientY-sy;
    if(!sw)return;if(Math.abs(dx)>72&&Math.abs(dx)>Math.abs(dy)*2.2){const i=PAGES.indexOf(currentPage);if(dx<0&&i<PAGES.length-1)goPage(PAGES[i+1],'left');else if(dx>0&&i>0)goPage(PAGES[i-1],'right');}},{passive:true});}
// LONG-PRESS / RIGHT-CLICK CONTEXT MENUS
function attachContextMenu(containerEl,itemSelector,onTrigger){
  if(!containerEl||containerEl._ctxBound)return;containerEl._ctxBound=true;
  let pressTimer=null,pressTarget=null,moved=false,held=false;
  const LONG_MS=480,MOVE_TOL=10;
  const clear=()=>{if(pressTimer){clearTimeout(pressTimer);pressTimer=null;}pressTarget=null;};
  // Letting go after a hold is not a tap. Listens on the touched node, which may be redrawn meanwhile.
  const release=e=>{if(held&&e.cancelable)e.preventDefault();held=false;};
  containerEl.addEventListener('touchstart',e=>{const item=e.target.closest(itemSelector);if(!item){clear();return;}
    e.target.addEventListener('touchend',release,{once:true});
    const t=e.touches[0];pressTarget={x:t.clientX,y:t.clientY,item};moved=held=false;
    pressTimer=setTimeout(()=>{if(moved||!pressTarget)return;held=true;haptic('success');onTrigger(item);clear();},LONG_MS);
  },{passive:true});
  containerEl.addEventListener('touchmove',e=>{if(!pressTarget)return;const t=e.touches[0];if(Math.abs(t.clientX-pressTarget.x)>MOVE_TOL||Math.abs(t.clientY-pressTarget.y)>MOVE_TOL){moved=true;clear();}},{passive:true});
  containerEl.addEventListener('touchend',clear,{passive:true});
  containerEl.addEventListener('touchcancel',clear,{passive:true});
  containerEl.addEventListener('contextmenu',e=>{const item=e.target.closest(itemSelector);if(!item)return;e.preventDefault();if(!held){haptic('tap');onTrigger(item);}});
}
function setupModalDrag(){document.querySelectorAll('.modal-sheet').forEach(sheet=>{const handle=sheet.querySelector('.modal-handle[data-drag]');if(!handle)return;const hdr=sheet.querySelector('.modal-hdr');const overlay=sheet.parentElement;let sy=0,cur=0,drag=false,vy=0,lastT=0,lastY=0;
  const start=e=>{sy=e.touches[0].clientY;lastY=sy;lastT=Date.now();drag=true;vy=0;sheet.style.transition='none';};
  const move=e=>{if(!drag)return;const y=e.touches[0].clientY;cur=Math.max(0,y-sy);const now=Date.now();const dt=now-lastT;if(dt>0){vy=(y-lastY)/dt;lastY=y;lastT=now;}sheet.style.transform='translateY('+cur+'px)';};
  const end=()=>{if(!drag)return;drag=false;sheet.style.transition='';if(cur>90||vy>0.6){sheet.style.transform='translateY(100%)';setTimeout(()=>{sheet.style.transform='';closeModal(overlay.id);},220);}else{sheet.style.transform='';}cur=0;};
  handle.addEventListener('touchstart',start,{passive:true});
  handle.addEventListener('touchmove',move,{passive:true});
  handle.addEventListener('touchend',end,{passive:true});
  if(hdr){
    hdr.addEventListener('touchstart',e=>{if(e.target.closest('button,input,select,textarea,a'))return;start(e);},{passive:true});
    hdr.addEventListener('touchmove',move,{passive:true});
    hdr.addEventListener('touchend',end,{passive:true});
  }
});}
// HAPTICS
// CONFIRM DIALOG: async replacement for window.confirm(); resolves to a boolean.
let _confirmResolve=null,_confirmPrevFocus=null;

function askConfirm(opts){
  const o=typeof opts==='string'?{message:opts}:(opts||{});
  const title=o.title||'Are you sure?';
  const message=o.message||'';
  const confirmText=o.confirmText||'Confirm';
  const cancelText=o.cancelText||'Cancel';
  const danger=o.danger!==false;

  return new Promise(resolve=>{
    let ov=el('confirmDialog');
    if(!ov){
      ov=document.createElement('div');
      ov.id='confirmDialog';
      ov.className='confirm-overlay';
      ov.setAttribute('role','dialog');
      ov.setAttribute('aria-modal','true');
      ov.setAttribute('aria-labelledby','confirmDialogTitle');
      ov.innerHTML=
        '<div class="confirm-box">'+
          '<div class="confirm-ico" id="confirmDialogIco"></div>'+
          '<div class="confirm-title" id="confirmDialogTitle"></div>'+
          '<div class="confirm-msg" id="confirmDialogMsg"></div>'+
          '<div class="confirm-actions">'+
            '<button type="button" class="confirm-btn ghost" id="confirmDialogNo"></button>'+
            '<button type="button" class="confirm-btn danger" id="confirmDialogYes"></button>'+
          '</div>'+
        '</div>';
      document.body.appendChild(ov);
      el('confirmDialogNo').addEventListener('click',()=>closeConfirm(false));
      el('confirmDialogYes').addEventListener('click',()=>closeConfirm(true));
      ov.addEventListener('click',e=>{if(e.target===ov)closeConfirm(false);});
      ov.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();closeConfirm(false);}
        if(e.key==='Tab'){
          // Keep focus inside the dialog while it's open.
          const f=[el('confirmDialogNo'),el('confirmDialogYes')];
          const i=f.indexOf(document.activeElement);
          e.preventDefault();
          f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus();
        }
      });
    }
    el('confirmDialogTitle').textContent=title;
    el('confirmDialogMsg').textContent=message;
    el('confirmDialogMsg').style.display=message?'block':'none';
    el('confirmDialogNo').textContent=cancelText;
    el('confirmDialogYes').textContent=confirmText;
    el('confirmDialogYes').className='confirm-btn '+(danger?'danger':'primary');
    el('confirmDialogIco').innerHTML=svgIcon(danger?'alert':'shield',22);
    el('confirmDialogIco').className='confirm-ico'+(danger?' danger':'');

    _confirmPrevFocus=document.activeElement;
    _confirmResolve=resolve;
    ov.classList.add('open');
    syncBodyScrollLock();
    setTimeout(()=>{const b=el('confirmDialogNo');if(b)b.focus();},40);
    haptic('tap');
  });
}
function closeConfirm(result){
  const ov=el('confirmDialog');
  if(ov){ov.classList.remove('open');}
  syncBodyScrollLock();
  try{if(_confirmPrevFocus&&_confirmPrevFocus.focus)_confirmPrevFocus.focus();}catch(e){}
  _confirmPrevFocus=null;
  const r=_confirmResolve;_confirmResolve=null;
  if(r)r(!!result);
}

// Levels scale buzz length, with an 8ms floor for coarse motors.
const HAPTIC_LEVELS={light:0.7,medium:1.5,strong:3.2};
const HAPTIC_BASE={tap:[9],success:[0,18,40,18],error:[0,40,30,40]};
function hapticLevel(){return HAPTIC_LEVELS[state.settings.hapticStrength]?state.settings.hapticStrength:'medium';}
function hapticPattern(type){
  const m=HAPTIC_LEVELS[hapticLevel()];
  const base=HAPTIC_BASE[type]||HAPTIC_BASE.tap;
  // Buzzes are the odd slots; pauses keep the rhythm.
  return base.map((v,i)=>(base.length===1||i%2===1)?Math.max(8,Math.round(v*m)):v);
}
function haptic(type){
  if(!state.settings.haptics)return;
  if(NATIVE&&NATIVE.haptic){nativeCall('haptic',type,hapticLevel());return;}
  if(!navigator.vibrate)return;
  const p=hapticPattern(type);
  try{navigator.vibrate(p.length===1?p[0]:p);}catch(e){}
}
// Picking a level plays it, because the only way to judge one is to feel it.
function setHapticStrength(v){
  if(!HAPTIC_LEVELS[v])return;
  state.settings.hapticStrength=v;saveState();
  if(state.settings.haptics&&NATIVE)nativeCall('haptic','tap',v);
  else if(state.settings.haptics&&navigator.vibrate){try{navigator.vibrate(hapticPattern('success'));}catch(e){}}
  renderHapticSeg();
  announce('Vibration strength '+v);
}
function renderHapticSeg(){
  const seg=el('hapticSeg'),row=el('hapticStrengthRow');
  // Nothing to set if the phone has no motor, or you have switched it off.
  const can=!!navigator.vibrate||!!NATIVE;
  if(row)row.style.display=(state.settings.haptics&&can)?'':'none';
  if(!seg)return;
  const cur=hapticLevel();
  seg.innerHTML=[['light','Light'],['medium','Medium'],['strong','Strong']]
    .map(([v,l])=>`<button class="seg-3-btn${cur===v?' on':''}" aria-pressed="${cur===v}" onclick="event.stopPropagation();setHapticStrength('${jsAttr(v)}')">${l}</button>`).join('');
}
// HELPERS
function el(id){return document.getElementById(id);}
// Mirror each switch's state onto its row button for screen readers.
function syncSwitchRows(root){
  (root||document).querySelectorAll('.toggle[role="switch"]').forEach(t=>{
    const row=t.closest('button,[role="button"]');
    if(!row||row===t)return;
    row.setAttribute('role','switch');
    row.setAttribute('aria-checked',t.getAttribute('aria-checked')||'false');
    t.setAttribute('aria-hidden','true');
    t.removeAttribute('role');
  });
}
// Watch the class every toggle updates, including later ones.
function watchSwitchRows(){
  syncSwitchRows();
  if(!window.MutationObserver)return;
  new MutationObserver(muts=>{
    let touched=false;
    muts.forEach(m=>{
      const t=m.target;
      if(t&&t.classList&&t.classList.contains('toggle')){
        const row=t.closest('button,[role="button"]');
        if(row&&row!==t){row.setAttribute('role','switch');
          row.setAttribute('aria-checked',t.classList.contains('on')?'true':'false');
          t.setAttribute('aria-hidden','true');t.removeAttribute('role');}
      } else if(m.type==='childList')touched=true;
    });
    if(touched)syncSwitchRows();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,
    attributeFilter:['class','aria-checked']});
}
function plural(n,one,many){return n+' '+(Math.abs(n)===1?one:(many||one+'s'));}
function initTableScrollFade(wrapId,fadeId){const wrap=el(wrapId),fade=el(fadeId);if(!wrap||!fade)return;const update=()=>{const hasOverflow=wrap.scrollWidth>wrap.clientWidth+1;const atEnd=wrap.scrollLeft+wrap.clientWidth>=wrap.scrollWidth-1;fade.classList.toggle('show',hasOverflow&&!atEnd);};update();if(wrap._fadeBound)return;wrap._fadeBound=true;wrap.addEventListener('scroll',update,{passive:true});if(window.ResizeObserver){new ResizeObserver(update).observe(wrap);}else{window.addEventListener('resize',update);}}
function uid(){return Math.random().toString(36).slice(2)+Date.now().toString(36);}
function esc(s){return String(s==null?'':s).replace(/[&<>"'`=\/]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;','=':'&#61;','/':'&#47;'}[c]));}
// Escape for a JS string inside an HTML attribute; esc() alone is decoded back by the browser first.
function jsAttr(s){return String(s==null?'':s).replace(/[\\'"<>&`\r\n\u2028\u2029]/g,c=>({'\\':'\\\\',"'":'\\u0027','"':'\\u0022','<':'\\u003C','>':'\\u003E','&':'\\u0026','`':'\\u0060','\r':'','\n':'','\u2028':'','\u2029':''}[c]));}
function hexA(hex,a){hex=hex.trim();if(hex.startsWith('rgb')){return hex.replace(/rgb\(([^)]+)\)/,(m,p)=>`rgba(${p},${a})`);}let h=hex.replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);return`rgba(${r},${g},${b},${a})`;}
function catLabel(c){return{crypto:'Crypto',stock:'Stock',commodity:'Commodity',liquidity:'Liquidity',property:'Property',other:'Other'}[c]||c;}
function clip(t,n){t=String(t||'').trim();return t.length>n?t.slice(0,n-1).trim()+'\u2026':t;}
function stripParens(s){return(s||'').replace(/\s*\([^)]*\)\s*$/,'').trim();}
function svgIcon(name,size=16){return(ICONS[name]||ICONS.box).replace('<svg ',`<svg width="${size}" height="${size}" `);}
const _fmtDateIntl={};
function formatDate(d){if(!d)return'';try{const l=dfLocale();return(_fmtDateIntl[l]||(_fmtDateIntl[l]=new Intl.DateTimeFormat(l,{month:'short',day:'numeric',year:'numeric'}))).format(new Date(d));}catch(e){return'';}}
function toast(msg,type=''){const t=el('toast');if(t){t.classList.remove('with-undo');clearTimeout(t._hideTimer);}const ic=type==='success'?'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>':type==='error'?'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.25"/><line x1="12" y1="7.25" x2="12" y2="13"/><circle cx="12" cy="16.9" r="1.15" fill="currentColor" stroke="none"/></svg>':'';t.innerHTML=ic+'<span>'+esc(msg)+'</span>';t.className='toast '+(type||'');t.classList.add('show');announce(msg);clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),2600);}
function announce(msg){const s=el('srAnnounce');if(s)s.textContent=msg;}

// UNDO (stacked, supports multiple pending undos at once)
const UNDO_WINDOW_MS=8000;
let _undoStack=[]; // [{ id, diff:{key:[items this action changed]}, keys, timer }]
let _undoSeq=0;

// Take a deep copy of just the lists an action touches, before it runs.
function snapshotForUndo(keys){
  const snap={};
  keys.forEach(k=>{
    try{snap[k]=JSON.parse(JSON.stringify(state[k]||[]));}
    catch(e){snap[k]=(state[k]||[]).slice();}
  });
  return snap;
}

// Destructive action with undo. keys = state lists it may change. Each call stores a
// diff of what it changed, so undoing one cannot resurrect another's deletes.
function withUndo(label,keys,action){
  const before=snapshotForUndo(keys);
  action();
  const diff={},made={};
  keys.forEach(k=>{
    const beforeItems=before[k]||[];
    const afterItems=state[k]||[];
    const afterMap=new Map(afterItems.map(x=>[x.id,x]));
    const had=new Set(beforeItems.map(x=>x.id));made[k]=new Set(afterItems.filter(x=>!had.has(x.id)).map(x=>x.id));
    diff[k]=beforeItems.filter(item=>{
      const nowItem=afterMap.get(item.id);
      return !nowItem || JSON.stringify(nowItem)!==JSON.stringify(item);
    });
  });
  const id=++_undoSeq;
  const entry={id,diff,made,keys,timer:null};
  entry.timer=setTimeout(()=>{ removeUndoEntry(id); },UNDO_WINDOW_MS);
  _undoStack.push(entry);
  toastWithUndo(id,label);
}

function removeUndoEntry(id){
  _undoStack=_undoStack.filter(e=>{
    if(e.id===id){clearTimeout(e.timer);return false;}
    return true;
  });
}

function performUndo(id){
  const entry=_undoStack.find(e=>e.id===id);
  if(!entry)return;
  // Custom restore for data outside the diffed lists (e.g. habits).
  if(typeof entry.restore==='function'){
    entry.restore();
    removeUndoEntry(id);
    haptic('success');
    toast('Restored','success');
    announce('Change undone');
    return;
  }
  const {diff,made,keys}=entry;
  keys.forEach(k=>{
    // What the action added goes away again.
    if(made&&made[k].size)state[k]=(state[k]||[]).filter(x=>!made[k].has(x.id));
    const itemsToRestore=diff[k];
    if(!itemsToRestore||!itemsToRestore.length)return;
    const current=state[k]||[];
    const restored=current.slice();
    itemsToRestore.forEach(item=>{
      const idx=restored.findIndex(x=>x.id===item.id);
      if(idx===-1){ restored.push(item); } // was removed by this action -> bring back
      else { restored[idx]=item; }         // was modified by this action -> restore its prior fields
    });
    state[k]=restored;
  });
  removeUndoEntry(id);
  saveState();
  // Recompute derived state that the delete may have changed.
  try{completedGoals=new Set();(state.goals||[]).forEach(g=>{if((g.target>0)&&(g.saved||0)>=g.target)completedGoals.add(g.id);});}catch(e){}
  renderAll();
  try{renderSettings();}catch(e){}
  haptic('success');
  toast('Restored','success');
  announce('Change undone');
}

// One toast per undo id; plain toast if the stack is missing.
function toastWithUndo(id,msg){
  const stack=el('undoToastStack');
  if(!stack){toast(msg);return;}
  const t=document.createElement('div');
  t.className='undo-toast';
  t.dataset.undoId=String(id);
  t.setAttribute('role','status');

  const span=document.createElement('span');
  span.className='toast-msg';
  span.textContent=msg;

  const btn=document.createElement('button');
  btn.type='button';
  btn.className='toast-undo';
  btn.textContent='Undo';
  btn.setAttribute('aria-label','Undo: '+msg);
  btn.addEventListener('click',()=>{
    performUndo(id);
    t.classList.remove('show');
    setTimeout(()=>t.remove(),220);
  });

  const barWrap=document.createElement('div');
  barWrap.className='toast-undo-barwrap';
  const bar=document.createElement('div');
  bar.className='toast-undo-bar';
  bar.style.setProperty('--undo-ms',UNDO_WINDOW_MS+'ms');
  barWrap.appendChild(bar);

  t.appendChild(span);
  t.appendChild(btn);
  t.appendChild(barWrap);
  stack.appendChild(t);

  requestAnimationFrame(()=>t.classList.add('show'));

  setTimeout(()=>{
    t.classList.remove('show');
    setTimeout(()=>t.remove(),220);
  },UNDO_WINDOW_MS);

  announce(msg+'. Undo available.');
}
function bindCatPills(){document.querySelectorAll('.cat-pill').forEach(p=>p.addEventListener('click',()=>{activeCat=p.dataset.cat;state.settings.activeCat=activeCat;saveState();haptic('tap');document.querySelectorAll('.cat-pill').forEach(x=>x.classList.remove('active'));p.classList.add('active');renderAssets();}));}
// KEYBOARD
function setupKeyboard(){
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&/^[kf]$/i.test(e.key)){e.preventDefault();modalStack[modalStack.length-1]==='globalSearchModal'?closeModal('globalSearchModal'):openGlobalSearch();return;}
    const top=modalStack[modalStack.length-1];
    if(e.key==='Escape'){if(el('authModal')&&el('authModal').classList.contains('open')&&!authRequired){closeAuthModal();return;}if(top){closeModal(top);return;}document.querySelectorAll('.custom-select-trigger.open').forEach(t=>t.classList.remove('open'));document.querySelectorAll('.custom-select-dropdown.open').forEach(d=>d.classList.remove('open'));document.querySelectorAll('.ccy-sel-trigger.open').forEach(t=>t.classList.remove('open'));document.querySelectorAll('.ccy-sel-dropdown.open').forEach(d=>d.classList.remove('open'));return;}
    if((e.key==='Enter'||e.key===' ')&&document.activeElement){const a=document.activeElement;if(a.getAttribute&&(a.getAttribute('role')==='button'||a.getAttribute('role')==='switch')&&a.tagName!=='BUTTON'&&a.tagName!=='INPUT'&&a.tagName!=='A'){e.preventDefault();a.click();}}
    // Arrow keys page the habit calendar.
    if(top==='habitCalModal'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.target.tagName!=='INPUT'){
      e.preventDefault();hcalSwap(e.key==='ArrowLeft'?-1:1);return;
    }
    if(top)return;
    if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')return;
    if(e.key==='/'){e.preventDefault();if(currentPage==='assets'||currentPage==='debts'){const s=el(currentPage==='assets'?'assetSearch':'debtSearch');if(s){s.focus();s.select&&s.select();}}else{goPage('assets');let tries=0;const tryFocus=()=>{const s=el('assetSearch');if(s&&el('page-assets').classList.contains('active')){s.focus();}else if(tries++<20)requestAnimationFrame(tryFocus);};requestAnimationFrame(tryFocus);}}
    else if(e.key==='?'){e.preventDefault();toggleShortcutsHelp();}
    else if(e.key.toLowerCase()==='r'&&!e.shiftKey)refreshPrices();
    else if(e.key.toLowerCase()==='t')toggleTheme();
    else if(e.key.toLowerCase()==='n'){e.preventDefault();const fn={dash:openAddAsset,assets:openAddAsset,debts:openAddDebt,plan:openAddGoal,analytics:openAddAsset,settings:null}[currentPage];if(fn)fn();}
    else if(['1','2','3','4','5','6','7'].includes(e.key))goPage(PAGES[+e.key-1]);
  });
  // Focus trap over visible, enabled controls only.
  const focusablesIn=m=>[...m.querySelectorAll('input,button,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')]
    .filter(n=>!n.disabled&&n.offsetParent!==null&&!n.closest('[hidden]'));
  document.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const top=modalStack[modalStack.length-1];if(!top)return;
    const m=el(top);if(!m)return;
    const f=focusablesIn(m);if(!f.length)return;
    const first=f[0],last=f[f.length-1];
    // Focus on the sheet itself: first Tab goes to the first control.
    if(!m.contains(document.activeElement)||document.activeElement===m||
       !f.includes(document.activeElement)){
      e.preventDefault();(e.shiftKey?last:first).focus();return;
    }
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
}
function toggleShortcutsHelp(){modalStack.includes('shortcutsHelp')?closeModal('shortcutsHelp'):openModal('shortcutsHelp');}
