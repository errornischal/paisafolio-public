// ACCOUNT: signing in, the account sheet, the name, username, email and password forms, the photo.

// A button that is working: shows what it is doing and cannot be pressed twice.
async function withBusy(btn,label,fn){
  const was=btn.textContent;
  btn.disabled=true;btn.setAttribute('aria-busy','true');btn.textContent=label;
  try{return await fn();}
  finally{btn.disabled=false;btn.removeAttribute('aria-busy');btn.textContent=was;}
}
// The error goes under the field it is about. Habits uses these two as well.
function showFieldErr(id,msg,input){
  const e=el(id);if(!e)return;
  e.textContent=msg;e.classList.add('show');
  if(input){input.classList.remove('input-error');void input.offsetWidth;input.classList.add('input-error');input.setAttribute('aria-invalid','true');}
}
function clearFieldErr(id,input){
  const e=el(id);if(e){e.classList.remove('show');e.textContent='';}
  if(input){input.classList.remove('input-error');input.removeAttribute('aria-invalid');}
}
const fieldFail=(id,msg)=>{showFieldErr(id+'Err',msg,el(id));haptic('error');};
function clearErrs(form){form.querySelectorAll('.auth-field-err').forEach(e=>{e.classList.remove('show');e.textContent='';});form.querySelectorAll('.input-error').forEach(i=>{i.classList.remove('input-error');i.removeAttribute('aria-invalid');});}
// Each check is [field, problem or falsy]; the first problem gets the focus.
function checkFields(checks){
  const bad=checks.filter(c=>c[1]);
  bad.forEach(([id,msg])=>showFieldErr(id+'Err',msg,el(id)));
  if(bad.length){el(bad[0][0]).focus();haptic('error');}
  return !bad.length;
}
const isValidEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const emailProblem=v=>!v?'Enter your email':!isValidEmail(v)&&'That does not look like an email address';
function togglePw(btn){
  const inp=btn.previousElementSibling,show=inp.type==='password';
  inp.type=show?'text':'password';
  btn.setAttribute('aria-pressed',show);btn.setAttribute('aria-label',show?'Hide password':'Show password');inp.focus();
}
// Says what is missing, not a score.
function newPasswordHint(v){
  if(v.length<8)return[false,v?plural(8-v.length,'more character'):'At least 8 characters'];
  const add=[[/\d/,'a number'],[/[^A-Za-z0-9]/,'a symbol'],[/[A-Z]/,'a capital letter']].filter(([re])=>!re.test(v)).map(a=>a[1]);
  return add.length>1&&v.length<14?[true,'Good enough. '+add[0].replace(/^a/,'A')+' would make it stronger']:[true,'Strong'];
}
function paintNewPassword(id,againId){
  const v=el(id).value,again=el(againId).value,[ok,txt]=newPasswordHint(v),h=el(id+'Hint'),h2=el(againId+'Hint');
  h.textContent=txt;h.classList.toggle('ok',ok);
  h2.textContent=again?(again===v?'Same as above':v.startsWith(again)?'So far so good':'Not the same as above'):'';h2.classList.toggle('ok',!!again&&again===v);
  if(ok)clearFieldErr(id+'Err',el(id));
  if(again===v)clearFieldErr(againId+'Err',el(againId));
}

