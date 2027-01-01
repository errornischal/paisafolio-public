// Home screen shortcuts open the app with ?go=.
function runLaunchShortcut(){
  const q=new URLSearchParams(location.search),go=q.get('go')||(q.get('text')?'paste':'');
  if(!go)return;
  try{history.replaceState(null,'',location.pathname+location.hash);}catch(e){}
  if(state.settings.onboarded)launchGo(go,[q.get('title'),q.get('text')].filter(Boolean).join('\n').slice(0,4000));
}
// The Android app routes shortcuts here while running, without a reload.
window.pfGo=(go,text)=>{if(state.settings.onboarded)launchGo(String(go),String(text||'').slice(0,4000));};
function launchGo(go,text){
  if(go==='expense'){goPage('spend');setTimeout(()=>openAddSpend('expense'),250);}
  else if(go==='asset'){goPage('assets');setTimeout(openAddAsset,250);}
  else if(go==='reports')goPage('analytics');
  else if(go==='debts')goPage('debts');
  else if(go==='habits'){goPage('plan');setTimeout(()=>el('habitTop').scrollIntoView({block:'center'}),350);}
  else if(go==='paste'){goPage('spend');setTimeout(()=>openPaste(text),250);}
  else if(go==='found'){refreshPays();goPage('spend');setTimeout(openPays,300);}
  else if(go==='circle')setTimeout(openCircle,250);
}
// PWA
// A new service worker only takes over the next navigation; offer a reload.
let _updateOffered=false,_swHadController=false;
function offerAppUpdate(){
  if(_updateOffered)return;
  // Only offer when a worker was already in control (not a first install).
  if(!_swHadController)return;
  _updateOffered=true;
  const stack=el('undoToastStack');
  if(!stack){toast('A new version is ready. Reload to get it.','success');return;}
  const t=document.createElement('div');
  t.className='undo-toast update-toast';
  t.setAttribute('role','status');
  const span=document.createElement('span');
  span.className='toast-msg';
  span.textContent='New version ready';
  const btn=document.createElement('button');
  btn.type='button';btn.className='toast-undo';btn.textContent='Reload';
  btn.setAttribute('aria-label','Reload to load the new version');
  btn.addEventListener('click',()=>{
    // Flush anything pending so a reload cannot lose the last edit.
    try{flushSave();}catch(e){}
    location.reload();
  });
  const close=document.createElement('button');
  close.type='button';close.className='toast-undo';close.textContent='Later';
  close.style.opacity='.7';
  close.addEventListener('click',()=>{t.classList.remove('show');setTimeout(()=>t.remove(),220);});
  t.appendChild(span);t.appendChild(btn);t.appendChild(close);
  stack.appendChild(t);
  requestAnimationFrame(()=>t.classList.add('show'));
  haptic('tap');
}
function registerSW(){
  if(!('serviceWorker' in navigator))return;
  _swHadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg=>{
    if(!reg)return;
    // A waiting worker can only be waiting behind one already in charge.
    if(reg.waiting){_swHadController=true;offerAppUpdate();}
    reg.addEventListener('updatefound',()=>{
      const nw=reg.installing;if(!nw)return;
      nw.addEventListener('statechange',()=>{if(nw.state==='installed')offerAppUpdate();});
    });
    // Coming back to the app is the natural moment to look for a new one.
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden)reg.update().catch(()=>{});
    });
    // And once in a while for a session left open all day.
    setInterval(()=>reg.update().catch(()=>{}),30*60*1000);
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener('message',e=>{
    if(e.data&&e.data.type==='SW_UPDATED'){loadAppVersion();offerAppUpdate();}
  });
}
// Android phones get the real app (APK); other devices get the browser's install prompt.
const APK_PHONE = /android/i.test(navigator.userAgent) && !window.PaisafolioAndroid;
if (APK_PHONE) (document.readyState === 'loading' ? (f => document.addEventListener('DOMContentLoaded', f)) : (f => f()))(() => {
  const it = el('installItem'); if (!it) return;
  it.style.display = 'flex';
  it.querySelector('.s-item-name').textContent = 'Download the Android app';
  it.querySelector('.s-item-sub').textContent = 'Paisafolio for Android, 0.6 MB';
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;const it=el('installItem');if(it)it.style.display='flex';});
window.addEventListener('appinstalled',()=>{deferredPrompt=null;const it=el('installItem');if(it&&!APK_PHONE)it.style.display='none';toast('App installed!','success');});
async function installApp(){
  if(APK_PHONE){location.href='/Paisafolio.apk';toast('Downloading. Open the file to install it.','success');return;}
  if(!deferredPrompt){toast('Use your browser menu → "Add to Home Screen"');return;}deferredPrompt.prompt();const r=await deferredPrompt.userChoice;deferredPrompt=null;if(r&&r.outcome==='accepted')toast('Installing…','success');}
