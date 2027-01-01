// BACKUPS
// Automatic local backups in IndexedDB (localStorage is too small).
const BK_DB='paisafolio-backups', BK_STORE='backups', BK_DB_VERSION=1;
// Automatic backups kept; manual ones are never swept.
const BK_KEEP=12;
const BK_FREQ_MS={daily:864e5, weekly:7*864e5, monthly:30*864e5};

function bkDB(){
  return new Promise((resolve,reject)=>{
    if(!window.indexedDB)return reject(new Error('no-idb'));
    let req;
    try{ req=indexedDB.open(BK_DB,BK_DB_VERSION); }catch(e){ return reject(e); }
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains(BK_STORE)){
        const st=db.createObjectStore(BK_STORE,{keyPath:'id'});
        st.createIndex('ts','ts');
      }
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||new Error('idb-open'));
    req.onblocked=()=>reject(new Error('idb-blocked'));
  });
}
function bkTx(mode,fn){
  return bkDB().then(db=>new Promise((resolve,reject)=>{
    const tx=db.transaction(BK_STORE,mode);
    const st=tx.objectStore(BK_STORE);
    let out;
    try{ out=fn(st); }catch(e){ reject(e); return; }
    tx.oncomplete=()=>{db.close();resolve(out&&out.result!==undefined?out.result:out);};
    tx.onerror=()=>{db.close();reject(tx.error||new Error('idb-tx'));};
    tx.onabort=()=>{db.close();reject(tx.error||new Error('idb-abort'));};
  }));
}

// Device-only settings, left out of backups.
const BK_DEVICE_ONLY=['theme','hideBalance','haptics','hapticStrength','reduceMotion',
  'fontText','fontNum','autoLockDelay','lastPage','ai'];
// Backup parts in collection order; the progress list is built from this.
const BK_PARTS=[
  {key:'assets',label:'Assets',ico:'wallet'},
  {key:'transactions',label:'Transactions',ico:'clock'},
  {key:'spends',label:'Spending',ico:'banknote'},
  {key:'debts',label:'Debts',ico:'coins'},
  {key:'goals',label:'Goals',ico:'target'},
  {key:'recurs',label:'Recurring',ico:'coins'},
  {key:'pnlHistory',label:'Net worth history',ico:'chartline'},
  {key:'settings',label:'Settings',ico:'shield'},
];
// Let the browser paint between steps.
function nextFrame(){return new Promise(r=>requestAnimationFrame(()=>r()));}
function backupPart(key){
  if(key==='settings'){
    const settings={};
    Object.keys(state.settings||{}).forEach(k=>{
      if(BK_DEVICE_ONLY.indexOf(k)<0)settings[k]=state.settings[k];
    });
    return settings;
  }
  return state[key]||[];
}
function backupSnapshot(){
  const d={};
  BK_PARTS.forEach(pt=>{d[pt.key]=backupPart(pt.key);});
  d.baseCurrency=baseCode();
  d.exportedAt=new Date().toISOString();
  d.appVersion='Paisafolio '+BUILD_ID;
  return d;
}
// Same snapshot, one part at a time.
async function backupSnapshotStepped(onStep){
  const d={};
  for(let i=0;i<BK_PARTS.length;i++){
    const pt=BK_PARTS[i];
    if(onStep){onStep(i,pt);await nextFrame();}
    d[pt.key]=backupPart(pt.key);
  }
  d.baseCurrency=baseCode();
  d.exportedAt=new Date().toISOString();
  d.appVersion='Paisafolio '+BUILD_ID;
  return d;
}
function backupCounts(d){
  return {assets:(d.assets||[]).length, transactions:(d.transactions||[]).length,
    spends:(d.spends||[]).length, debts:(d.debts||[]).length,
    goals:(d.goals||[]).length, recurs:(d.recurs||[]).length};
}
function backupTotal(c){return Object.values(c).reduce((a,b)=>a+b,0);}

// Validate shape before writing anything.
function backupUsable(d){
  if(!d||typeof d!=='object'||Array.isArray(d))return false;
  const lists=['assets','debts','goals','recurs','transactions','spends'];
  for(const k of lists) if(k in d && !Array.isArray(d[k])) return false;
  if(d.settings!=null&&(typeof d.settings!=='object'||Array.isArray(d.settings)))return false;
  return lists.some(k=>Array.isArray(d[k]));
}

