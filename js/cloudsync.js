// CLOUD SYNC
// Every record is compared with what the cloud held at the last sync (the baseline), so
// each side's own additions, edits and deletions survive when two devices changed things.
// The baseline is stored inside this device's copy of the account, so the two always match.
const KINDS={
  assets:{table:'assets',row:a=>({category:a.category||'other',name:a.name||null,qty:notNegative(a.qty),buy_price:notNegative(a.buyPrice),value:notNegative(a.value)})},
  debts:{table:'debts',row:d=>({type:['owed','iowe','lent'].includes(d.type)?d.type:null,name:d.name||null,amount:notNegative(d.amount)})},
  goals:{table:'goals',row:g=>({name:g.name||null,target:notNegative(g.target),saved:notNegative(g.saved)})},
  recurs:{table:'recurring',row:r=>({name:r.name||null,amount:notNegative(r.amount)})},
  transactions:{table:'transactions',order:'occurred_at',row:t=>({type:t.type||null,amount:finite(t.amount),occurred_at:realDate(t.date||t.occurredAt)})},
  spends:{table:'spends',order:'occurred_at',row:s=>({kind:['income','expense'].includes(s.kind)?s.kind:null,category:s.category||null,amount:notNegative(s.amount),note:s.note||null,account_id:s.account||null,occurred_at:realDate(s.date)})},
};
const KIND_NAMES=Object.keys(KINDS);
var pendingSyncIds=Object.fromEntries(KIND_NAMES.map(k=>[k,new Set()]));
var syncStatus='offline',lastSyncTime=null,lastSyncError=null;   // status: offline, syncing, synced, error
// {rows:{kind:{id:print}}, cash:{id:value}, settings, currency}, plus `sent`: an upload whose
// answer never came, and `wipe`: a Delete everything still to be carried out.
let baseline=null;

// One value the database refuses would hold up everything else, so the columns only get clean ones.
function finite(v){const n=Number(v);return v==null||v===''||!Number.isFinite(n)?null:n;}
function notNegative(v){const n=finite(v);return n===null?null:Math.max(0,n);}
function realDate(v){return v&&Number.isFinite(Date.parse(v))?v:null;}
// The same text for the same content, whatever order the keys come back in.
function canonical(v){
  if(Array.isArray(v))return '['+v.map(x=>canonical(x)??'null').join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
  return JSON.stringify(v);
}
function printOf(v){
  const s=canonical(v)||'';let a=0xdeadbeef,b=0x41c6ce57;
  for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677);}
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);
  b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
  return (4294967296*(2097151&b)+(a>>>0)).toString(36);
}
const sameContent=(a,b)=>canonical(a)===canonical(b);
const recordsOf=(source,kind)=>(source[kind]||[]).filter(x=>x&&x.id!=null&&x.id!=='');
const printsOf=source=>Object.fromEntries(KIND_NAMES.map(k=>[k,Object.fromEntries(recordsOf(source,k).map(x=>[x.id,printOf(x)]))]));
// What this device alone decides (theme, view choices) is not merged.
function sharedSettings(settings){
  const out=JSON.parse(JSON.stringify(settings||{}));
  [...DEVICE_PREF_KEYS,'onboarded','lastPage'].forEach(k=>delete out[k]);
  return out;
}
const cashOf=source=>Object.fromEntries(recordsOf(source,'assets').filter(a=>a.category==='liquidity').map(a=>[a.id,num(a.value)]));
const baselineOf=(source,settings)=>({rows:printsOf(source),cash:cashOf(source),settings:sharedSettings(settings),currency:state.settings.currency});
const hasRecords=source=>KIND_NAMES.some(k=>recordsOf(source,k).length);

