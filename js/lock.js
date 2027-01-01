// APP LOCK: a four-digit PIN, kept on this device as a salted hash. The Android app adds
// fingerprint or face; the PIN stays the fallback.
const PIN_KEY='paisafolio_pin_hash',PIN_SALT_KEY='paisafolio_pin_salt',PIN_ATTEMPTS_KEY='paisafolio_pin_attempts';
const PBKDF2_ITERATIONS=210000,PIN_LEN=4;
let pinEntry='',pinFirstEntry='',pinMode=null,pinChanging=false,pinBusy=false,lockDismissable=false;

function hasWebCrypto(){return !!(window.crypto&&window.crypto.subtle&&window.crypto.getRandomValues);}
function bytesToHex(buf){return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');}
// Kept only so an existing v1 hash can still be verified once, then upgraded.
async function legacySha256Hex(str){
  if(!hasWebCrypto()){let h=0;for(let i=0;i<str.length;i++){h=(h*31+str.charCodeAt(i))|0;}return 'fallback_'+h;}
  return bytesToHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str)));
}
function getOrCreateSalt(){
  try{
    let s=localStorage.getItem(PIN_SALT_KEY);
    if(s&&/^[0-9a-f]{32}$/.test(s))return s;
    s=bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
    localStorage.setItem(PIN_SALT_KEY,s);
    return s;
  }catch(e){return null;}
}
// PBKDF2-SHA256: the salt stops precomputation; the iterations buy time.
async function derivePinHash(pin,saltHex){
  const salt=new Uint8Array((saltHex.match(/../g)||[]).map(h=>parseInt(h,16)));
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:PBKDF2_ITERATIONS,hash:'SHA-256'},key,256);
  return 'v2$'+PBKDF2_ITERATIONS+'$'+bytesToHex(bits);
}
// No early exit, so timing does not show how much matched.
function timingSafeEqual(a,b){
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function hasPinSet(){try{return !!localStorage.getItem(PIN_KEY);}catch(e){return false;}}
async function pinMatches(pin){
  let stored=null;try{stored=localStorage.getItem(PIN_KEY);}catch(e){}
  if(!stored)return false;
  const salt=hasWebCrypto()&&getOrCreateSalt();
  if(stored.startsWith('v2$')){try{return !!salt&&timingSafeEqual(await derivePinHash(pin,salt),stored);}catch(e){return false;}}
  if(!timingSafeEqual(await legacySha256Hex(pin),stored))return false;
  try{if(salt)localStorage.setItem(PIN_KEY,await derivePinHash(pin,salt));}catch(e){}
  return true;
}
function removePin(){
  try{localStorage.removeItem(PIN_KEY);localStorage.removeItem(PIN_SALT_KEY);}catch(e){}
  clearAttempts();nativeCall('setBioEnabled',false);
}

// WRONG TRIES: four are free, then 15s, 30s, 1, 2, 5 and at most 15 minutes.
const PIN_WAITS=[15e3,30e3,60e3,120e3,300e3,900e3];
function readAttempts(){
  try{const r=JSON.parse(localStorage.getItem(PIN_ATTEMPTS_KEY)||'{}');return{count:Number(r.count)||0,until:Number(r.until)||0};}
  catch(e){return{count:0,until:0};}
}
function clearAttempts(){try{localStorage.removeItem(PIN_ATTEMPTS_KEY);}catch(e){}}
function lockoutRemainingMs(){return Math.max(0,readAttempts().until-Date.now());}
function registerFailedAttempt(){
  const a=readAttempts();a.count++;
  if(a.count>PIN_LEN)a.until=Date.now()+PIN_WAITS[Math.min(a.count-5,PIN_WAITS.length-1)];
  try{localStorage.setItem(PIN_ATTEMPTS_KEY,JSON.stringify(a));}catch(e){}
  return a;
}
let _lockTick=0;
// Counts down on the screen and gives the keys back at zero.
function tickLockout(){
  clearTimeout(_lockTick);
  const ms=pinMode==='verify'?lockoutRemainingMs():0,s=Math.ceil(ms/1000),pad=el('lockKeypad');
  const waiting=pad.classList.contains('off');
  pad.classList.toggle('off',ms>0);
  pad.querySelectorAll('[data-digit]').forEach(b=>{b.disabled=ms>0;});
  if(ms>0){lockSay('Too many tries',`Try again in ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`);_lockTick=setTimeout(tickLockout,ms%1000||1000);}
  else if(waiting)lockSay(lockTitle(),'');
}

// THE SCREEN
function lockTitle(){return pinMode==='setup-confirm'?'Enter it again':pinMode==='setup-first'?(pinChanging?'Choose a new PIN':'Choose a PIN'):'Enter your PIN';}
function lockSay(title,msg,bad){
  el('lockTitle').textContent=title;
  const m=el('lockError');m.textContent=msg||'';m.classList.toggle('red',!!bad);
}
function lockView(recover){
  const s=el('lockScreen');s.classList.toggle('recover',recover);
  el('lockPinView').hidden=recover;el('lockRecoveryView').hidden=!recover;
}
function openLock(mode){
  const s=el('lockScreen');
  pinMode=mode;pinEntry=pinFirstEntry='';pinBusy=false;lockDismissable=mode!=='verify';
  s.classList.remove('leaving','lit');s.classList.add('open');s.setAttribute('aria-hidden','false');
  el('app').inert=true;
  el('lockCloseBtn').hidden=!lockDismissable;
  lockView(false);lockSay(lockTitle(),lockDismissable?'Four digits, for this device only':'');
  paintPin();syncLockBio();syncLockForgot();syncBodyScrollLock();tickLockout();
  s.focus({preventScroll:true});
}
function startPinSetup(isChange){pinChanging=!!isChange;openLock('setup-first');pushModalHistory();}
function showLockScreen(){openLock('verify');if(bioOn())setTimeout(lockBioUnlock,350);}
// The session can arrive after the lock is up, so this also runs when sign-in changes.
function syncLockForgot(){el('lockForgotBtn').hidden=pinMode!=='verify'||!supabaseUser;}
// `lit` is the way out after a right PIN: the summit catches the light as the screen lifts.
function hideLockScreen(lit){
  const s=el('lockScreen');clearTimeout(_lockTick);
  s.classList.remove('open');s.setAttribute('aria-hidden','true');pinMode=null;
  s.classList.toggle('lit',lit===true);s.classList.add('leaving');
  setTimeout(()=>{if(!s.classList.contains('open'))s.classList.remove('leaving','lit');},motionOff()?0:480);
  el('app').inert=false;syncBodyScrollLock();
  // Backing out of setup leaves no PIN, so the switch goes back to off.
  try{syncAppLockUI();}catch(e){}
}
function dismissLockScreen(){if(lockDismissable){hideLockScreen();popModalHistoryIfNeeded();}}
function unlock(){clearAttempts();_hiddenAt=null;paintPin();hideLockScreen(true);haptic('success');}

// Each digit is a camp on the way up; the fourth is the summit.
function paintPin(){
  const r=el('lockDots'),n=pinEntry.length;
  r.classList.remove('bad');r.dataset.n=n;
  r.setAttribute('aria-label',n+' of '+PIN_LEN+' digits entered');
}
function lockWrong(msg){
  const r=el('lockDots');pinEntry='';pinBusy=false;haptic('error');
  r.classList.remove('bad');void r.offsetWidth;r.classList.add('bad');
  setTimeout(()=>{if(r.classList.contains('bad'))paintPin();},420);
  if(msg)lockSay(lockTitle(),msg,true);
}
function lockKeyBackspace(){if(!pinEntry||pinBusy)return;pinEntry=pinEntry.slice(0,-1);paintPin();haptic('tap');}
async function lockKeyPress(d){
  if(pinBusy||!pinMode||pinEntry.length>=PIN_LEN||lockoutRemainingMs()&&pinMode==='verify')return;
  pinEntry+=d;paintPin();haptic('tap');
  if(pinEntry.length<PIN_LEN)return;
  pinBusy=true;
  if(pinMode==='setup-first'){
    pinFirstEntry=pinEntry;pinMode='setup-confirm';
    setTimeout(()=>{pinEntry='';pinBusy=false;paintPin();lockSay(lockTitle(),'So a slip does not lock you out');},220);
  }else if(pinMode==='setup-confirm')await savePin();
  else await checkPin();
}
async function savePin(){
  if(pinEntry!==pinFirstEntry){pinMode='setup-first';lockWrong('Those two did not match. Start again.');return;}
  // Without WebCrypto only a reversible hash is possible; refuse instead.
  const salt=hasWebCrypto()&&getOrCreateSalt();
  if(!salt){lockWrong(hasWebCrypto()?'This device would not save the PIN.':'App Lock needs a secure (https) connection.');return;}
  try{localStorage.setItem(PIN_KEY,await derivePinHash(pinEntry,salt));}
  catch(e){lockWrong('This device would not save the PIN.');return;}
  clearAttempts();hideLockScreen(true);popModalHistoryIfNeeded();renderSettings();haptic('success');toast('App Lock is on','success');
}
async function checkPin(){
  if(await pinMatches(pinEntry)){unlock();return;}
  const left=5-registerFailedAttempt().count;
  if(left<1){lockWrong();tickLockout();}
  else lockWrong(left<3?`Not the right PIN. ${plural(left,'try','tries')} left before a wait.`:'Not the right PIN');
}
// Tab goes round inside `host`. Sign-in and the tour use this too.
function trapTab(host,e){
  const f=[...host.querySelectorAll('button,input,a[href]')].filter(n=>!n.disabled&&n.offsetParent&&getComputedStyle(n).visibility!=='hidden');
  const i=f.indexOf(document.activeElement),to=i<0?(e.shiftKey?f.length-1:0):(i+(e.shiftKey?-1:1)+f.length)%f.length;
  e.preventDefault();if(f[to])f[to].focus();
}
// Digits, Backspace and Escape work from a keyboard, and nothing reaches the page behind.
window.addEventListener('keydown',e=>{
  const s=el('lockScreen');
  if(!s.classList.contains('open')||el('recoveryModal').classList.contains('open'))return;
  e.stopPropagation();
  if(e.key==='Tab'){trapTab(s,e);return;}
  const typing=e.target.tagName==='INPUT';
  if(e.key==='Escape'){typing?cancelLockRecovery():dismissLockScreen();return;}
  if(typing||e.ctrlKey||e.metaKey||e.altKey)return;
  if(/^\d$/.test(e.key))lockKeyPress(e.key);
  else if(e.key==='Backspace'){e.preventDefault();lockKeyBackspace();}
},true);

// FORGOTTEN PIN: the account password takes the PIN off this device.
function showLockRecovery(){
  lockView(true);lockSay('Confirm it is you','Your account password removes the PIN from this device');
  clearFieldErr('lockRecoveryError',el('lockRecoveryPass'));el('lockRecoveryPass').value='';
  setTimeout(()=>el('lockRecoveryPass').focus(),60);
}
function cancelLockRecovery(){lockView(false);pinEntry='';paintPin();lockSay(lockTitle(),'');tickLockout();el('lockScreen').focus();}
async function confirmLockRecovery(){
  const inp=el('lockRecoveryPass'),fail=m=>{showFieldErr('lockRecoveryError',m,inp);haptic('error');};
  clearFieldErr('lockRecoveryError',inp);
  if(!inp.value)return fail('Enter your password');
  if(!supabaseUser||!supabaseUser.email)return fail('No account is signed in on this device');
  await withBusy(el('lockRecoveryBtn'),'Checking\u2026',async()=>{
    const err=await passwordProblem(inp.value);
    if(err)return fail(err);
    removePin();hideLockScreen(true);renderSettings();haptic('success');toast('PIN removed from this device','success');
  });
}
// Also the way in for an account that only ever used Google and so has no password.
async function lockMailReset(btn){
  if(!supabaseUser||!supabaseUser.email)return;
  await withBusy(btn,'Sending\u2026',async()=>{
    const err=await sendResetLink(supabaseUser.email);
    if(err)showFieldErr('lockRecoveryError',err);
    else lockSay('Check your email','Open the link we sent to '+supabaseUser.email+', set a password, then type it here');
  });
}

// BIOMETRICS (Android app only)
function bioOn(){return hasPinSet()&&nativeCall('bioEnabled')===true&&nativeCall('bioStatus')===0;}
let _bioCb=null,_bioQuietUntil=0;
function nativeBio(title){return new Promise(r=>{if(!NATIVE||!NATIVE.bioPrompt||_bioCb){r(false);return;}_bioCb=r;try{NATIVE.bioPrompt(title);}catch(e){_bioCb=null;r(false);}});}
// The prompt pauses the activity; ignore that pause/resume so it can't relock.
window.pfBioResult=(ok)=>{const cb=_bioCb;_bioCb=null;_bioQuietUntil=Date.now()+1500;if(cb)cb(!!ok);};
function bioQuiet(){return !!_bioCb||Date.now()<_bioQuietUntil;}
function syncLockBio(){el('lockBioBtn').hidden=pinMode!=='verify'||!bioOn();}
async function lockBioUnlock(){
  if(pinMode!=='verify'||_bioCb)return;
  if(!await nativeBio('Unlock Paisafolio')||pinMode!=='verify')return;
  pinEntry='0'.repeat(PIN_LEN);unlock();
}
async function toggleBioUnlock(){
  if(!hasPinSet())return;
  const st=nativeCall('bioStatus');
  if(st===1){toast('Add a fingerprint or face in Android settings first','error');return;}
  if(st!==0)return;
  if(nativeCall('bioEnabled')===true){nativeCall('setBioEnabled',false);haptic('tap');toast('Biometric unlock turned off','success');}
  else{if(!await nativeBio('Confirm it\u2019s you'))return;nativeCall('setBioEnabled',true);haptic('success');toast('Biometric unlock is on','success');}
  syncAppLockUI();
}
function toggleHideRecents(){nativeCall('setHideRecents',nativeCall('hideRecents')!==true);haptic('tap');syncAppLockUI();}

// THE ROWS IN SETTINGS
function setSwitch(id,on){const t=el(id);if(!t)return;t.className='toggle'+(on?' on':'');t.setAttribute('aria-checked',on?'true':'false');}
const AUTO_LOCK=[['immediate','Immediately',0],['1min','After 1 minute',1],['5min','After 5 minutes',5],['15min','After 15 minutes',15]];
function syncAppLockUI(){
  const has=hasPinSet(),show=(id,on,as)=>{const n=el(id);if(n)n.style.display=on?as:'none';},say=(id,t)=>{const n=el(id);if(n)n.textContent=t;};
  const st=has?nativeCall('bioStatus'):undefined,bio=st===0&&nativeCall('bioEnabled')===true;
  setSwitch('tog-appLock',has);setSwitch('tog-bio',bio);setSwitch('tog-recents',nativeCall('hideRecents')===true);
  say('appLockSub',has?'On. This device asks for your PIN':'Off. Anyone with this device can open the app');
  say('bioSub',st===1?'Add a fingerprint or face in Android settings first':bio?'On. Your PIN still works':'Use your fingerprint or face instead of the PIN');
  show('changePinRow',has,'flex');show('autoLockRow',has,'block');show('bioRow',st===0||st===1,'flex');show('recentsRow',NATIVE&&NATIVE.setHideRecents,'flex');
  if(has&&el('autoLockWrap'))buildCustomSelect('autoLockWrap',AUTO_LOCK.map(([value,label])=>({value,label})),state.settings.autoLockDelay||'immediate',v=>{state.settings.autoLockDelay=v;saveState();});
}
async function onAppLockToggleClick(){
  if(!hasPinSet()){
    if(!supabaseUser&&!await askConfirm({title:'This PIN cannot be recovered',message:'You are not signed in, so a forgotten PIN cannot be reset. The only way back in would be to clear the app\u2019s data, and every record on this device with it.',confirmText:'Set a PIN',cancelText:'Go back',danger:false}))return;
    startPinSetup(false);return;
  }
  if(!await askConfirm({title:'Turn off App Lock?',message:'The PIN is removed from this device and the app opens without one.',confirmText:'Turn off'}))return;
  removePin();syncAppLockUI();haptic('tap');toast('App Lock turned off','success');
}

// WHEN TO LOCK
let _hiddenAt=null;
function checkAppLockOnLoad(){if(hasPinSet())showLockScreen();}
function lockOnReturn(){
  if(bioQuiet()||!hasPinSet()||pinMode)return;
  const wait=(AUTO_LOCK.find(a=>a[0]===(state.settings.autoLockDelay||'immediate'))||AUTO_LOCK[0])[2];
  if((_hiddenAt?(Date.now()-_hiddenAt)/60000:Infinity)>=wait)showLockScreen();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!bioQuiet())_hiddenAt=Date.now();return;}lockOnReturn();});
// The Android app reports pause and resume directly; WebView visibility events can lag.
window.pfNative=t=>{if(t==='pause'){if(!bioQuiet())_hiddenAt=Date.now();}else if(t==='resume'){lockOnReturn();refreshPays();syncPayRow();if(el('payModal').classList.contains('open'))drawPaySetup();}else if(t==='notif')autoNativePush();};
function syncNativeBars(){
  if(!NATIVE)return;
  requestAnimationFrame(()=>{const v=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if(/^#[0-9a-f]{6}$/i.test(v))nativeCall('setBars',v,document.documentElement.dataset.theme==='light');});
}

el('lockKeypad').insertAdjacentHTML('afterbegin',[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-digit onclick="lockKeyPress('${n}')">${n}</button>`).join(''));