async function takeBackup(kind,note,onStep){
  const data=onStep?await backupSnapshotStepped(onStep):backupSnapshot();
  if(!backupUsable(data)){
    // Nothing worth backing up.
    return null;
  }
  if(onStep){onStep(BK_PARTS.length,{label:'Saving to this device',ico:'box'});await nextFrame();}
  const json=JSON.stringify(data);
  const rec={id:uid(),ts:Date.now(),kind:kind==='manual'?'manual':'auto',
    note:note||null, bytes:json.length, counts:backupCounts(data), data};
  await bkTx('readwrite',st=>st.put(rec));
  state.settings.lastBackupTs=rec.ts;
  await sweepBackups();
  return rec;
}
// Newest first, without payloads.
async function listBackups(){
  const all=await bkTx('readonly',st=>st.getAll());
  return (all||[]).map(r=>({id:r.id,ts:r.ts,kind:r.kind,note:r.note,bytes:r.bytes,counts:r.counts}))
    .sort((a,b)=>b.ts-a.ts);
}
async function getBackup(id){ return bkTx('readonly',st=>st.get(id)); }
async function deleteBackup(id){ return bkTx('readwrite',st=>st.delete(id)); }
async function clearBackups(){ return bkTx('readwrite',st=>st.clear()); }
// Retention runs over the automatic ones only.
async function sweepBackups(){
  const rows=await listBackups();
  const autos=rows.filter(r=>r.kind==='auto');
  const doomed=autos.slice(BK_KEEP);
  for(const r of doomed) await deleteBackup(r.id);
  return doomed.length;
}

// Restore what was picked; the current state is backed up first. `exact`: kinds that go back
// to precisely what the backup holds, so what was added since goes.
async function restoreBackup(rec,chosen,exact,onStep){
  const step=async(i,pt)=>{if(onStep){onStep(i,pt);await nextFrame();}};
  await step(0,{label:'Copying what you have now',ico:'shield'});
  await takeBackup('manual','Before restoring '+new Date(rec.ts).toLocaleString());
  await step(1,{label:'Bringing things back',ico:'box'});
  return mergeImportedData(JSON.parse(JSON.stringify(chosen)),{exact,trusted:true});
}

// the schedule
function backupsOn(){return state.settings.autoBackup!==false;}   // on unless turned off
function backupFreq(){const f=state.settings.backupFreq;return BK_FREQ_MS[f]?f:'daily';}
function backupDue(){
  if(!backupsOn())return false;
  const last=state.settings.lastBackupTs;
  if(!last)return true;
  return (Date.now()-last)>=BK_FREQ_MS[backupFreq()];
}
let _bkChecking=false;
// Cheap when nothing is due; never concurrent.
async function maybeAutoBackup(){
  if(_bkChecking||!backupDue())return;
  _bkChecking=true;
  try{ const r=await takeBackup('auto'); if(r)saveState(); }
  catch(e){ /* No IndexedDB, private mode or disk full: stay quiet */  }
  finally{ _bkChecking=false; }
}