// MERGING
// base: what both sides last agreed on. The side that changed something wins; when both
// did, objects and lists of records merge inside and anything else keeps this device's.
function merge3(base,mine,theirs){
  if(sameContent(mine,base))return theirs;
  if(sameContent(theirs,base)||sameContent(mine,theirs))return mine;
  const lists=Array.isArray(mine)&&Array.isArray(theirs),withIds=l=>l.every(x=>x&&typeof x==='object'&&x.id!=null);
  if(lists&&withIds(mine)&&withIds(theirs)){
    const byId=l=>Object.fromEntries((Array.isArray(l)?l:[]).map(x=>[x.id,x])),b=byId(base),m=byId(mine),t=byId(theirs);
    return [...new Set([...theirs,...mine].map(x=>x.id))].map(id=>merge3(b[id],m[id],t[id])).filter(x=>x!==undefined);
  }
  const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
  if(!plain(mine)||!plain(theirs))return mine===undefined?theirs:mine;
  const out={},b=plain(base)?base:{};
  new Set([...Object.keys(theirs),...Object.keys(mine)]).forEach(k=>{const v=merge3(b[k],mine[k],theirs[k]);if(v!==undefined)out[k]=v;});
  return out;
}
function mergeRecords(kind,cloud){
  const known=baseline.rows[kind]||{},mine=new Map(recordsOf(state,kind).map(x=>[x.id,x])),out=new Map(recordsOf(cloud,kind).map(x=>[x.id,x]));
  const conflicts=[];
  mine.forEach((x,id)=>{
    if(known[id]===printOf(x))return;
    const theirs=out.get(id);
    if(theirs&&known[id]&&known[id]!==printOf(theirs)&&printOf(x)!==printOf(theirs))conflicts.push([x,theirs]);
    out.set(id,x);
  });
  Object.keys(known).forEach(id=>{if(!mine.has(id))out.delete(id);});
  return {list:[...out.values()],conflicts};
}
// What an unanswered upload did deliver counts as agreed, or it would look like another
// device's change and be added twice.
function settleSent(cloud){
  const sent=baseline.sent;if(!sent)return;
  KIND_NAMES.forEach(k=>recordsOf(cloud,k).forEach(x=>{
    if(!sent.rows[k]||sent.rows[k][x.id]!==printOf(x))return;
    (baseline.rows[k]=baseline.rows[k]||{})[x.id]=sent.rows[k][x.id];
    if(k==='assets'&&x.id in sent.cash)baseline.cash[x.id]=sent.cash[x.id];
  }));
}
// Both devices touched the same holding: count both devices' money, not only the last one's.
function settleHoldings(conflicts,cloudTransactions){
  const known=baseline.rows.transactions||{},fresh=new Set(cloudTransactions.filter(t=>!known[t.id]).map(t=>t.assetId));
  conflicts.forEach(([mine,theirs])=>{
    if(mine.category==='liquidity'){if(mine.id in baseline.cash)mine.value=Math.max(0,num(mine.value)+num(theirs.value)-baseline.cash[mine.id]);}
    else if(fresh.has(mine.id))recalcAssetFromTransactions(mine);
  });
}
function mergeHistory(cloudRows){
  const days=new Map((state.pnlHistory||[]).filter(p=>p&&p.date).map(p=>[p.date,p]));
  cloudRows.forEach(({snapshot_date:date,net_worth,data})=>{
    const {assets,led}=data||{},point={date,netWorth:Number(net_worth)};
    if(assets&&Object.keys(assets).length)point.assets=assets;
    if(led!=null&&Number.isFinite(Number(led)))point.led=Number(led);
    days.set(date,point);
  });
  return [...days.values()].sort((a,b)=>a.date<b.date?-1:1);
}
// The last two days' readings from every device and the scheduled job.
function mergeIntraday(cloudRows){
  const since=Date.now()-48*3600e3,slots=new Map();
  [state.intraday,...cloudRows.slice(-3).map(r=>r.data&&r.data.intraday)].forEach(list=>(Array.isArray(list)?list:[]).forEach(x=>{
    const t=x&&Number(x.t);if(t>=since)slots.set(t,Number(x.v)||0);
  }));
  return [...slots].sort((a,b)=>a[0]-b[0]).map(([t,v])=>({t,v}));
}
// When the scheduled job last wrote; null if it never has.
function jobLastRan(cloudRows){
  const times=cloudRows.slice(-4).filter(r=>r.data&&r.data.src==='cron').map(r=>Date.parse(r.data.at||'')).filter(Number.isFinite);
  return times.length?new Date(Math.max(...times)).toISOString():null;
}