// INIT
async function init(){
  checkAppLockOnLoad();
  loadState();loadDevicePrefs();applyFonts();loadPriceCache();loadAppVersion();
  selectedAssetType=state.settings.lastAssetType||'crypto';
  selectedCommodityId=state.settings.lastCommodityId||'gold';
  selectedCommodityUnit=state.settings.lastCommodityUnit||'gram';
  selectedLiquidityType=state.settings.lastLiquidityType||'savings';
  adoptViewPrefs();
  syncAssetDebtUIFromSettings();
  initSupabase();
  applyTheme(state.settings.theme||'dark');
  startLook();
  if(motionOff())document.body.classList.add('no-anim');
  syncPrivacyIcon();
  currentCurrency=CURRENCIES.find(c=>c.code===state.settings.currency)||CURRENCIES[0];
  try{pruneCustomCats();}catch(e){}
    restorePage();
  updateCurrLabels();renderAll();renderCurrGrid();renderSettings();updateSyncLabel();
  bindRangeRow();setupRidge();setupSceneParallax(el('hero'));bindCatPills();bindModalOverlays();setupKeyboard();setupGestures();setupPullRefresh();watchSwitchRows();setupModalDrag();setupAiBubble();setupFace();syncAiEntryPoints();setupFace();setTimeout(()=>loadAiSetup().catch(()=>{}),4000);setupAuthKeyListeners();
  document.addEventListener('click',()=>{document.querySelectorAll('.custom-select-trigger.open').forEach(t=>t.classList.remove('open'));document.querySelectorAll('.custom-select-dropdown.open').forEach(d=>d.classList.remove('open'));document.querySelectorAll('.ccy-sel-trigger.open').forEach(t=>t.classList.remove('open'));document.querySelectorAll('.ccy-sel-dropdown.open').forEach(d=>d.classList.remove('open'));document.querySelectorAll('.coin-suggestions').forEach(s=>s.style.display='none');},{passive:true});
  // In the Android app the native splash covers boot; tell it we're painted.
  if(NATIVE){const sp=el('splash');if(sp)sp.remove();requestAnimationFrame(()=>nativeCall('ready'));syncAppUpdRow();syncPayRow();refreshPays();setTimeout(()=>checkAppUpdate(false),5000);}
  else setTimeout(()=>{const sp=el('splash');if(sp)sp.classList.add('hide');},650);
  // Auto-backup after first paint.
  setTimeout(()=>{syncBackupsSub();maybeAutoBackup().then(syncBackupsSub);},2500);
  if(!state.settings.onboarded)setTimeout(startOnboarding,900);
  checkRecoveryUrl();
  runLaunchShortcut();
  registerSW();
  await Promise.all([fetchPrices(false),fetchFxRates()]);
  runDueRecurs(true);
  // If the first pull never comes (sync script failed to load), don't hold recurring items forever.
  setTimeout(()=>{if(!window._firstPullDone){window._firstPullDone=true;runDueRecurs(true);}},20000);
  setupSmartPolling();
  window.addEventListener('online',()=>{updateConnBanner();toast('Back online','success');refreshAll();syncSpendCatField();});
  window.addEventListener('offline',()=>{updateConnBanner();syncSpendCatField();});
}
// SMART POLLING
// Timers run only while the tab is visible.
let _priceTimer=null,_labelTimer=null;
const PRICE_POLL_MS=90000,LABEL_POLL_MS=15000,STALE_AFTER_MS=120000;

function startPolling(){
  stopPolling();
  _priceTimer=setInterval(()=>{fetchPrices(false);fetchFxRates();},PRICE_POLL_MS);
  _labelTimer=setInterval(updateSyncLabel,LABEL_POLL_MS);
}
function stopPolling(){
  if(_priceTimer){clearInterval(_priceTimer);_priceTimer=null;}
  if(_labelTimer){clearInterval(_labelTimer);_labelTimer=null;}
}
function setupSmartPolling(){
  startPolling();
  document.addEventListener('visibilitychange',()=>{
    // Pause CSS animations while hidden.
    document.body.classList.toggle('page-hidden',document.hidden);
    if(document.hidden){stopPolling();return;}
    // Back on screen: only spend a request if what we're showing is stale.
    const stale=!lastPriceTs||(Date.now()-lastPriceTs)>STALE_AFTER_MS;
    if(stale&&navigator.onLine){fetchPrices(false);fetchFxRates();}
    updateSyncLabel();
    startPolling();
  });
  // Belt and braces: a frozen/discarded page shouldn't leave timers behind.
  window.addEventListener('pagehide',stopPolling);
}