// SIGN IN, CREATE ACCOUNT, RESET, MAIL SENT: four views of one screen.
const AUTH_VIEWS={
  login:{form:'authLoginForm',title:'Sign in',sub:'Your records on every device you use',focus:'authLoginEmail'},
  register:{form:'authRegForm',title:'Create an account',sub:'Free. Your records follow you to any device',focus:'authRegName'},
  forgot:{form:'authForgotForm',title:'Reset your password',sub:'We send a link to set a new one',focus:'authForgotEmail'},
  mail:{form:'authMailSent',title:'Check your email',focus:'authMailDone'},
};
const FINE_POINTER=matchMedia('(hover:hover) and (pointer:fine)');
let authMail={kind:'signup',email:''};
function openAuthModal(required){
  const m=el('authModal'),was=m.classList.contains('open');
  authRequired=!!required;
  el('authCloseBtn').hidden=el('authSkip').hidden=authRequired;
  m.classList.add('open');m.setAttribute('aria-hidden','false');m.scrollTop=0;
  switchAuthTab('login');syncBodyScrollLock();
  if(!required&&!was)pushModalHistory();
  if(location.protocol==='file:')fieldFail('authLoginPassword',sbClientMissingMsg());
}
function closeAuthModal(){
  const m=el('authModal');
  // Runs on every restored session too, so do nothing when the screen is not up.
  if(authRequired||!m.classList.contains('open'))return;
  m.classList.remove('open');m.setAttribute('aria-hidden','true');
  syncBodyScrollLock();popModalHistoryIfNeeded();
}
function switchAuthTab(view){
  const v=AUTH_VIEWS[view],m=el('authModal'),typed=['authLoginEmail','authRegEmail','authForgotEmail'].map(id=>el(id).value).find(Boolean)||'';
  Object.entries(AUTH_VIEWS).forEach(([k,o])=>{el(o.form).hidden=k!==view;});
  el('authEntry').hidden=view==='forgot'||view==='mail';
  [['authTabLogin','login'],['authTabReg','register']].forEach(([id,k])=>{el(id).classList.toggle('on',k===view);el(id).setAttribute('aria-selected',k===view);});
  el('authTitle').textContent=v.title;
  if(v.sub)el('authSubText').textContent=v.sub;
  clearErrs(m);
  // An address typed in one view is there in the next.
  if(/Email$/.test(v.focus)&&!el(v.focus).value)el(v.focus).value=typed;
  if(view==='register'){if(!el('authRegEmail').value)el('authRegEmail').value=typed;paintNewPassword('authRegPassword','authRegPassword2');}
  // On a phone the keyboard would cover half the screen before anything was read.
  const to=FINE_POINTER.matches?el(v.focus):m.querySelector('.auth-card');
  setTimeout(()=>to.focus({preventScroll:true}),60);
}
// The two emails the app sends both end on the same screen.
function showMailSent(kind,email){
  authMail={kind,email};
  el('authSubText').textContent=(kind==='signup'?'We sent a link to ':'If there is an account for it, a link went to ')+email;
  el('authMailSteps').innerHTML=(kind==='signup'?['Open the email from Paisafolio','Press the link that confirms your address','Come back here and sign in']:['Open the email from Paisafolio','Press the link and choose a new password','You are signed in from there']).map(t=>`<li>${t}</li>`).join('')+'<li class="aside">Nothing after a minute? Look in the spam folder.</li>';
  switchAuthTab('mail');
}
function sbClientMissingMsg(){
  if(location.protocol==='file:')return 'Sign-in does not work when the page is opened as a file. Open the site over https.';
  return window.supabase?'Sign-in is not available right now. Reload the page.':'The sign-in library did not load. Reload the page.';
}
const AUTH_ERRORS=[
  [/invalid login|invalid credentials/i,'That email and password do not match. If you signed up with Google, use the Google button.'],
  [/already (been )?registered/i,'That email already has an account. Sign in instead.'],
  [/rate limit|too many|security purposes/i,'Too many tries. Wait a minute and try again.'],
  [/different from the old/i,'That is the password you already have.'],
  [/network|fetch|timeout|connection/i,'Could not reach the server. Check your connection and try again.'],
];
const isOfflineError=e=>!navigator.onLine||/fetch|network|timeout|connection/i.test((e&&e.message)||'');
function authProblem(e){
  const m=String((e&&e.message)||e||'');
  return !navigator.onLine?'You are offline. This needs a connection.':(AUTH_ERRORS.find(([re])=>re.test(m))||[])[1]||m||'That did not work. Try again.';
}