// READING THE CLOUD
// The server returns at most 1000 rows at a time.
async function readAll(table,columns,uid,narrow,order){
  const rows=[];
  for(;;){
    let q=narrow(sbClient.from(table).select(columns,{count:'exact'}).eq('user_id',uid));
    order.forEach(c=>{q=q.order(c,{ascending:true});});
    const {data,error,count}=await q.range(rows.length,rows.length+999);
    if(error)throw error;
    rows.push(...data);
    if(!data.length||rows.length>=count)return rows;
  }
}
async function readSettings(uid){
  const {data,error}=await sbClient.from('settings').select('data').eq('user_id',uid).maybeSingle();
  if(error)throw error;
  return data&&(data.data||{});
}
async function readCloud(uid){
  const [settings,history,...lists]=await Promise.all([readSettings(uid),
    readAll('networth_history','snapshot_date,net_worth,data',uid,q=>q,['snapshot_date']),
    ...KIND_NAMES.map(k=>readAll(KINDS[k].table,'id,data',uid,q=>q.is('deleted_at',null),[KINDS[k].order||'created_at','id']))]);
  return {settings,history,...Object.fromEntries(KIND_NAMES.map((k,i)=>[k,lists[i].map(r=>({...r.data,id:r.id}))]))};
}

// THIS DEVICE'S COPY
function emptyState(settings){
  return {...Object.fromEntries(KIND_NAMES.map(k=>[k,[]])),pnlHistory:[],intraday:[],settings,lastUpdated:null};
}
// Shows the account from this device's copy, or empty until the first sync brings it.
function openAccountCopy(uid){
  const prefs=captureDevicePrefs();
  let copy=null;
  try{copy=JSON.parse(localStorage.getItem(cloudKey(uid)));}catch(e){}
  if(copy&&copy.settings){
    const {syncBase,...saved}=copy;
    state={...emptyState({}),...saved,settings:{...saved.settings,...prefs,onboarded:true}};
    // A copy from before baselines existed: trust the cloud unless changes were waiting.
    let waiting=false;try{waiting=localStorage.getItem('pf_unsynced_'+uid)==='1';}catch(e){}
    baseline=syncBase||(waiting?{rows:{},cash:{},settings:{},currency:null}:baselineOf(state,state.settings));
  }else{
    const {baseCurrency='NPR',dateFormat,displayName}=state.settings;
    state=emptyState({...prefs,baseCurrency,...(dateFormat&&{dateFormat}),...(displayName&&{displayName}),onboarded:true});
    baseline=baselineOf(state,state.settings);
  }
  adoptViewPrefs();
}
function openGuestCopy(){
  const prefs=captureDevicePrefs();
  baseline=null;
  state=emptyState({currency:'NPR',baseCurrency:'NPR',theme:'dark',onboarded:false});
  loadState();
  Object.assign(state.settings,prefs);
  adoptViewPrefs();
}

