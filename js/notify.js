// NOTIFICATIONS (web push). Each device keeps its own subscription and choices in
// push_devices; the server sends with /api/notify (scheduled) and /api/admin.
const PUSH_TOKEN='pf_push_token';
const PUSH_KINDS=[
  ['pay','Payments to add','When an app you ticked shows a payment'],
  ['bills','Bills and recurring',t=>(t.early?t.early===1?'The day before and on':plural(t.early,'day')+' before and on':'On')+' the due day'],
  ['debts','Debts','Due dates and overdue reminders'],
  ['circle','Circle','Requests, shared debts and payments to confirm'],
  ['remind','Evening reminder',t=>'At '+hourText(t.evening)+' when nothing was added that day'],
  ['habits','Habits','Each evening: the ones not ticked yet'],
  ['daily','Daily summary','Each evening: net worth and today’s spending'],
  ['weekly','Weekly summary','Sunday evening: your week in money'],
  ['monthly','Monthly report','On the 1st: last month at a glance'],
  ['goals','Goals','When you pass 25%, 50%, 75% and 100%'],
  ['market','Big moves',t=>'When prices move your holdings '+t.move+'% or more in a day'],
  ['news','Announcements','News and messages from Paisafolio'],
];
let _pushPrefs={},_pushFor=null;
function pushToken(){try{return localStorage.getItem(PUSH_TOKEN)||'';}catch(e){return '';}}
function pushSupported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;}
// The Android app (2.2+) collects notifications itself; the WebView has no Web Push.
function nativePush(){return !!(window.PaisafolioAndroid&&typeof PaisafolioAndroid.pushToken==='function');}
function pushReady(){return !!pushToken()&&(nativePush()?PaisafolioAndroid.pushOn():pushSupported()&&Notification.permission==='granted');}
function askNativeNotif(){return new Promise(res=>{window.__pfNotif=ok=>{window.__pfNotif=null;res(!!ok);};PaisafolioAndroid.askNotif();});}
function notifMsg(t,err){const m=el('notifMsg');m.textContent=t||'';m.classList.toggle('red',!!err);}
function b64uBytes(s){const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4));return Uint8Array.from(b,c=>c.charCodeAt(0));}
// HOW THEY ARRIVE: this device's own choices, for all kinds or one. Kept with the device's row
// (the server needs them for browsers) and in the Android app, which makes the sound.
const NT_LEVELS=[['quiet','Quiet'],['normal','Normal'],['high','Important']];
const NT_LEVEL_SAY={quiet:'No sound. Waits in the list.',normal:'Makes a sound.',high:'Makes a sound and pops up on screen.'};
const NT_SOUNDS=[['default','Phone’s own'],['coin','Coin'],['bell','Bell'],['chime','Chime'],['drop','Drop'],['peak','Peak'],['none','No sound']];
const NT_VIBES=[['default','Phone’s own'],['off','Off'],['short','Short'],['double','Double'],['long','Long']];
const nativeStyle=()=>!!NATIVE&&typeof NATIVE.setNotifyStyle==='function';
const canStyle=()=>nativeStyle()||!nativePush();
const ntStyle=()=>_pushPrefs.style||(_pushPrefs.style={});
const ntOwn=k=>k==='all'?ntStyle().all||{}:(ntStyle().kinds||{})[k]||{};
const ntGet=(k,what,or)=>ntOwn(k)[what]||ntOwn('all')[what]||or;
const ntPaused=()=>Number(_pushPrefs.until)>Date.now();
// WHEN: the same on every device, so it lives in the synced settings.
function ntTimes(){return {morning:9,evening:20,early:1,move:5,...state.settings.notify};}
function hourText(h){return new Date(2026,0,1,h).toLocaleTimeString('en-US',{hour:'numeric'});}
function setNtTime(k,v){state.settings.notify={...state.settings.notify,[k]:+v};saveState();haptic('tap');drawNotif();}