async function doLogin(){
  const form=el('authLoginForm'),email=el('authLoginEmail').value.trim(),password=el('authLoginPassword').value;
  clearErrs(form);
  if(!checkFields([['authLoginEmail',emailProblem(email)],['authLoginPassword',!password&&'Enter your password']]))return;
  if(!sbClient)return fieldFail('authLoginPassword',sbClientMissingMsg());
  const btn=el('authLoginBtn');
  await withBusy(btn,'Signing in\u2026',async()=>{
    try{
      markInteractiveSignIn();
      const ready=signInReadyPromise(),{error}=await sbClient.auth.signInWithPassword({email,password});
      if(error)throw error;
      btn.textContent='Loading your records\u2026';
      // The auth listener pulls and renders; wait for it, at most 8 seconds.
      await Promise.race([ready,new Promise(r=>setTimeout(r,8000))]);
      el('authLoginPassword').value='';closeAuthModal();
    }catch(e){
      if(/not confirmed/i.test(e.message||''))showMailSent('signup',email);
      else fieldFail('authLoginPassword',authProblem(e));
    }
  });
}
async function doRegister(){
  const form=el('authRegForm'),name=el('authRegName').value.trim().replace(/\s+/g,' '),email=el('authRegEmail').value.trim(),password=el('authRegPassword').value;
  clearErrs(form);
  if(!checkFields([
    ['authRegName',!name?'Enter your name':name.length<2&&'That is a little short'],
    ['authRegEmail',emailProblem(email)],
    ['authRegPassword',password.length<8&&'Use at least 8 characters'],
    ['authRegPassword2',password!==el('authRegPassword2').value&&'The two passwords are not the same'],
  ]))return;
  if(!sbClient)return fieldFail('authRegPassword2',sbClientMissingMsg());
  await withBusy(el('authRegBtn'),'Creating your account\u2026',async()=>{
    try{
      markInteractiveSignIn();
      // full_name is where Google puts it too.
      const {data,error}=await sbClient.auth.signUp({email,password,options:{data:{full_name:name,name}}});
      if(error)throw error;
      // For an address that is already confirmed the server answers with a user that has no way in.
      const u=data&&data.user;
      if(u&&!data.session&&Array.isArray(u.identities)&&!u.identities.length)throw new Error('already registered');
      state.settings.displayName=name;saveState();
      el('authRegPassword').value=el('authRegPassword2').value='';
      if(data&&data.session){_verifyBannerHidden=false;closeAuthModal();toast('Account created. Confirm your email when you get a moment.','success');updateAuthUI();}
      else showMailSent('signup',email);
    }catch(e){fieldFail(/already (been )?registered/i.test(e.message||'')?'authRegEmail':'authRegPassword2',authProblem(e));}
  });
}
// Null when sent, else what went wrong. Never says whether the address has an account.
async function sendResetLink(email){
  if(!sbClient)return sbClientMissingMsg();
  try{
    // The link comes back to this page, which opens the new-password sheet.
    const {error}=await sbClient.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
    return error?authProblem(error):null;
  }catch(e){return authProblem(e);}
}
async function sendConfirmLink(email){
  if(!sbClient)return sbClientMissingMsg();
  try{const {error}=await sbClient.auth.resend({type:'signup',email});return error?authProblem(error):null;}
  catch(e){return authProblem(e);}
}
async function doForgot(){
  const email=el('authForgotEmail').value.trim();
  clearErrs(el('authForgotForm'));
  if(!checkFields([['authForgotEmail',emailProblem(email)]]))return;
  await withBusy(el('authForgotBtn'),'Sending\u2026',async()=>{
    const err=await sendResetLink(email);
    err?fieldFail('authForgotEmail',err):showMailSent('reset',email);
  });
}
async function resendAuthMail(btn){
  let err;
  await withBusy(btn,'Sending\u2026',async()=>{err=await (authMail.kind==='signup'?sendConfirmLink:sendResetLink)(authMail.email);});
  toast(err||'Sent again to '+authMail.email,err?'error':'success');
  if(!err){btn.disabled=true;setTimeout(()=>{btn.disabled=false;},30000);}
}
// Enter moves on to the next empty field; on the last one it submits the form.
function setupAuthKeyListeners(){
  document.querySelectorAll('#authModal form input').forEach(inp=>{
    inp.addEventListener('input',()=>clearFieldErr(inp.id+'Err',inp));
    inp.addEventListener('keydown',e=>{
      if(e.key!=='Enter')return;
      const all=[...inp.form.querySelectorAll('input')],next=all.slice(all.indexOf(inp)+1).find(n=>!n.value);
      if(next&&inp.value){e.preventDefault();next.focus();}
    });
  });
  ['authRegPassword','authRegPassword2'].forEach(id=>el(id).addEventListener('input',()=>paintNewPassword('authRegPassword','authRegPassword2')));
  el('authTabLogin').parentElement.addEventListener('keydown',e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    e.preventDefault();switchAuthTab(e.key==='ArrowLeft'?'login':'register');
  });
}
// While sign-in is up, Tab stays inside it and no page shortcut fires behind it.
window.addEventListener('keydown',e=>{
  const m=el('authModal');
  if(!m.classList.contains('open')||el('lockScreen').classList.contains('open'))return;
  if(e.key==='Tab')trapTab(m,e);
  else if(e.key==='Escape')closeAuthModal();
  else if(e.target.tagName!=='INPUT'||e.ctrlKey||e.metaKey){if(e.target.closest('[role=tablist]'))return;e.stopPropagation();return;}
  else return;
  e.stopPropagation();
},true);

// CONFIRMING THE EMAIL. Google addresses come confirmed; others are once the link is pressed.
let _verifyBannerHidden=false,_verifyChecking=false,_verifySentAt=0;
const VERIFY_WAIT=60000;
function emailVerified(){return !supabaseUser||!!(supabaseUser.email_confirmed_at||supabaseUser.confirmed_at);}
function dismissVerifyBanner(){_verifyBannerHidden=true;syncVerifyUI();haptic('tap');}
function syncVerifyUI(){
  // Signing out resets the dismissal for the next account.
  if(!supabaseUser){_verifyBannerHidden=false;_verifySentAt=0;}
  const open=!emailVerified(),banner=el('verifyBanner'),row=el('verifySettingsRow');
  if(banner)banner.hidden=!open||_verifyBannerHidden;
  if(row)row.style.display=open?'':'none';
}
// The link opens in another tab, so ask again when this one comes back.
async function recheckEmailVerified(){
  if(_verifyChecking||!sbClient||emailVerified())return;
  _verifyChecking=true;
  try{
    const {data}=await sbClient.auth.refreshSession(),u=data&&(data.user||(data.session&&data.session.user));
    if(u)supabaseUser=u;
    if(emailVerified()){toast('Your email is confirmed','success');updateAuthUI();renderProfile();}
  }catch(e){}   // offline or refused: asked again next time
  finally{_verifyChecking=false;syncVerifyUI();}
}
// From the Home banner, the Settings row and the account sheet.
async function resendVerifyEmail(btn){
  if(!supabaseUser||!supabaseUser.email)return;
  const wait=VERIFY_WAIT-(Date.now()-_verifySentAt);
  if(wait>0){toast('Just sent one. Try again in '+Math.ceil(wait/1000)+' seconds','error');return;}
  const send=()=>sendConfirmLink(supabaseUser.email);
  // The Settings row holds more than a label, so only plain buttons change their text.
  const err=btn&&!btn.children.length?await withBusy(btn,'Sending\u2026',send):await send();
  if(!err)_verifySentAt=Date.now();
  const sub=el('verifySettingsSub');
  if(sub&&!err)sub.textContent='Link sent. Open it from your inbox, then come back.';
  toast(err||'Link sent to '+supabaseUser.email,err?'error':'success');
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheckEmailVerified();});
window.addEventListener('focus',recheckEmailVerified);