// ONE SYNC AT A TIME
let syncTurn=Promise.resolve(),pushTimer=null,pushWaiting=null,retryIn=0,firstPullStarted=false;
function resetSync(){
  clearTimeout(pushTimer);pushWaiting=null;retryIn=0;firstPullStarted=false;window._firstPullDone=false;
  lastSyncTime=lastSyncError=null;syncStatus='offline';clearPending();
}
function takeTurn(job){
  const uid=supabaseUser&&supabaseUser.id;
  const run=syncTurn.then(async()=>{
    if(!uid||!sbClient||!supabaseUser||supabaseUser.id!==uid)return;
    updateSyncDot('syncing');
    try{
      await job(uid);
      if(!supabaseUser||supabaseUser.id!==uid)return;
      lastSyncTime=new Date();lastSyncError=null;retryIn=0;
      markPending();updateSyncDot('synced');
    }catch(e){
      if(!supabaseUser||supabaseUser.id!==uid)return;
      console.warn('[sync]',e);
      lastSyncError=(e&&e.message)||'Something went wrong';
      updateSyncDot('error');
      retryIn=Math.min(retryIn?retryIn*2:15000,300000);
      clearTimeout(pushTimer);pushTimer=setTimeout(pushToCloud,retryIn);
    }
  });
  syncTurn=run;
  return run;
}
const stillHere=uid=>{if(!supabaseUser||supabaseUser.id!==uid)throw new Error('The account changed during a sync');};

async function mergeCloud(uid){
  const cloud=await readCloud(uid);
  stillHere(uid);
  // Every account has a settings row. Without it the reply is not this account's data, and
  // its empty lists must not read as deletions.
  if(!cloud.settings)throw new Error('Your account did not answer. Sign out and in again if this stays.');
  settleSent(cloud);
  const merged={},conflicts={},wipe=baseline.wipe;
  KIND_NAMES.forEach(k=>{const m=mergeRecords(k,cloud);merged[k]=m.list;conflicts[k]=m.conflicts;});
  const prefs=captureDevicePrefs(),theirs=sharedSettings(cloud.settings),mine=sharedSettings(state.settings);
  const settings=Object.keys(cloud.settings).length?merge3(baseline.settings,mine,theirs):mine;
  const agreed=baselineOf(cloud,theirs);
  const alive=KIND_NAMES.some(k=>merged[k].length);
  state={...state,...merged,settings:{...settings,...prefs,onboarded:true},
    pnlHistory:alive?mergeHistory(cloud.history):[],intraday:mergeIntraday(cloud.history),cronSeenAt:jobLastRan(cloud.history),lastUpdated:new Date().toISOString()};
  settleHoldings(conflicts.assets,cloud.transactions);
  baseline=wipe?{...agreed,wipe}:agreed;
  adoptViewPrefs();
  writeStateNow();
  try{localStorage.removeItem('pf_unsynced_'+uid);}catch(e){}
}

const inChunks=(list,size)=>Array.from({length:Math.ceil(list.length/size)},(_,i)=>list.slice(i*size,(i+1)*size));
function localChanges(){
  const changed={},removed={};
  KIND_NAMES.forEach(k=>{
    const known=baseline.rows[k]||{},here=recordsOf(state,k),ids=new Set(here.map(x=>String(x.id)));
    changed[k]=here.filter(x=>known[x.id]!==printOf(x));
    removed[k]=Object.keys(known).filter(id=>!ids.has(id));
  });
  return {changed,removed,settings:!sameContent(sharedSettings(state.settings),baseline.settings),currency:state.settings.currency!==baseline.currency};
}
const anyChange=c=>c.settings||c.currency||KIND_NAMES.some(k=>c.changed[k].length||c.removed[k].length);
// Has another device changed the same things since the last sync?
async function cloudMoved(uid,c){
  const checks=KIND_NAMES.flatMap(k=>inChunks(c.changed[k].filter(x=>(baseline.rows[k]||{})[x.id]).map(x=>x.id),100).map(async ids=>{
    const {data,error}=await sbClient.from(KINDS[k].table).select('id,data,deleted_at').eq('user_id',uid).in('id',ids);
    if(error)throw error;
    return data.some(r=>!r.deleted_at&&printOf({...r.data,id:r.id})!==baseline.rows[k][r.id]);
  }));
  if(c.settings)checks.push(readSettings(uid).then(s=>!s||!sameContent(sharedSettings(s),baseline.settings)));
  return (await Promise.all(checks)).some(Boolean);
}
const must=async query=>{const {error}=await query;if(error)throw error;};
const softDelete=(table,uid,ids)=>Promise.all(inChunks(ids,100).map(part=>
  must(sbClient.from(table).update({deleted_at:new Date().toISOString()}).eq('user_id',uid).in('id',part))));