let _ntSave=0,_ntOpen='';
function saveNotif(){
  if(nativeStyle())nativeCall('setNotifyStyle',JSON.stringify({...ntStyle(),until:_pushPrefs.until||0,...Object.fromEntries(PUSH_KINDS.filter(([k])=>_pushPrefs[k]===false).map(([k])=>['off_'+k,true]))}));
  clearTimeout(_ntSave);syncNotifSub();
  _ntSave=setTimeout(async()=>{
    try{const {error}=await sbClient.from('push_devices').update({prefs:_pushPrefs,updated_at:new Date().toISOString()}).eq('token',pushToken());if(error)throw error;notifMsg('');}
    catch(e){notifMsg('Could not save. Check your connection.',true);}
  },400);
}
function setNt(k,what,v,more){
  const s=ntStyle(),o={...ntOwn(k),[what]:v,...more};Object.keys(o).forEach(x=>{if(!o[x])delete o[x];});
  if(k==='all')s.all=o;else{s.kinds={...s.kinds,[k]:o};if(!Object.keys(o).length)delete s.kinds[k];}
  saveNotif();drawNotif();
}
function setNtLevel(k,v){haptic('tap');setNt(k,'level',v);}
function setNtVibe(k,v){if(nativeStyle())nativeCall('notifyPreview','',v||ntGet('all','vibe','default'));setNt(k,'vibe',v);}
function setNtQuiet(more){ntStyle().quiet={from:22,to:7,...ntStyle().quiet,...more};haptic('tap');saveNotif();drawNotif();}
function toggleNtHide(){ntStyle().hide=!ntStyle().hide;haptic('tap');saveNotif();drawNotif();}
function pauseNotif(ms){_pushPrefs.until=ms?Date.now()+ms:0;haptic('tap');saveNotif();drawNotif();}
function msToMorning(){const d=new Date();if(d.getHours()>=ntTimes().morning)d.setDate(d.getDate()+1);d.setHours(ntTimes().morning,0,0,0);return d-Date.now();}
function togglePushKind(k){_pushPrefs[k]=_pushPrefs[k]===false;haptic('tap');saveNotif();drawNotif();}
function openNtKind(k){_ntOpen=_ntOpen===k?'':k;haptic('tap');drawNotif();}
function tryNt(k){
  const [,name]=PUSH_KINDS.find(x=>x[0]===k);haptic('tap');
  nativeCall('notifyTry',k,name,'This is how it will look and sound.');
}