// Horizontal scrollers get edge fades only on the side with more content.
const SCROLL_X_SELECTOR='.cat-bar,.pnl-scopes,.assets-summary-scroll,'
  +'.ledger-filter-row,.asset-type-row,.tx-summary,.ledger-summary,.hcal-filter';
function updateScrollHint(node,vertical){
  const slack=vertical?(node.scrollHeight-node.clientHeight):(node.scrollWidth-node.clientWidth);
  if(slack<=4){node.dataset.scroll='none';return;}
  const pos=vertical?node.scrollTop:node.scrollLeft;
  const atStart=pos<=2,atEnd=pos>=slack-2;
  node.dataset.scroll=atStart?'end':(atEnd?'start':'middle');
}
// Inline-styled scrollers the stylesheet can't target: let the gesture chain to the page
// at the end. Sheets, pages and the palette keep containment.
const SCROLL_CHAIN_SKIP='.modal-body,.page,.modal-overlay';
function relaxScrollChaining(root){
  const scope=root&&root.querySelectorAll?root:document;
  let nodes;
  try{ nodes=scope.querySelectorAll('[style*="overflow"]'); }catch(e){ return; }
  nodes.forEach(node=>{
    if(node._scrollChained)return;
    if(node.matches&&node.matches(SCROLL_CHAIN_SKIP))return;
    const cs=getComputedStyle(node);
    const scrolls=/(auto|scroll)/.test(cs.overflowY)||/(auto|scroll)/.test(cs.overflowX);
    if(!scrolls)return;
    node._scrollChained=true;
    node.style.overscrollBehaviorY='auto';
  });
}
function bindScrollHints(root){
  const scope=root||document;
  try{ relaxScrollChaining(root); }catch(e){}
  const wire=(sel,cls,vertical)=>scope.querySelectorAll(sel).forEach(node=>{
    node.classList.add(cls);
    if(!node._scrollHintBound){
      node._scrollHintBound=true;
      node.addEventListener('scroll',()=>{
        if(node._scrollHintRaf)return;
        node._scrollHintRaf=requestAnimationFrame(()=>{node._scrollHintRaf=null;updateScrollHint(node,vertical);});
      },{passive:true});
    }
    updateScrollHint(node,vertical);
  });
  wire(SCROLL_X_SELECTOR,'scroll-x',false);
}
window.addEventListener('resize',()=>bindScrollHints(),{passive:true});

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.addEventListener('load',()=>{try{syncChartFallbacks();bindScrollHints();}catch(e){}});
// Never leave the splash up: force-hide after 4s.
setTimeout(()=>{const sp=document.getElementById('splash');if(sp&&!sp.classList.contains('hide'))sp.classList.add('hide');},4000);
// ANDROID APP UPDATES
// /apk.json describes the APK the site serves; the app compares it with its own version.
// Apps from 2.5.0 download and install in place; older ones open the download in the browser.
const APK_FALLBACK='https://github.com/errornischal/paisafolio-public/raw/main/Paisafolio.apk';
function verNewer(a,b){const x=String(a).split('.').map(Number),y=String(b).split('.').map(Number);
  for(let i=0;i<3;i++){const p=x[i]||0,q=y[i]||0;if(p!==q)return p>q;}return false;}
function syncAppUpdRow(info){const row=el('appUpdRow');if(!row)return;row.style.display=NATIVE?'':'none';if(!NATIVE)return;
  const have=nativeCall('version')||'';const sub=el('appUpdSub');if(!sub)return;
  sub.textContent=info&&info.versionName&&verNewer(info.versionName,have)?'Version '+have+' \u00b7 '+info.versionName+' is ready':'Version '+(have||'unknown')+' \u00b7 Tap to check for updates';}
let _apkChecking=false;
async function checkAppUpdate(manual){
  if(!NATIVE||_apkChecking)return;_apkChecking=true;
  try{
    const have=nativeCall('version')||'';let info=null;
    try{const r=await fetch('/apk.json',{cache:'no-store'});if(r.ok)info=await r.json();}catch(e){}
    syncAppUpdRow(info);
    if(!info||!info.versionName){if(manual)toast("Couldn't check for updates. Try again later.",'error');return;}
    if(!verNewer(info.versionName,have)){if(manual)toast('You have the latest version ('+have+')','success');return;}
    let skip=null;try{skip=localStorage.getItem('pf_apk_skip');}catch(e){}
    if(!manual&&skip===info.versionName)return;
    const ok=await askConfirm({title:'Update available',message:'Paisafolio '+info.versionName+' is ready (you have '+have+'). '+(info.notes||''),confirmText:'Update now',cancelText:'Later',danger:false});
    if(!ok){try{localStorage.setItem('pf_apk_skip',info.versionName);}catch(e){}return;}
    if(typeof NATIVE.installUpdate==='function')nativeCall('installUpdate');
    else location.href=APK_FALLBACK;
  }finally{_apkChecking=false;}
}