async function sendRecords(uid,{changed,removed}){
  await Promise.all(KIND_NAMES.map(async k=>{
    const {table,row}=KINDS[k],rows=changed[k].map(x=>({...row(x),id:x.id,user_id:uid,data:x,deleted_at:null}));
    for(const part of inChunks(rows,500))await must(sbClient.from(table).upsert(part,{onConflict:'user_id,id'}));
    await softDelete(table,uid,removed[k]);
  }));
}
async function sendSettings(uid,settings,before){
  await must(sbClient.from('settings').upsert({user_id:uid,currency:settings.currency||'NPR',theme:settings.theme||'dark',data:settings},{onConflict:'user_id'}));
  // The habits table is a copy friends can be given access to; the settings hold the truth.
  if(sameContent([settings.habits,settings.habitLog],[before.habits,before.habitLog]))return;
  const habits=settings.habits||[],ids=new Set(habits.map(h=>h.id)),log=settings.habitLog||{};
  const rows=habits.filter(h=>h&&h.id).map(h=>({id:h.id,user_id:uid,name:h.name||null,icon:h.icon||null,color:h.color||null,
    sort_order:Number.isFinite(h.order)?h.order:0,log:log[h.id]||{},data:h,deleted_at:null}));
  try{
    if(rows.length)await must(sbClient.from('habits').upsert(rows,{onConflict:'user_id,id'}));
    await softDelete('habits',uid,(before.habits||[]).map(h=>h.id).filter(id=>!ids.has(id)));
  }catch(e){console.warn('[sync] habits copy',e);}
}
// Today's net worth, and what api/snapshot.js needs to value everything while the app is closed.
async function sendToday(uid){
  const today=todayStr(),point=(state.pnlHistory||[]).find(p=>p&&p.date===today)||{},recipe=valuationRecipe();
  await must(sbClient.from('networth_history').upsert({user_id:uid,snapshot_date:today,net_worth:calcNetWorth(),
    data:{assets:point.assets||{},...(Number.isFinite(point.led)?{led:point.led}:{}),intraday:(state.intraday||[]).filter(x=>x&&x.t>0)}},{onConflict:'user_id,snapshot_date'}));
  if(recipe&&Array.isArray(recipe.legs))await must(sbClient.from('valuation_recipes').upsert({user_id:uid,base_ccy:recipe.base||'NPR',net_worth:recipe.nw,
    fixed:recipe.fixed,legs:recipe.legs,captured_at:recipe.at,tz_offset:-new Date().getTimezoneOffset()},{onConflict:'user_id'}));
}
let profileSent=null;
async function sendProfile(uid){
  const s=state.settings,name=(s.displayName||'').trim().slice(0,80),handle=(s.username||'').trim().toLowerCase();
  const row={user_id:uid,email:supabaseUser.email||null,currency:s.currency||'NPR',base_currency:s.baseCurrency||'NPR',
    fonts:{text:s.fontText||null,numbers:s.fontNum||null},...(name&&{full_name:name}),...(handle&&{username:handle})};
  if(sameContent(row,profileSent))return;
  // A username someone else took must not stop the rest.
  const {error}=await sbClient.from('profiles').upsert(row,{onConflict:'user_id'});
  if(error)console.warn('[sync] profile',error.message);else profileSent=row;
}
// Only for "Delete everything".
async function wipeCloud(uid){
  const now=new Date().toISOString();
  await Promise.all([...KIND_NAMES.map(k=>KINDS[k].table),'habits'].map(t=>must(sbClient.from(t).update({deleted_at:now}).eq('user_id',uid).is('deleted_at',null))));
  await must(sbClient.from('networth_history').delete().eq('user_id',uid));
  await must(sbClient.rpc('end_shared_debt',{debt:null}));
  baseline={rows:{},cash:{},settings:{},currency:null};
}
async function sendChanges(uid,wipe){
  if(wipe||baseline.wipe){
    // Written down first, so a failed attempt is finished by the next one.
    baseline.wipe=true;writeStateNow();
    await wipeCloud(uid);stillHere(uid);
  }
  let c=localChanges();
  if(anyChange(c)&&await cloudMoved(uid,c)){stillHere(uid);await mergeCloud(uid);renderAll();c=localChanges();}
  stillHere(uid);
  // Frozen before the first wait, so an edit made meanwhile stays pending.
  const settings=JSON.parse(JSON.stringify(state.settings)),sent=baselineOf(state,settings);
  c=JSON.parse(JSON.stringify(c));
  if(anyChange(c)){baseline.sent={rows:sent.rows,cash:sent.cash};writeStateNow();}
  await sendRecords(uid,c);
  if(c.settings||c.currency)await sendSettings(uid,settings,baseline.settings);
  stillHere(uid);
  baseline=sent;
  writeStateNow();
  await Promise.all([sendToday(uid),sendProfile(uid)]);
}

