// ACCOUNT CONNECTION
// sb-config.js holds the address and public key; without them the app runs on this device only.
const STORE_KEY='paisafolio_local';                       // the guest's data, never touched by an account
const cloudKey=uid=>'paisafolio_cloud_'+uid;              // this device's copy of an account
// Names this tab, so it can tell its own saves from another device's (js/live.js).
const LIVE_ME='paisafolio/'+Math.random().toString(36).slice(2,12);
var sbClient=null,supabaseUser=null,authRequired=false;

// Set when someone really signs in (password, Google, e-mail link), not on a restored
// session. In localStorage so the tab an e-mail link opens sees it; it expires.
const SIGN_IN_KEY='pf_interactive_signin';
function markInteractiveSignIn(){try{localStorage.setItem(SIGN_IN_KEY,String(Date.now()));}catch(e){}}
function consumeInteractiveSignIn(){
  try{
    const age=Date.now()-Number(localStorage.getItem(SIGN_IN_KEY)||0);
    localStorage.removeItem(SIGN_IN_KEY);
    return age>=0&&age<=15*60*1000;
  }catch(e){return false;}
}
// Resolves once the account that just signed in is on screen.
let signInDone=null;
function signInReadyPromise(){return new Promise(resolve=>{signInDone=resolve;});}

function initSupabase(){
  const url=(window.SB_URL||'').trim(),key=(window.SB_ANON||'').trim();
  updateSyncDot('offline');
  if(!url||!key||!window.supabase)return;
  try{
    sbClient=window.supabase.createClient(url,key,{global:{headers:{'X-Client-Info':LIVE_ME}}});
    finishGoogleRedirect();
    sbClient.auth.onAuthStateChange((event,session)=>{
      const before=supabaseUser,user=(session&&session.user)||null,changed=(before&&before.id)!==(user&&user.id);
      if(changed)switchTo(user);
      else{supabaseUser=user;updateAuthUI();}
      // Outside this callback, which the library waits for.
      setTimeout(syncLive,0);
      if(event==='PASSWORD_RECOVERY')setTimeout(openRecoveryModal,0);
    });
  }catch(e){console.warn('[account]',e);}
}
// The records change hands at once, so nothing can be saved under the wrong owner.
function switchTo(user){
  // Anything unsaved belongs to whoever was here until now.
  flushSave();
  supabaseUser=user;authRequired=false;resetSync();_avatarTried=false;_pwSet=null;
  if(user)openAccountCopy(user.id);else openGuestCopy();
  if(user)closeAuthModal();
  applyTheme(state.settings.theme);applyFonts();updateCurrLabels();syncFontSettingsLabel();invalidateCharts();
  updateAuthUI();restorePage();renderAll();renderSettings();
  // Outside the library's callback, which it waits for.
  if(user)setTimeout(enterAccount,0);
}
async function enterAccount(){
  if(!supabaseUser)return;
  const uid=supabaseUser.id,interactive=consumeInteractiveSignIn();
  loadPasswordSet().catch(()=>{});
  if(interactive)toast('Signed in. Syncing your data','success');
  await pullFromCloud();
  if(!supabaseUser||supabaseUser.id!==uid)return;
  renderSettings();adoptGoogleAvatar();
  if(signInDone){signInDone();signInDone=null;}
  if(interactive&&!lastSyncError&&!hasRecords(state))await offerGuestData(uid);
}
// A new account on a device that already has guest data.
async function offerGuestData(uid){
  let guest=null;
  try{guest=JSON.parse(localStorage.getItem(STORE_KEY));}catch(e){}
  if(!guest||!hasRecords(guest))return;
  const choice=await new Promise(resolve=>openSyncConfirm('import-to-empty-cloud',resolve));
  if(choice!=='import'||!supabaseUser||supabaseUser.id!==uid)return;
  const {syncBase,settings,...data}=guest;
  state={...emptyState({}),...data,settings:{...settings,...state.settings,...sharedSettings(settings),onboarded:true}};
  saveState();renderAll();renderSettings();
  await pushToCloud();
  toast(lastSyncError?'Your data is here and will upload when the connection is back':'Your data is now in your account',lastSyncError?'error':'success');
}