// WHO THIS IS
function displayName(){
  const custom=((state.settings&&state.settings.displayName)||'').trim(),meta=(supabaseUser&&supabaseUser.user_metadata)||{},email=(supabaseUser&&supabaseUser.email)||'';
  return custom||(meta.full_name||meta.name||'').trim()||email.split('@')[0]||'Your account';
}
const initialOf=name=>((name||'?').trim()[0]||'?').toUpperCase();
function hasIdentity(provider){const ids=(supabaseUser&&supabaseUser.identities)||[];return Array.isArray(ids)&&ids.some(i=>i&&i.provider===provider);}
// Supabase calls an email and password login an 'email' identity.
// A password added to a Google account leaves no identity behind, so the server is asked too.
let _pwSet=null;
function hasPasswordLogin(){return hasIdentity('email')||_pwSet===true;}
async function loadPasswordSet(){
  if(!sbClient||!supabaseUser||hasIdentity('email'))return;
  const id=supabaseUser.id,{data,error}=await sbClient.rpc('has_password');
  if(error||!supabaseUser||supabaseUser.id!==id||data===_pwSet)return;
  _pwSet=data;if(el('profileModal').classList.contains('open'))renderProfile();
}
// Null when the password is right, else what to say.
async function passwordProblem(password){
  if(!sbClient||!supabaseUser)return 'You are not signed in.';
  try{
    const {data,error}=await sbClient.auth.signInWithPassword({email:supabaseUser.email,password});
    if(error)return /invalid/i.test(error.message||'')?'That password is not right':authProblem(error);
    return data&&data.user?null:'That password is not right';
  }catch(e){return authProblem(e);}
}
async function refreshUser(){const {data}=await sbClient.auth.getUser();if(data&&data.user)supabaseUser=data.user;}