// What the rest of the app calls. A push already waiting for its turn covers this one too.
function pushToCloud(wipe){
  clearTimeout(pushTimer);
  if(wipe===true)return takeTurn(uid=>sendChanges(uid,true));
  if(!pushWaiting){
    const run=pushWaiting=takeTurn(uid=>{if(pushWaiting===run)pushWaiting=null;return sendChanges(uid);});
    run.then(()=>{if(pushWaiting===run)pushWaiting=null;});
  }
  return pushWaiting;
}
async function pullFromCloud(){
  firstPullStarted=true;
  await takeTurn(async uid=>{await mergeCloud(uid);renderAll();});
  if(supabaseUser&&!lastSyncError)await pushToCloud();
  if(!supabaseUser)return;
  // Recurring items wait for this, so an item another device already ran does not run twice.
  if(!window._firstPullDone){window._firstPullDone=true;runDueRecurs(true);}
  sharedLoad();
}
function schedulePush(){
  if(!supabaseUser||!baseline)return;
  markPending();
  clearTimeout(pushTimer);
  // Before the first pull there is nothing to compare with yet; it pushes when it is done.
  if(firstPullStarted||navigator.onLine===false)pushTimer=setTimeout(pushToCloud,700);
}
async function manualSync(){
  if(!supabaseUser){openAuthModal();return;}
  if(!navigator.onLine){
    updateSyncDot('offline');
    const n=pendingSyncCount();
    toast(n?'You are offline. '+n+' change'+(n===1?'':'s')+' will go up when you reconnect.':'You are offline. Everything is saved on this device.','error');
    return;
  }
  const slow=new Promise((_,no)=>setTimeout(()=>no(new Error('No answer after 20 seconds. Check your connection.')),20000));
  try{await Promise.race([pullFromCloud(),slow]);}catch(e){lastSyncError=e.message;updateSyncDot('error');}
  toast(lastSyncError?'Sync failed: '+lastSyncError:'Synced',lastSyncError?'error':'success');
}
// Back after five minutes: bring in what other devices did. Not under an open sheet.
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenAt=Date.now();return;}
  const away=hiddenAt&&Date.now()-hiddenAt>300000;hiddenAt=0;
  if(away&&supabaseUser&&navigator.onLine&&!document.body.classList.contains('modal-open'))pullFromCloud();
});
window.addEventListener('online',()=>{updateSyncDot(syncStatus);if(pendingSyncCount())schedulePush();});
window.addEventListener('offline',()=>updateSyncDot(syncStatus));