const ntSelect=(id,label,value,options,change)=>`<select class="auto-cat nt-sel" id="${id}" aria-label="${esc(label)}" onchange="${change}">${options.map(([v,l])=>`<option value="${esc(v)}"${String(v)===String(value)?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
const ntRow=(name,say,right)=>`<div class="nt-row"><span class="s-item-info"><span class="s-item-name">${name}</span>${say?`<span class="s-item-sub">${say}</span>`:''}</span>${right}</div>`;
const ntSwitch=(on,label,tap)=>`<button type="button" class="toggle${on?' on':''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" onclick="${tap}"></button>`;
const ntSeg=(k,value,options)=>`<div class="seg nt-seg" role="group" aria-label="Priority">${options.map(([v,l])=>`<button type="button" class="${value===v?'on':''}" aria-pressed="${value===v}" onclick="setNtLevel('${k}','${v}')">${l}</button>`).join('')}</div>`;
const ntSoundName=o=>o.soundName||(NT_SOUNDS.find(x=>x[0]===o.sound)||['','Your own'])[1];
// Priority, sound and vibration, for all (k = 'all') or one kind, where '' is the same as the rest.
function ntChoices(k){
  const own=ntOwn(k),all=k==='all',level=ntGet(k,'level','normal'),same=all?[]:[['','Same']];
  return `<div class="nt-lvl"><span class="s-item-info"><span class="s-item-name">Priority</span><span class="s-item-sub">${NT_LEVEL_SAY[level]}</span></span>${ntSeg(k,own.level||(all?'normal':''),[...same,...NT_LEVELS])}</div>`
    +(nativeStyle()&&level!=='quiet'?`<button type="button" class="nt-row nt-go" onclick="openNtSound('${k}')"><span class="s-item-name">Sound</span><span class="nt-val">${esc(own.sound||all?ntSoundName({sound:'default',...own}):'Same')}</span></button>`
      +ntRow('Vibration','',ntSelect('ntVibe-'+k,'Vibration',own.vibe||(all?'default':''),[...(all?[]:[['','Same']]),...NT_VIBES],`setNtVibe('${k}',this.value)`)):'');
}
function ntKind([k,name,when]){
  const say=typeof when==='function'?when(ntTimes()):when,want=_pushPrefs[k]!==false,open=want&&_ntOpen===k&&canStyle(),own=ntOwn(k);
  const mine=[own.level&&NT_LEVELS.find(x=>x[0]===own.level)[1],own.sound&&ntSoundName(own)].filter(Boolean).join(', ');
  return `<div class="nt-kind${open?' open':''}"><div class="nt-row"><button type="button" class="nt-name" ${want&&canStyle()?`aria-expanded="${open}" onclick="openNtKind('${k}')"`:'disabled'}><span class="s-item-info"><span class="s-item-name">${esc(name)}</span><span class="s-item-sub">${mine&&want?`<b>${esc(mine)}</b>`:esc(say)}</span></span></button>${ntSwitch(want,name,`togglePushKind('${k}')`)}</div>`
    +(open?`<div class="nt-more">${ntChoices(k)}${nativeStyle()?`<div class="pay-btns"><button type="button" class="ghost-btn" onclick="tryNt('${k}')">Try it</button><button type="button" class="ghost-btn" onclick="nativeCall('notifySystem','${k}')">More in Android</button></div>`:''}</div>`:'')+'</div>';
}
function drawNotif(){if(!el('notifBox').hidden)showNotif(true);}
// Off: what you would get. On: everything that can be set.
function showNotif(on){
  const box=el('notifBox'),body=box.parentElement,at=body.scrollTop,held=box.contains(document.activeElement)?document.activeElement.id:'',t=ntTimes();
  el('notifOn').hidden=on;
  const kinds=PUSH_KINDS.filter(([k])=>k!=='pay'||(nativeStyle()&&canReadPays())),part=(name,say,html)=>`<h3 class="nt-h">${name}${say?` <small>${say}</small>`:''}</h3><div class="panel">${html}</div>`;
  if(!on){box.innerHTML=part('What you would get','',kinds.map(([,name,when])=>ntRow(esc(name),esc(typeof when==='function'?when(t):when),'')).join(''));return;}
  const paused=ntPaused(),until=new Date(_pushPrefs.until),q=ntStyle().quiet||{},hours=(from,to)=>Array.from({length:to-from+1},(_,i)=>[from+i,hourText(from+i)]);
  const when=until.toDateString()===new Date().toDateString()?'':until.toLocaleDateString(dfLocale(),{weekday:'short'})+' ';
  box.innerHTML=`<div class="pay-state"><div class="sync-state ${paused?'amber':'green'}"><b>${paused?'Paused':'On for this device'}</b><small>${paused?'Until '+when+until.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'. Nothing is shown until then.':'Other devices keep their own sound and choices'}</small></div>${ntSwitch(true,'Notifications on this device','disablePush()')}</div>
    <div class="nt-pause">${paused?'<button type="button" class="preset-btn" onclick="pauseNotif(0)">Turn back on now</button>':`<span>Pause for</span><button type="button" class="preset-btn" onclick="pauseNotif(36e5)">1 hour</button><button type="button" class="preset-btn" onclick="pauseNotif(msToMorning())">Until ${esc(hourText(t.morning))}</button><button type="button" class="preset-btn" onclick="pauseNotif(6048e5)">1 week</button>`}</div>`
    +(canStyle()?part('How they arrive','',ntChoices('all')
      +ntRow('Quiet hours',q.on?'They still come, without a sound':'No sound at night',ntSwitch(!!q.on,'Quiet hours',`setNtQuiet({on:${!q.on}})`))
      +(q.on?`<div class="nt-row nt-hours"><span>From</span>${ntSelect('ntFrom','Quiet from',q.from,hours(0,23),'setNtQuiet({from:+this.value})')}<span>to</span>${ntSelect('ntTo','Quiet to',q.to,hours(0,23),'setNtQuiet({to:+this.value})')}</div>`:'')
      +(nativeStyle()?ntRow('Hide amounts on the lock screen','Shows only that something came',ntSwitch(!!ntStyle().hide,'Hide amounts on the lock screen','toggleNtHide()')):'')):'')
    +(nativeStyle()?'':`<p class="nt-note">${nativePush()?'Sound, priority and quiet hours come with the next app update.':'This browser plays its own sound. The Android app lets you choose one.'}</p>`)
    +part('What you get',canStyle()?'Tap a name to set it on its own':'',kinds.map(ntKind).join(''))
    +part('When','On all your devices',ntRow('Morning','Bills, debts, goals and big moves',ntSelect('ntMorning','Morning',t.morning,hours(5,12),"setNtTime('morning',this.value)"))
      +ntRow('Evening','Reminder, habits and summaries',ntSelect('ntEvening','Evening',t.evening,hours(16,22),"setNtTime('evening',this.value)"))
      +ntRow('Warn me before a due date','',ntSelect('ntEarly','Warn me before a due date',t.early,[[0,'On the day only'],[1,'1 day before'],[2,'2 days before'],[3,'3 days before'],[5,'5 days before'],[7,'A week before']],"setNtTime('early',this.value)"))
      +ntRow('A big move is','',ntSelect('ntMove','A big move is',t.move,[2,3,5,10,15,20].map(v=>[v,v+'% or more']),"setNtTime('move',this.value)")))
    +`<div class="set-pair nt-end"><button type="button" class="ghost-btn" onclick="testPush()">Send a test</button>${nativeStyle()?`<button type="button" class="ghost-btn" onclick="nativeCall('notifySystem','')">Android settings</button>`:''}</div>`;
  body.scrollTop=at;if(held&&el(held))el(held).focus({preventScroll:true});
}

// SOUND: tap to hear it. Sounds from the phone and audio files go through Android's own pickers.
let _ntFor='all';
function openNtSound(k){_ntFor=k;el('soundTitle').textContent=k==='all'?'Sound':PUSH_KINDS.find(x=>x[0]===k)[1]+' sound';drawNtSound();openModal('soundModal');}
function drawNtSound(){
  const k=_ntFor,own=ntOwn(k),now=own.sound||(k==='all'?'default':''),custom=/^content:/.test(now);
  const row=(v,l,say)=>`<button type="button" class="nt-row nt-pick" role="radio" aria-checked="${now===v}" onclick="pickNtSound('${jsAttr(v)}')"><span class="s-item-info"><span class="s-item-name">${esc(l)}</span>${say?`<span class="s-item-sub">${esc(say)}</span>`:''}</span><i>${now===v?svgIcon('check',18):''}</i></button>`;
  el('soundBody').innerHTML=`<p class="sheet-note">Tap one to hear it. If you hear nothing, turn up your phone’s notification volume.</p><div class="panel" role="radiogroup" aria-label="Sound">${k==='all'?'':row('','Same as the rest',ntSoundName({sound:'default',...ntOwn('all')}))}${custom?row(now,ntSoundName(own),'Yours'):''}${NT_SOUNDS.map(([v,l])=>row(v,l)).join('')}</div>
    <div class="pay-btns nt-own"><button type="button" class="ghost-btn" onclick="askNtSound('phone')">Sounds on this phone</button>${nativeCall('canPickFile')?`<button type="button" class="ghost-btn" onclick="askNtSound('file')">My own audio file</button>`:''}</div><p class="nt-note">A file is copied to your phone’s notification sounds. Up to 5 MB; a few seconds sounds best.</p>`;
}
function pickNtSound(v){
  const keep=v&&v===ntOwn(_ntFor).sound?ntOwn(_ntFor).soundName:'';
  nativeCall('notifyPreview',v||ntGet('all','sound','default'),'');haptic('tap');setNt(_ntFor,'sound',v,{soundName:keep});drawNtSound();
}
function askNtSound(from){
  window.__pfSound=(v,name)=>{window.__pfSound=null;if(!v)return;
    if(v==='failed'){toast('That file could not be used. Try an MP3, OGG or WAV under 5 MB.','error');return;}
    nativeCall('notifyPreview',v,'');setNt(_ntFor,'sound',v,{soundName:/^content:/.test(v)?String(name||'Your own').replace(/\.\w{2,4}$/,'').slice(0,40):''});drawNtSound();haptic('success');};
  nativeCall('pickSound',from,ntOwn(_ntFor).sound||'');
}
const NOTIF_BLOCKED='Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.';
async function openNotif(){
  if(!supabaseUser){openAuthModal();return;}
  const on=pushReady();
  _ntOpen='';notifMsg('');showNotif(on);openModal('notifModal');
  if(!nativePush()&&!pushSupported()){
    el('notifOn').hidden=true;
    notifMsg(window.PaisafolioAndroid?'Update the Paisafolio app to get notifications.'
      :/iphone|ipad/i.test(navigator.userAgent)?'On iPhone, first add Paisafolio to your Home Screen (Share, then Add to Home Screen), then open it from there.'
      :'This browser cannot show notifications.',true);
    return;
  }
  if(!nativePush()&&Notification.permission==='denied')notifMsg(NOTIF_BLOCKED,true);
  if(!on)return;
  try{
    const {data,error}=await sbClient.from('push_devices').select('prefs').eq('token',pushToken()).maybeSingle();if(error)throw error;
    _pushPrefs=(data&&data.prefs)||{};
    // The app's own copy is what makes the sound.
    if(nativeStyle())try{const {until,...mine}=JSON.parse(nativeCall('notifyStyle')||'{}');Object.keys(mine).forEach(k=>{if(k.startsWith('off_'))delete mine[k];});
      if(Object.keys(mine).length)_pushPrefs.style=mine;else if(_pushPrefs.style)saveNotif();}catch(e){}
    showNotif(!!data);
  }catch(e){notifMsg('Could not load your choices. Check your connection.',true);}
}
// Subscribes this browser with the server's current key and stores the device.
async function subscribePush(){
  if(nativePush())return saveDevice(PaisafolioAndroid.pushToken(),'android');
  const reg=await navigator.serviceWorker.ready;
  const key=(await (await fetch('/api/push')).json()).web;
  if(!key)throw new Error('Notifications are not set up on the server yet.');
  let sub=await reg.pushManager.getSubscription();
  if(sub){
    const cur=sub.options&&sub.options.applicationServerKey;
    const same=cur&&btoa(String.fromCharCode(...new Uint8Array(cur))).replace(/\+/g,'-').replace(/\//g, '_').replace(/=+$/, '') === key;
    if(!same){await sub.unsubscribe().catch(()=>{});sub=null;}
  }
  if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uBytes(key)});
  return saveDevice(JSON.stringify(sub),'web');
}
async function saveDevice(token,platform){
  const old=pushToken();
  if(old&&old!==token)await sbClient.from('push_devices').delete().eq('token',old).then(()=>{},()=>{});
  const row={token,user_id:supabaseUser.id,platform,tz_offset:-new Date().getTimezoneOffset(),updated_at:new Date().toISOString(),
    app_version:platform==='android'?String(nativeCall('version')||'').slice(0,20)||null:null};
  const {data:had}=await sbClient.from('push_devices').select('prefs').eq('token',token).maybeSingle();
  _pushPrefs=(had&&had.prefs)||_pushPrefs||{};
  let {error}=await sbClient.from('push_devices').upsert({...row,prefs:_pushPrefs});
  // Older databases without app_version: store the rest.
  if(error&&/app_version/.test(error.message||'')){delete row.app_version;({error}=await sbClient.from('push_devices').upsert({...row,prefs:_pushPrefs}));}
  if(error)throw new Error('Could not save this device.');
  // An app on Firebase no longer checks the inbox; drop this account's inbox-only rows
  // (43 characters). A phone that still needs one registers again when it opens.
  if(platform==='android'&&token.length>43)await sbClient.from('push_devices').delete().eq('platform','android').like('token','_'.repeat(43)).then(()=>{},()=>{});
  try{localStorage.setItem(PUSH_TOKEN,token);}catch(e){}
}
async function enablePush(){
  const btn=el('notifOn');btn.disabled=true;notifMsg('');
  try{
    if(nativePush()){
      if(!(await askNativeNotif())){notifMsg('Notifications are off for Paisafolio. Turn them on in Android Settings, Apps, Paisafolio, Notifications.',true);return;}
      await subscribePush();PaisafolioAndroid.setPush(true);
    }else{
      const perm=await Notification.requestPermission();
      if(perm!=='granted'){notifMsg(perm==='denied'?NOTIF_BLOCKED:'Notifications were not allowed.',true);return;}
      await subscribePush();
    }
    try{localStorage.removeItem('pf_notif_off');}catch(e){}
    showNotif(true);syncNotifSub();toast('Notifications are on','success');
  }catch(e){notifMsg(/permission|denied|registration/i.test(e.message||'')?'This browser refused push. Try Chrome, Edge or Firefox, or install Paisafolio to your home screen.':(e.message||'Could not turn on notifications.'),true);}
  finally{btn.disabled=false;}
}
async function disablePush(){
  try{localStorage.setItem('pf_notif_off','1');}catch(e){}
  await forgetPushDevice();
  showNotif(false);el('notifBox').parentElement.scrollTop=0;notifMsg('Turned off on this device.');syncNotifSub();
}
async function testPush(){
  try{
    const {data}=await sbClient.auth.getSession();
    const r=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:'{"action":"test"}'});
    const j=await r.json();
    if(!r.ok)throw new Error(j.error||'Could not send.');
    if(nativePush()) setTimeout(()=>PaisafolioAndroid.checkInbox(),800);
    notifMsg(j.skipped||(j.sent?'Sent. It should arrive in a few seconds.':'No device received it. Turn notifications off and on again.'),!j.sent);
  }catch(e){notifMsg(e.message,true);}
}
function syncNotifSub(){const v=el('notifVal');if(v)v.textContent=!supabaseUser?'Sign in first':!pushReady()?'Off':ntPaused()?'Paused':'On';}
// After sign-in: keep this device's row fresh (time zone, key changes), once per user.
async function refreshPushDevice(){
  syncNotifSub();
  const uid=supabaseUser&&supabaseUser.id;
  // The server dropped this phone (another one moved to instant push): register again.
  try{if(uid&&nativePush()&&pushToken()&&!pushReady()&&!localStorage.getItem('pf_notif_off'))localStorage.removeItem(PUSH_TOKEN);}catch(e){}
  if(uid&&nativePush()&&!pushToken())return autoNativePush();
  if(!uid||_pushFor===uid||!pushReady())return;
  _pushFor=uid;
  try{await subscribePush();}catch(e){_pushFor=null;}
}
// In the Android app, notifications turn on by themselves once Android allows them and
// someone is signed in, unless they were turned off in Settings. The app asks for the
// permission on first start (2.4.1+); older apps ask once here.
let _autoPush=false;
async function autoNativePush(){
  if(_autoPush||!supabaseUser||!nativePush()||pushToken())return;
  try{if(localStorage.getItem('pf_notif_off'))return;}catch(e){return;}
  _autoPush=true;
  try{
    let ok;
    if(typeof PaisafolioAndroid.notifAllowed==='function') ok=PaisafolioAndroid.notifAllowed();
    else{
      try{if(localStorage.getItem('pf_notif_asked'))return;localStorage.setItem('pf_notif_asked','1');}catch(e){return;}
      ok=await askNativeNotif();
    }
    if(!ok)return;
    await subscribePush();PaisafolioAndroid.setPush(true);syncNotifSub();
    toast('Notifications are on. Change them in Settings.','success');
  }catch(e){}finally{_autoPush=false;}
}
async function forgetPushDevice(){
  const token=pushToken();
  if(!token||!sbClient)return;
  await sbClient.from('push_devices').delete().eq('token',token).then(()=>{},()=>{});
  if(nativePush()) PaisafolioAndroid.setPush(false);
  else try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe();}catch(e){}
  try{localStorage.removeItem(PUSH_TOKEN);}catch(e){}
  _pushFor=null;
}

// ANNOUNCEMENTS: the newest live one shows on Home until dismissed (per device).
const ANN_SEEN='pf_ann_seen';
let _annLoadedFor=null,_annId=0;
async function loadAnnouncement(){
  const b=el('annBanner');
  if(!b)return;
  const uid=supabaseUser&&supabaseUser.id;
  if(!uid||!sbClient){_annLoadedFor=null;b.hidden=true;return;}
  if(_annLoadedFor===uid)return;
  _annLoadedFor=uid;
  try{
    const {data}=await sbClient.from('announcements').select('id,title,body').order('created_at',{ascending:false}).limit(1);
    const a=data&&data[0];
    let seen=0;try{seen=Number(localStorage.getItem(ANN_SEEN))||0;}catch(e){}
    if(!a||a.id<=seen){b.hidden=true;return;}
    _annId=a.id;el('annTitle').textContent=a.title;el('annBody').textContent=a.body||'';
    el('annBody').style.display=a.body?'':'none';
    b.hidden=false;
  }catch(e){_annLoadedFor=null;}
}
function dismissAnnouncement(){
  try{localStorage.setItem(ANN_SEEN,String(_annId));}catch(e){}
  el('annBanner').hidden=true;haptic('tap');
}