// GOOGLE
// Android app: the native account picker gives a Google ID token (WebViews can't run Google's page).
// True when handled (signed in, or the user cancelled); false falls back to the browser flow.
async function nativeGoogleSignIn() {
  const nat = window.PaisafolioAndroid, cid = window.SB_GOOGLE_CLIENT;
  if (!nat || typeof nat.googleSignIn !== 'function' || !cid) return false;
  const r = await new Promise(res => { window.__pfGsi = (t, e) => res({ t, e }); nat.googleSignIn(cid); });
  window.__pfGsi = null;
  if (r.e === 'cancel') return true;
  if (!r.t) return false;
  try {
    const { error } = await sbClient.auth.signInWithIdToken({ provider: 'google', token: r.t });
    if (!error) return true;
  } catch (e) {}
  return false;
}

// Web: go to Google directly (not via Supabase) so Google names this site, then
// trade the returned ID token for a session. The nonce is hashed for Google, raw for Supabase.
const GSI_KEY = 'pf_gsi';
function gsiRedirectUri() { return window.location.origin + '/'; }
async function sha256Hex(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}
async function googleDirectSignIn() {
  const cid = window.SB_GOOGLE_CLIENT;
  // Off until the site's address is an authorized redirect URI on the Google client.
  if (!window.SB_GOOGLE_DIRECT || !cid || !window.crypto || !crypto.subtle || !crypto.getRandomValues) return false;
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  const nonce = rnd(), st = rnd();
  try { sessionStorage.setItem(GSI_KEY, JSON.stringify({ n: nonce, s: st, at: Date.now() })); } catch (e) { return false; }
  const q = new URLSearchParams({
    client_id: cid, redirect_uri: gsiRedirectUri(), response_type: 'id_token',
    scope: 'openid email profile', nonce: await sha256Hex(nonce), state: st, prompt: 'select_account',
  });
  window.location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString());
  return true;
}
// Runs once at boot: finishes a direct Google sign-in if Google just sent us back.
async function finishGoogleRedirect() {
  const h = window.location.hash || '';
  if (!/[#&](id_token|error)=/.test(h) || !/[#&]state=/.test(h)) return;
  const p = new URLSearchParams(h.slice(1));
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(GSI_KEY) || 'null'); sessionStorage.removeItem(GSI_KEY); } catch (e) {}
  try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
  if (!saved || saved.s !== p.get('state') || Date.now() - saved.at > 15 * 60 * 1000) return;
  if (!p.get('id_token')) {
    if (p.get('error') !== 'access_denied') toast('Google sign-in failed: ' + p.get('error'), 'error');
    return;
  }
  try {
    const { error } = await sbClient.auth.signInWithIdToken({ provider: 'google', token: p.get('id_token'), nonce: saved.n });
    if (error) toast('Google sign-in failed: ' + error.message, 'error');
  } catch (e) { toast('Google sign-in failed', 'error'); }
}

// Fallback: Supabase's redirect OAuth; onAuthStateChange picks up the session on return.
async function signInWithGoogle() {
  if (!sbClient) {
    toast(sbClientMissingMsg(), 'error');
    return;
  }
  const btn = document.getElementById('authGoogleBtn');
  if (btn) { btn.disabled = true; }
  markInteractiveSignIn();
  if (await nativeGoogleSignIn()) { if (btn) btn.disabled = false; return; }
  if (await googleDirectSignIn()) return;
  try {
    const { error } = await sbClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        // Return to this origin; it must be in Supabase's redirect allowlist.
        redirectTo: window.location.origin + window.location.pathname,
      },
    });
    if (error) {
      toast('Google sign-in failed: ' + error.message, 'error');
      if (btn) btn.disabled = false;
    }
    // On success the page navigates away to Google, so nothing else to do here.
  } catch (e) {
    toast('Google sign-in failed', 'error');
    if (btn) btn.disabled = false;
  }
}