// WHAT IS WAITING
function markPending(){
  if(!supabaseUser||!baseline)return;
  const c=localChanges();
  KIND_NAMES.forEach(k=>{pendingSyncIds[k]=new Set([...c.changed[k].map(x=>x.id),...c.removed[k]]);});
  paintPendingBadges();updateSyncLabels();renderSyncCenter();
}
function clearPending(){KIND_NAMES.forEach(k=>pendingSyncIds[k].clear());paintPendingBadges();}
function pendingSyncCount(){return KIND_NAMES.reduce((n,k)=>n+pendingSyncIds[k].size,0);}
function isPendingSync(kind,id){return !!supabaseUser&&!!pendingSyncIds[kind]&&pendingSyncIds[kind].has(id);}
const PENDING_BADGE='<span class="unsynced-badge" title="Waiting to sync" aria-label="Waiting to sync"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 16.6A4.5 4.5 0 0 0 17.5 8h-1.3A7 7 0 1 0 4 14.9"/><polyline points="9 15 12 12 15 15"/><line x1="12" y1="12" x2="12" y2="21"/></svg><span class="unsynced-badge-lbl">Not synced</span></span>';
window.PENDING_BADGE=PENDING_BADGE;
function paintPendingBadges(){
  [['assets','assetId'],['debts','debtId'],['goals','goalId'],['spends','spendId'],['recurs','recurId']].forEach(([kind,key])=>{
    document.querySelectorAll('[data-'+key.replace('Id','-id')+']').forEach(node=>{
      const want=isPendingSync(kind,node.dataset[key]);
      if(want===node.classList.contains('unsynced'))return;
      node.classList.toggle('unsynced',want);
      const badge=node.querySelector(':scope > .unsynced-badge');
      if(want&&!badge)node.insertAdjacentHTML('afterbegin',PENDING_BADGE);
      else if(!want&&badge)badge.remove();
    });
  });
}
const dotIcon=(d,w=3)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const SYNC_LOOK={
  synced:[dotIcon('<polyline points="20 6 9 17 4 12"/>'),'All changes saved to your account'],
  syncing:[dotIcon('<path d="M21 12a9 9 0 1 1-6.2-8.6"/>'),'Syncing'],
  pending:[dotIcon('<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>'),'Changes waiting to upload'],
  offline:[dotIcon('<path d="M18 10h-1.3A8 8 0 0 0 9 4"/><path d="M3 3l18 18"/><path d="M6.7 8A8 8 0 0 0 9 20h9a5 5 0 0 0 3.6-8.5"/>',2.6),'Offline, changes are saved on this device'],
  error:[dotIcon('<line x1="12" y1="7" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'),'Sync failed, changes are safe on this device'],
};
function updateSyncDot(status){
  syncStatus=status;
  const dot=el('syncDot');
  if(dot){
    dot.style.display=supabaseUser?'':'none';
    const look=status==='syncing'?status:!navigator.onLine?'offline':status==='synced'&&pendingSyncCount()?'pending':status;
    const [icon,title]=SYNC_LOOK[look];
    dot.className='sync-dot '+look;dot.innerHTML=icon;dot.title=title;dot.setAttribute('aria-label',title);
  }
  updateSyncLabels();
}
function updateSyncLabels(){
  const time=lastSyncTime?lastSyncTime.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'never',pending=pendingSyncCount();
  const put=(id,text)=>{const n=el(id);if(n)n.textContent=text;return n;};
  put('acctLastSync','Last synced: '+time);put('syncCenterTime',time);
  const [word,colour]=!supabaseUser?['Offline','--text3']:syncStatus==='error'?['Sync error','--red']:syncStatus==='syncing'?['Syncing, '+time,'--text3']
    :pending?[pending+' pending','--accent']:['Synced, '+time,'--text3'];
  const sub=put('settingsSyncSub',word);if(sub)sub.style.color='var('+colour+')';
  const btn=el('settingsSyncBtn');if(btn)btn.classList.toggle('ico-spin',syncStatus==='syncing');
}