// the sheet
function bkSize(n){
  if(!n)return '0 B';
  if(n<1024)return n+' B';
  if(n<1024*1024)return (n/1024).toFixed(1).replace(/\.0$/,'')+' KB';
  return (n/1048576).toFixed(1)+' MB';
}
function bkWhen(ts){
  const d=new Date(ts);
  const today=new Date();today.setHours(0,0,0,0);
  const day=new Date(ts);day.setHours(0,0,0,0);
  const diff=Math.round((today-day)/864e5);
  const time=d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
  if(diff===0)return 'Today, '+time;
  if(diff===1)return 'Yesterday, '+time;
  return d.toLocaleDateString(dfLocale(),{day:'numeric',month:'short'})+', '+time;
}
function openBackups(){ renderBackups(); openModal('backupsModal'); }
function toggleAutoBackup(){
  state.settings.autoBackup=!backupsOn();
  saveState();haptic('tap');renderBackups();syncBackupsSub();
  if(backupsOn())maybeAutoBackup().then(renderBackups);
}
function setBackupFreq(f){
  if(!BK_FREQ_MS[f])return;
  state.settings.backupFreq=f;saveState();haptic('tap');renderBackups();syncBackupsSub();
}
// Real steps, not a timer.
function bkProgressStart(title,steps){el('bkProgress').hidden=false;bkProgressStep(0,steps.length,title,'');return steps.length;}
function bkProgressStep(i,total,label,sub){
  el('bkProgFill').style.transform=`scaleX(${i/total})`;el('bkProgLabel').textContent=label;el('bkProgSub').textContent=sub||'';
}
function bkProgressEnd(){el('bkProgress').hidden=true;}
let _bkBusy=false;
async function backupNow(){
  if(_bkBusy)return; _bkBusy=true;
  const steps=BK_PARTS.concat([{label:'Saving to this device',ico:'box'}]);
  const total=bkProgressStart('Backing up',steps)||steps.length;
  try{
    const r=await takeBackup('manual',null,(i,pt)=>{
      const n=pt.key&&Array.isArray(state[pt.key])?plural(state[pt.key].length,'item'):'';
      bkProgressStep(i,total,'Backing up',pt.label+(n?' \u00b7 '+n:''));
    });
    if(!r){bkProgressEnd();toast('Nothing to back up yet','error');return;}
    bkProgressStep(total,total,'Backed up',plural(backupTotal(r.counts),'item')+' \u00b7 '+bkSize(r.bytes));
    await nextFrame();
    saveState();haptic('success');
    toast('Backed up '+plural(backupTotal(r.counts),'item'),'success');
    // Leave the finished list up briefly.
    setTimeout(bkProgressEnd,1100);
    renderBackups();syncBackupsSub();
  }catch(e){ bkProgressEnd(); toast(bkFailReason(e),'error'); }
  finally{ _bkBusy=false; }
}
// No storage at all vs out of space.
function bkFailReason(e){
  const m=(e&&(e.name||e.message))||'';
  if(/no-idb|SecurityError|idb-open/i.test(m))return 'This browser will not let the app store backups here';
  if(/Quota|QuotaExceeded/i.test(m))return 'No room left for another backup, delete an old one';
  return 'Could not save that backup';
}
async function confirmClearBackups(){
  const rows=await listBackups();
  if(!rows.length){toast('No backups to delete');return;}
  if(!await askConfirm({title:'Delete every backup?',
    message:plural(rows.length,'backup')+' will be removed from this device. Your current data is not touched, but you will have nothing to roll back to.',
    confirmText:'Delete all',danger:true}))return;
  await clearBackups();
  haptic('tap');toast('Backups deleted');renderBackups();syncBackupsSub();
}
async function confirmDeleteBackup(id){
  const rows=await listBackups();
  const r=rows.find(x=>x.id===id);if(!r)return;
  if(!await askConfirm({title:'Delete this backup?',
    message:bkWhen(r.ts)+', '+plural(backupTotal(r.counts),'item')+'. This cannot be undone.',
    confirmText:'Delete',danger:true}))return;
  await deleteBackup(id);haptic('tap');toast('Backup deleted');renderBackups();syncBackupsSub();
}
// What to bring back from one backup: everything, or single things.
let _bkRec=null,_bkExact=true;
async function openRestore(id){
  let rec;try{rec=await getBackup(id);}catch(e){}
  if(!rec||!backupUsable(rec.data)){toast('That backup could not be read','error');return;}
  _bkRec=rec;_bkExact=true;pick.mode='';
  el('restoreBody').innerHTML=`<p class="sheet-note">From <b>${esc(bkWhen(rec.ts))}</b>. Open a line to choose single things. A copy of what you have now is taken first, so this can be undone.</p><div id="restorePick"></div>
    <div class="panel restore-exact"><button class="s-item" onclick="_bkExact=!_bkExact;haptic('tap');syncRestore()"><span class="s-item-info"><span class="s-item-name">Exactly as it was</span><span class="s-item-sub" id="restoreExactSub"></span></span><span class="toggle" id="restoreExact" role="switch" aria-checked="true"></span></button></div>
    <button class="submit-btn" id="restoreBtn" onclick="runRestore()">Restore</button>`;
  openModal('restoreModal');pickStart(el('restorePick'),rec.data,syncRestore);
}
// Kinds that are ticked whole, entries with no dates left out included.
const restoreExactKinds=()=>new Set(_bkExact?EXPORT_CATS.map(c=>c.key).filter(k=>pickWhole(k)&&Array.isArray(_bkRec.data[k])||k==='settings'&&pickWhole(k)):[]);
function syncRestore(){
  const n=pickTotal(),b=el('restoreBtn'),gone=[...restoreExactKinds()].filter(k=>k!=='settings').reduce((m,k)=>{const ids=new Set((_bkRec.data[k]||[]).map(x=>x.id));return m+(state[k]||[]).filter(x=>!ids.has(x.id)).length;},0);
  setSwitch('restoreExact',_bkExact);
  el('restoreExactSub').textContent=!_bkExact?'Things added since then stay':gone?plural(gone,'thing')+' added since then '+(gone===1?'goes':'go')+' away':'Nothing was added since then';
  b.disabled=!n&&!gone;b.textContent=n?'Restore '+plural(n,'item'):'Restore';
}
async function runRestore(){
  if(_bkBusy||!_bkRec)return;_bkBusy=true;
  const rec=_bkRec,chosen=pickedData(),exact=restoreExactKinds(),n=pickTotal(),total=3;
  // An empty list that is ticked whole has nothing to pick, but still means "none of these".
  exact.forEach(k=>{if(k!=='settings'&&!chosen[k])chosen[k]=[];});
  if(['assets','transactions'].every(k=>exact.has(k)))exact.add('pnlHistory');
  closeModal('restoreModal');bkProgressStart('Restoring',[1,2,3]);
  try{
    await restoreBackup(rec,chosen,exact,(i,pt)=>bkProgressStep(i,total,'Restoring',pt.label));
    saveState();flushSave();adoptViewPrefs();updateCurrLabels();invalidateCharts();renderAll();renderSettings();
    bkProgressStep(total,total,'Restored',plural(n,'item')+' from '+bkWhen(rec.ts));
    haptic('success');toast('Restored from '+bkWhen(rec.ts),'success');
    setTimeout(bkProgressEnd,1100);renderBackups();syncBackupsSub();sharedLoad();
  }catch(e){bkProgressEnd();toast(/exchange rate/.test(e.message||'')?e.message:'That backup could not be restored','error');}
  finally{_bkBusy=false;}
}
// Download as the same JSON Import reads.
async function downloadBackup(id){
  const rec=await getBackup(id);
  if(!rec){toast('That backup is gone','error');return;}
  saveFile('paisafolio-backup-'+dayKey(new Date(rec.ts))+'.json',JSON.stringify(rec.data,null,2),'application/json');
  toast('Backup saved as a file','success');
}
async function renderBackups(){
  const on=backupsOn(),f=backupFreq(),last=state.settings.lastBackupTs,host=el('bkList');
  setSwitch('bkAutoToggle',on);el('bkFreqRow').hidden=!on;
  document.querySelectorAll('#bkFreqRow button').forEach(b=>{const me=b.dataset.f===f;b.classList.toggle('on',me);b.setAttribute('aria-pressed',me);});
  el('bkAutoSub').textContent=on?(last?'Last one '+relTime(last):'None taken yet'):'Off';
  let rows=[],err='';
  try{rows=await listBackups();}catch(e){err=bkFailReason(e);}
  el('bkClearAll').hidden=!rows.length;
  const act=(fn,l,id,c)=>`<button class="text-btn ${c||''}" onclick="${fn}('${jsAttr(id)}')">${l}</button>`;
  host.innerHTML=rows.length?`<div class="panel">${rows.map(r=>`<div class="bk-row"><div class="s-item-info"><span class="s-item-name">${esc(bkWhen(r.ts))}</span><span class="s-item-sub">${esc([r.kind==='manual'?'By you':'Automatic',plural(backupTotal(r.counts||{}),'item'),bkSize(r.bytes),r.note].filter(Boolean).join(' \u00b7 '))}</span></div><div class="bk-acts">${act('openRestore','Restore',r.id)}${act('downloadBackup','Save as file',r.id)}${act('confirmDeleteBackup','Delete',r.id,'red')}</div></div>`).join('')}</div>`
    :`<p class="sheet-note">${esc(err||'None yet. The first one is taken by itself, or take one now.')}</p>`;
}
// The settings row says the state of it without being opened.
function syncBackupsSub(){
  const e=el('backupsSub'); if(!e)return;
  if(!backupsOn()){e.textContent='Off';return;}
  e.textContent=state.settings.lastBackupTs
    ? 'Last one '+relTime(state.settings.lastBackupTs)
    : 'On, no backup yet';
}