// THE ACCOUNT SHEET
function openAuthOrAccount(){
  if(!supabaseUser){openAuthModal(false);return;}
  renderProfile();updateSyncLabels();openModal('accountModal');
}
function openSyncCenter(){renderSyncCenter();openModal('syncCenterModal');}
const ACCT_CLOUD='<path d="M17.5 19H8a5.5 5.5 0 1 1 1.6-10.8A5 5 0 0 1 19 10.1a4.5 4.5 0 0 1-1.5 8.9z"/>';
const SYNC_WORDS={
  ok:['Everything is saved',ACCT_CLOUD+'<path d="m9.5 13.5 2 2 3.5-3.7"/>'],
  wait:['Waiting to upload',ACCT_CLOUD+'<path d="M12.5 16v-5M10.3 13l2.2-2.2 2.2 2.2"/>'],
  off:['You are offline',ACCT_CLOUD+'<path d="M4 3l17 18"/>'],
  bad:['The last sync failed',ACCT_CLOUD+'<path d="M12.5 10.5v3M12.5 16.2v.1"/>'],
};
function syncLine(){
  const n=pendingChangeCount(),kind=!navigator.onLine?'off':syncStatus==='error'?'bad':n?'wait':'ok';
  const at=lastSyncTime?'Last synced '+lastSyncTime.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Not synced yet on this device';
  return {kind,title:SYNC_WORDS[kind][0],ico:SYNC_WORDS[kind][1],sub:n?plural(n,'change')+' only on this device':kind==='bad'?(lastSyncError||at):at};
}
async function acctSyncNow(btn){await withBusy(btn,'Syncing\u2026',manualSync);renderProfile();}
const acctRow=(label,value,fn,extra)=>`<button class="s-item acct-row" onclick="${fn}"><span class="acct-k">${label}</span><span class="acct-v">${value}</span>${extra||''}<span class="acct-chev">${svgIcon('chevron',16)}</span></button>`;
function renderProfile(){
  if(!supabaseUser)return;
  const box=el('acctBody'),email=supabaseUser.email||'',s=syncLine(),pw=hasPasswordLogin(),g=hasIdentity('google'),user=state.settings.username;
  const since=supabaseUser.created_at?new Date(supabaseUser.created_at):null;
  const count=[[state.assets,'holding'],[state.transactions,'entry','entries'],[state.debts,'debt'],[state.goals,'goal']].map(([l,one,many])=>plural((l||[]).length,one,many)).join(' · ');
  box.innerHTML=`<div class="acct-side">
    <div class="acct-who">
      <button class="acct-photo" onclick="profilePhotoAction()" aria-label="${avatarSrc()?'Change your photo':'Add a photo'}"><span class="acct-avatar-lg" id="acctAvatarLg"></span><i aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg></i></button>
      <div><div class="acct-name">${esc(displayName())}</div><div class="acct-plan">${user?'@'+esc(user):esc(email)}</div></div>
    </div>
    <p class="acct-facts">${count}${since&&!isNaN(since)?`<br>Here since ${since.toLocaleDateString('en',{month:'long',year:'numeric'})}`:''}</p>
  </div>
  <div class="acct-main">
    <div class="panel acct-sync ${s.kind}">
      <button class="acct-sync-main" onclick="openSyncCenter()"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" aria-hidden="true">${s.ico}</svg><span><b>${s.title}</b><small>${esc(s.sub)}</small></span></button>
      <button class="bill-run" onclick="acctSyncNow(this)">Sync now</button>
    </div>
    <h3 class="sheet-section-lbl">You</h3>
    <div class="panel acct-list">${acctRow('Name',esc(displayName()),'openChangeDisplayName()')}${acctRow('Username',user?'@'+esc(user):'Pick one','openChangeUsername()')}</div>
    <h3 class="sheet-section-lbl">How you sign in</h3>
    <div class="panel acct-list">${acctRow('Email',esc(email||'Not set'),'openChangeEmail()')}
      ${emailVerified()?'':'<div class="s-item acct-unsure"><span>This email is not confirmed yet</span><button class="bill-run" onclick="resendVerifyEmail(this)">Send link</button></div>'}
      ${acctRow('Password',pw?'Change it':_pwSet==null?'':'Add one','openChangePassword()')}
      <div class="s-item acct-row"><span class="acct-k">Google</span><span class="acct-v">${g?(pw||_pwSet==null?'Connected':'Connected, your only way in'):'Not connected'}</span>${g&&!hasIdentity('email')?'':`<button class="bill-run" onclick="toggleGoogleLink()">${g?'Disconnect':'Connect'}</button>`}</div></div>
    <h3 class="sheet-section-lbl">Sharing</h3>
    <div class="panel acct-list">${acctRow('Circle','<span id="profCircleSub"></span>','openCircle()','<span class="s-badge" id="circleReqBadge" hidden></span>')}</div>
  </div>
  <div class="acct-end"><button class="ghost-btn" onclick="signOut()">Sign out</button><button class="front-link" onclick="askDeleteAccount()">Delete this account</button></div>`;
  paintAvatar(el('acctAvatarLg'),displayName());
  syncCircleBadge();circleLoad().then(syncCircleBadge);
}
// Accounts are removed by hand, as the privacy policy says.
async function askDeleteAccount(){
  const email=supabaseUser&&supabaseUser.email;
  if(!email||!await askConfirm({title:'Delete this account?',message:'Write to us from '+email+'. The account and every record in it are deleted within 30 days. To empty it right away, use Clear all data in Settings.',confirmText:'Write the email',cancelText:'Keep it'}))return;
  location.href='mailto:paisafolio@gmail.com?subject='+encodeURIComponent('Delete my Paisafolio account')+'&body='+encodeURIComponent('Please delete the account for '+email+' and everything in it.');
}
function toggleGoogleLink(){return hasIdentity('google')?unlinkGoogle():linkGoogle();}
async function linkGoogle(){
  if(!sbClient||!navigator.onLine){toast(sbClient?'You are offline':sbClientMissingMsg(),'error');return;}
  try{
    // Leaves for Google and comes back signed in.
    const {error}=await sbClient.auth.linkIdentity({provider:'google',options:{redirectTo:location.origin+location.pathname}});
    if(error)throw error;
  }catch(e){toast(/manual linking|not enabled/i.test(e.message||'')?'Connecting Google is switched off on the server':'Could not connect Google. '+authProblem(e),'error');}
}
async function unlinkGoogle(){
  if(!hasIdentity('email')){toast('Add a password first, or there is no way back in','error');return;}
  if(!await askConfirm({title:'Disconnect Google?',message:'From then on you sign in with your email and password.',confirmText:'Disconnect'}))return;
  try{
    const {error}=await sbClient.auth.unlinkIdentity(supabaseUser.identities.find(i=>i&&i.provider==='google'));
    if(error)throw error;
    await refreshUser();renderProfile();haptic('success');toast('Google disconnected','success');
  }catch(e){toast('Could not disconnect Google. '+authProblem(e),'error');}
}

