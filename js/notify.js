// NOTIFICATIONS (web push). Each device keeps its own subscription and choices in
// push_devices; the server sends with /api/notify (scheduled) and /api/admin.
const PUSH_TOKEN='pf_push_token';
const PUSH_KINDS=[
  ['bills','Bills and recurring','The day before and on the due day'],
  ['debts','Debts','Due dates and overdue reminders'],
  ['circle','Circle','Requests, shared debts and payments to confirm'],
  ['remind','Evening reminder','At 8 when nothing was added that day'],
  ['daily','Daily summary','Each evening: net worth and today’s spending'],
  ['weekly','Weekly summary','Sunday evening: your week in money'],
  ['monthly','Monthly report','On the 1st: last month at a glance'],
  ['goals','Goals','When you pass 25%, 50%, 75% and 100%'],
  ['market','Big moves','When prices move your holdings 5% or more in a day'],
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
// Off: what you would get. On: a switch for each.
function showNotif(on){
  el('notifOn').hidden=on;el('notifKinds').hidden=!on;
  el('notifKindList').innerHTML=PUSH_KINDS.map(([k,name,when])=>{
    const text=`<span class="s-item-info"><span class="s-item-name">${esc(name)}</span><span class="s-item-sub">${esc(when)}</span></span>`,want=_pushPrefs[k]!==false;
    return on?`<button class="s-item" onclick="togglePushKind('${k}')">${text}<span class="toggle${want?' on':''}" id="tog-push-${k}" role="switch" aria-checked="${want}"></span></button>`
      :`<div class="s-item s-item-static">${text}</div>`;}).join('');
}
const NOTIF_BLOCKED='Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.';
async function openNotif(){
  if(!supabaseUser){openAuthModal();return;}
  const on=pushReady();
  notifMsg('');showNotif(on);openModal('notifModal');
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
    showNotif(!!data);
  }catch(e){notifMsg('Could not load your choices. Check your connection.',true);}
}
async function togglePushKind(k){
  const was=_pushPrefs[k]!==false;_pushPrefs={..._pushPrefs,[k]:!was};
  setSwitch('tog-push-'+k,_pushPrefs[k]);haptic('tap');
  try{const {error}=await sbClient.from('push_devices').update({prefs:_pushPrefs,updated_at:new Date().toISOString()}).eq('token',pushToken());if(error)throw error;notifMsg('');}
  catch(e){_pushPrefs={..._pushPrefs,[k]:was};setSwitch('tog-push-'+k,was);notifMsg('Could not save. Check your connection.',true);}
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
  showNotif(false);notifMsg('Turned off on this device.');syncNotifSub();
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
function syncNotifSub(){const v=el('notifVal');if(v)v.textContent=!supabaseUser?'Sign in first':pushReady()?'On':'Off';}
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