// NAME, USERNAME, EMAIL, PASSWORD: one form. `pass` is whether the current password is asked for.
let credMode=null;
const normalizeUsername=v=>(v||'').trim().toLowerCase().replace(/[^a-z0-9_]/g,'');
const usernameProblem=v=>v.length<3?'At least 3 letters or numbers':v.length>24?'At most 24 characters':'';
const CRED={
  name:{title:()=>'Your name',label:'Name',type:'text',max:60,auto:'name',value:()=>displayName(),save:'Save name',note:'What the app calls you, and what people in your circle see. Leave it empty to use your email name.'},
  username:{title:()=>state.settings.username?'Change your username':'Pick a username',label:'Username',type:'text',max:24,auto:'off',value:()=>state.settings.username||'',save:'Save username',pass:()=>!!state.settings.username&&hasPasswordLogin(),
    note:()=>state.settings.username?'The old one becomes free for anyone to take.':'How friends find you. Nobody can look up anything else about you.'},
  email:{title:()=>'Change your email',label:'New email',type:'email',max:254,auto:'email',save:'Send the link',pass:()=>true,note:'A link goes to the new address. Until you open it, the old one keeps working.'},
  password:{title:()=>hasPasswordLogin()?'Change your password':'Add a password',label:'New password',type:'password',max:72,auto:'new-password',save:'Save password',pass:()=>hasPasswordLogin(),note:()=>hasPasswordLogin()?'':'You signed up with Google. With a password you can sign in either way.'},
};
const credVal=x=>typeof x==='function'?x():x;
const credNeedsPass=()=>!!credVal(CRED[credMode].pass);
function openCred(mode){
  credMode=mode;const c=CRED[mode],inp=el('credNew'),again=mode==='password',m=el('credModal');
  clearErrs(m);m.querySelectorAll('.pw-hint').forEach(h=>{h.textContent='';h.classList.remove('ok');});
  el('credTitle').textContent=c.title();el('credNewLbl').textContent=c.label;
  Object.assign(inp,{type:c.type,maxLength:c.max,autocomplete:c.auto,value:credVal(c.value)||''});
  m.querySelectorAll('.pw-eye').forEach(b=>{b.setAttribute('aria-pressed','false');});
  inp.nextElementSibling.hidden=!again;
  el('credConfirmRow').hidden=!again;el('credPassRow').hidden=!credNeedsPass();
  ['credConfirm','credPass'].forEach(id=>{el(id).value='';el(id).type='password';});
  el('credNote').textContent=credVal(c.note);el('credNote').hidden=!credVal(c.note);
  el('credSubmit').textContent=c.save;onCredInput();
  openModal('credModal');
  if(FINE_POINTER.matches)setTimeout(()=>inp.focus(),160);
}
function openChangeDisplayName(){openCred('name');}
function openChangeUsername(){openCred('username');}
function openChangeEmail(){
  if(hasPasswordLogin())return openCred('email');
  toast('Add a password first. Changing your email asks for it.');openCred('password');
}
function openChangePassword(){openCred('password');}
let _userCheck=0;
function onCredInput(){
  clearFieldErr('credNewErr',el('credNew'));
  if(credMode==='password')paintNewPassword('credNew','credConfirm');
  if(credMode!=='username')return;
  const v=normalizeUsername(el('credNew').value),h=el('credNewHint'),run=++_userCheck,say=(t,ok)=>{h.textContent=t;h.classList.toggle('ok',!!ok);};
  if(!v)return say('Lowercase letters, numbers and _');
  if(usernameProblem(v))return say(usernameProblem(v));
  if(v===state.settings.username)return say('This is yours now',true);
  say('You will be @'+v);
  if(!sbClient||!supabaseUser||!navigator.onLine)return;
  setTimeout(async()=>{
    if(run!==_userCheck)return;
    const r=await findProfile(v).catch(()=>({error:1}));
    if(run!==_userCheck||r.error)return;
    r.data&&r.data.user_id!==supabaseUser.id?say('@'+v+' is taken'):say('@'+v+' is free',true);
  },350);
}
async function submitCredChange(){
  const mode=credMode,pass=el('credPass').value,raw=el('credNew').value,next=mode==='username'?normalizeUsername(raw):mode==='password'?raw:raw.trim(),askPass=credNeedsPass();
  clearErrs(el('credModal'));
  if(mode==='name')return saveDisplayName(next);
  if(mode==='username'&&next&&next===state.settings.username){closeModal('credModal');return;}
  if(!checkFields([
    ['credNew',{username:usernameProblem(next),email:emailProblem(next),password:next.length<8&&'Use at least 8 characters'}[mode]],
    ['credConfirm',mode==='password'&&next!==el('credConfirm').value&&'The two passwords are not the same'],
    ['credPass',askPass&&!pass&&'Enter your current password'],
  ]))return;
  if(mode==='password'&&pass&&next===pass)return fieldFail('credNew','That is the password you already have');
  if(mode!=='username'||askPass){
    if(!sbClient||!supabaseUser)return fieldFail('credNew','You are not signed in');
    if(!navigator.onLine)return fieldFail('credNew','You are offline. This needs a connection.');
  }
  await withBusy(el('credSubmit'),'Checking\u2026',async()=>{
    // Supabase would change these on any live session, so ask for the password first.
    if(askPass){const err=await passwordProblem(pass);if(err)return fieldFail('credPass',err);}
    if(mode==='username')return saveUsername(next);
    const adding=mode==='password'&&!askPass;
    try{
      const {error}=await sbClient.auth.updateUser({[mode]:next});
      if(error)throw error;
      if(adding){_pwSet=true;await refreshUser();}
    }catch(e){return fieldFail('credNew',authProblem(e));}
    closeModal('credModal');haptic('success');renderProfile();
    toast(mode==='email'?'Open the link we sent to '+next:adding?'Password added':'Password changed','success');
  });
}
function saveDisplayName(v){
  state.settings.displayName=v.slice(0,60)||null;saveState();
  closeModal('credModal');renderProfile();haptic('success');toast(v?'Name saved':'Name cleared','success');
}
async function saveUsername(next){
  // Offline is not a rejection: it is saved here and pushed with everything else later.
  let unchecked=!sbClient||!supabaseUser;
  try{
    if(!unchecked){
      const {data,error}=await findProfile(next);
      if(error&&!isOfflineError(error))throw error;
      if(data&&data.user_id!==supabaseUser.id)return fieldFail('credNew','@'+next+' is taken. Try another.');
      unchecked=!!error;
    }
    if(!unchecked){
      const {error}=await sbClient.from('profiles').upsert({user_id:supabaseUser.id,username:next,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(error&&/duplicate|unique/i.test(error.message||''))return fieldFail('credNew','@'+next+' is taken. Try another.');
      if(error&&!isOfflineError(error))throw error;
      unchecked=!!error;
    }
  }catch(e){
    if(!isOfflineError(e))return fieldFail('credNew','Could not save that username. Try again.');
    unchecked=true;
  }
  state.settings.username=next;saveState();
  closeModal('credModal');haptic('success');renderProfile();
  if(modalStack.includes('circleModal'))renderCircle();
  toast(unchecked?'Saved as @'+next+'. It goes up when you are back online.':'You are @'+next,'success');
}

// A NEW PASSWORD FROM THE EMAILED LINK, which signs you in so one can be set.
function openRecoveryModal(){
  const m=el('recoveryModal');if(m.classList.contains('open'))return;
  clearErrs(m);el('recoveryNew').value=el('recoveryConfirm').value='';paintNewPassword('recoveryNew','recoveryConfirm');
  closeAuthModal();openModal('recoveryModal');
}
// The event can fire before boot is done, so the address is read as well.
function checkRecoveryUrl(){if(/type=recovery/.test(location.hash+location.search))openRecoveryModal();}
function skipRecovery(){closeModal('recoveryModal');toast('Your password is unchanged. You are signed in.','success');}
async function submitRecovery(){
  const next=el('recoveryNew').value;
  clearErrs(el('recoveryModal'));
  if(!checkFields([['recoveryNew',next.length<8&&'Use at least 8 characters'],['recoveryConfirm',next!==el('recoveryConfirm').value&&'The two passwords are not the same']]))return;
  if(!sbClient)return fieldFail('recoveryNew',sbClientMissingMsg());
  await withBusy(el('recoverySubmit'),'Saving\u2026',async()=>{
    try{const {error}=await sbClient.auth.updateUser({password:next});if(error)throw error;}
    catch(e){return fieldFail('recoveryNew',authProblem(e));}
    closeModal('recoveryModal');haptic('success');renderProfile();
    if(pinMode==='verify')lockSay('Password changed','Enter your PIN, or use the new password under Forgot your PIN');
    else toast('Password changed. You are signed in.','success');
  });
}

// SIGNING OUT gives this device back its guest records; the account keeps its own.
async function signOut(){
  if(!sbClient)return;
  const n=pendingChangeCount();
  if(!await askConfirm({title:'Sign out?',danger:!!n,confirmText:n?'Sign out anyway':'Sign out',cancelText:'Stay',
    message:n?plural(n,'change has','changes have')+' not been uploaded yet and would stay on this device only. Sync first to have '+(n===1?'it':'them')+' everywhere.'
      :'Your account keeps everything. This device goes back to the records it had before you signed in.'}))return;
  closeModal('accountModal');
  // This device stops getting that account's notifications.
  await forgetPushDevice();
  // Only this device: the account stays signed in on the others.
  await sbClient.auth.signOut({scope:'local'});
  if(supabaseUser)switchTo(null);
  toast('Signed out');
}

// PHOTO: re-encoded small so it lives in settings and works offline.
const AVATAR_PX=192,AVATAR_MIN_BYTES=10*1024,AVATAR_MAX_UPLOAD=12*1024*1024;
let _avatarTried=false;
function avatarSrc(){const a=(state.settings&&state.settings.avatar)||'';return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a)?a:'';}
function paintAvatar(node,name){
  if(!node)return;
  const src=avatarSrc(),img=node.querySelector('img');
  if(!src)node.textContent=initialOf(name);
  else if(!img)node.innerHTML=`<img alt="" src="${esc(src)}"/>`;
  else if(img.src!==src)img.src=src;
}
// Ask for a real size; the default thumbnail would fail the size test below.
function googleAvatarUrl(){
  const meta=(supabaseUser&&supabaseUser.user_metadata)||{},raw=String(meta.avatar_url||meta.picture||'').trim();
  return /^https:\/\//i.test(raw)?raw.replace(/=s\d+(-c)?$/i,'=s256-c'):'';
}
async function shrinkImage(blob){
  try{
    const bmp=await createImageBitmap(blob),side=Math.min(bmp.width,bmp.height),c=document.createElement('canvas'),g=c.getContext('2d');
    c.width=c.height=AVATAR_PX;g.imageSmoothingQuality='high';
    g.drawImage(bmp,(bmp.width-side)/2,(bmp.height-side)/2,side,side,0,0,AVATAR_PX,AVATAR_PX);
    if(bmp.close)bmp.close();
    return c.toDataURL('image/jpeg',.82);
  }catch(e){return '';}
}
function setAvatar(data){
  if(data)state.settings.avatar=data;else delete state.settings.avatar;
  state.settings.avatarOff=!data;
  saveState();renderSettings();renderProfile();
  if(el('photoModal').classList.contains('open'))renderPhotoSheet();
}
// Google's picture, once, unless a photo was removed on purpose. Under 10KB is its lettered tile.
async function adoptGoogleAvatar(force){
  if(!supabaseUser||!force&&(_avatarTried||avatarSrc()||state.settings.avatarOff))return false;
  _avatarTried=true;
  const url=googleAvatarUrl();if(!url)return false;
  try{
    const res=await fetch(url,{mode:'cors',cache:'no-cache'}),blob=res.ok&&await res.blob();
    if(!blob||!/^image\//.test(blob.type||'')||blob.size<=AVATAR_MIN_BYTES)return false;
    const data=await shrinkImage(blob);
    if(data.length<200)return false;
    // The account's own choice may have arrived while this was on its way.
    if(!force&&(!window._firstPullDone||avatarSrc()||state.settings.avatarOff)){_avatarTried=!!window._firstPullDone;return false;}
    setAvatar(data);return true;
  }catch(e){return false;}
}
function profilePhotoAction(){renderPhotoSheet();openModal('photoModal');}
function renderPhotoSheet(){
  const has=!!avatarSrc(),big=`class="acct-avatar-lg photo-big" id="photoModalAvatar"`;
  el('photoModalBody').innerHTML=(has?`<button ${big} onclick="openPhotoView(avatarSrc(),displayName())" aria-label="See the photo larger"></button>`:`<div ${big}></div>`)
    +`<p class="front-note">${has?'Only you see this photo. Your circle sees your initial.':'Your initial stands in until you add a photo.'}</p>`
    +`<button class="submit-btn" onclick="pickAvatarFile()">${has?'Choose another photo':'Choose a photo'}</button>`
    +(googleAvatarUrl()?'<button class="ghost-btn" onclick="useGoogleAvatar(this)">Use my Google photo</button>':'')
    +(has?'<button class="danger-btn" onclick="removeAvatar()">Remove photo</button>':'');
  paintAvatar(el('photoModalAvatar'),displayName());
}
function pickAvatarFile(){const f=el('avatarFileInput');f.value='';f.click();}
async function onAvatarPicked(e){
  const file=e.target.files&&e.target.files[0];if(!file)return;
  const bad=!/^image\//.test(file.type||'')?'That file is not an image':file.size>AVATAR_MAX_UPLOAD?'That image is over 12 MB':'';
  const data=bad?'':await shrinkImage(file);
  if(!data){toast(bad||'Could not read that image','error');return;}
  setAvatar(data);haptic('success');toast('Photo saved','success');
}
async function useGoogleAvatar(btn){
  const ok=await withBusy(btn,'Fetching\u2026',()=>adoptGoogleAvatar(true));
  haptic(ok?'success':'error');toast(ok?'Photo saved':'That Google account has no photo to use',ok?'success':'error');
}
async function removeAvatar(){
  if(!await askConfirm({title:'Remove your photo?',message:'Your initial takes its place. You can add a photo again at any time.',confirmText:'Remove'}))return;
  setAvatar('');closeModal('photoModal');haptic('tap');toast('Photo removed','success');
}

// THE HEADER BUTTON AND SETTINGS follow whoever is signed in.
function updateAuthUI(){
  const btn=el('acctBtn'),inner=el('acctBtnInner');if(!btn)return;
  if(supabaseUser){
    if(!inner.querySelector('.acct-avatar'))inner.innerHTML='<span class="acct-avatar"></span><span class="sync-dot" id="syncDot"></span>';
    paintAvatar(inner.querySelector('.acct-avatar'),supabaseUser.email);
    adoptGoogleAvatar();
    // A redraw keeps a failed or running sync showing as what it is.
    updateSyncDot(syncStatus==='offline'?'synced':syncStatus);
  }else{
    inner.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    updateSyncDot('offline');
  }
  btn.title=supabaseUser?supabaseUser.email||'Account':'Sign in';
  const signedIn=el('settingsAccountSection'),signedOut=el('settingsSignInSection'),email=el('settingsAcctEmail');
  if(signedIn)signedIn.style.display=supabaseUser?'block':'none';
  if(signedOut)signedOut.style.display=supabaseUser?'none':'block';
  if(supabaseUser){paintAvatar(el('settingsAcctAvatar'),supabaseUser.email);if(email)email.textContent=supabaseUser.email||'';}
  syncLockForgot();syncVerifyUI();refreshAdminRole();loadAnnouncement();refreshPushDevice();
}

// The line at the foot of the sky, on sign-in and the welcome: a net worth that climbed.
document.querySelectorAll('.front-ridge:empty').forEach(n=>{
  const d=ridgePath([[-20,104],[150,96],[270,99],[410,76],[540,83],[660,56],[790,63],[930,36],[1060,45],[1210,20],[1390,30],[1620,12]]);
  n.innerHTML=`<svg viewBox="0 0 1600 120" preserveAspectRatio="xMidYMax slice"><path class="land" d="${d}V121H-20Z"/><path class="line" pathLength="1" d="${d}"/></svg>`;
});
['lockScreen','authModal','tourWelcome'].forEach(id=>setupSceneParallax(el(id)));
