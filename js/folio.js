function toggleAiPref(k){
  const p=aiPrefs();
  setAiPref(k,!p[k]);
  haptic('tap');syncAiEntryPoints();renderAiSettings();
  // Keep at least one way to open the assistant.
  const now=aiPrefs();
  if(!now.bubble&&!now.header)toast('Folio is still in Settings and search','success');
}
// HOW THE ADMIN SET FOLIO UP: whether it answers without a key, whether people may add their
// own, and how answers appear. The last reply is kept, so the app knows before it has asked.
const AI_SETUP_KEY='pf_ai_setup';
let _aiSetup=null,_aiSetupAt=0,_aiSetupWait=null;
function aiSetup(){
  if(!_aiSetup)try{_aiSetup=JSON.parse(lsGet(AI_SETUP_KEY)||'null');}catch(e){}
  return _aiSetup||{providers:[],shared:'',own:true,reply:'live',speed:'normal'};
}
// Asks again after a minute, or sooner with `now`.
function loadAiSetup(now){
  if(!now&&_aiSetupAt&&Date.now()-_aiSetupAt<6e4)return Promise.resolve(aiSetup());
  return _aiSetupWait=_aiSetupWait||fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"task":"providers"}'})
    .then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.providers))throw new Error('providers');
      _aiSetup=d;_aiSetupAt=Date.now();lsSet(AI_SETUP_KEY,JSON.stringify(d));aiSyncHeader();renderAiSettings();return d;})
    .finally(()=>{_aiSetupWait=null;});
}
// The built-in AI answers this person: 'all', or 'signed' for people with an account.
function aiShared(){const s=aiSetup().shared;return s==='all'||(s==='signed'&&!!window.supabaseUser);}
function aiReady(){return !!aiActiveProfile()||aiShared();}
// YOUR OWN AI KEYS: several can be saved, one is active and the others stand in when it fails. They live on this device (not in state, so
// never synced, exported or backed up), and can be backed up to the account locked with a passphrase.
const AI_PROF_KEY='pf_ai_profiles',AI_ACT_KEY='pf_ai_active',AI_KEY_STORE='pf_ai_byok';
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}}
function aiProfiles(){
  let l=null;try{l=JSON.parse(lsGet(AI_PROF_KEY)||'null');}catch(e){}
  if(!Array.isArray(l)){
    l=[];
    // The single key saved by earlier versions becomes the first entry.
    try{const o=JSON.parse(lsGet(AI_KEY_STORE)||'null');if(o&&o.provider&&o.key&&o.model)l.push({id:uid(),provider:o.provider,key:o.key,model:o.model});}catch(e){}
    if(l.length){lsSet(AI_PROF_KEY,JSON.stringify(l));lsSet(AI_ACT_KEY,l[0].id);try{localStorage.removeItem(AI_KEY_STORE);}catch(e){}}
  }
  return l.filter(p=>p&&p.id&&p.provider&&p.key&&p.model);
}
function aiProfSave(l){return lsSet(AI_PROF_KEY,JSON.stringify(l));}
const AI_BUILT_IN='folio';   // the pick that means the built-in AI
function aiActiveProfile(){
  if(aiSetup().own===false)return null;
  const l=aiProfiles(),id=lsGet(AI_ACT_KEY);
  return id===AI_BUILT_IN&&aiShared()?null:l.find(p=>p.id===id)||l[0]||null;
}
function aiByok(){
  const on=aiActiveProfile();
  return on?[on,...aiProfiles().filter(p=>p.id!==on.id)].slice(0,5).map(p=>({provider:p.provider,key:p.key,model:p.model})):undefined;
}
// Proves who is asking, for the built-in AI's daily allowance.
async function signedHeaders(){
  let token='';try{const {data}=await sbClient.auth.getSession();token=data.session.access_token;}catch(e){}
  return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};
}
let _aiKeyModels=null,_aiKeyEdit=null;
function aiProvLabel(id){const p=aiSetup().providers.find(x=>x.id===id);return p?p.label:String(id||'').replace(/^./,c=>c.toUpperCase());}
function aiProfName(p){return p.name||aiProvLabel(p.provider);}
function aiProfLabel(p){return aiProfName(p)+' · '+p.model;}
function aiKeyMask(k){return '••••'+String(k).slice(-4);}
function aiKeyMsg(t,bad){const m=el('aiKeyMsg');if(m){m.textContent=t||'';m.classList.toggle('bad',!!bad);}}
function openAiProfiles(){
  openModal('aiProfilesModal');renderAiProfiles();aiVaultMsg('');
  loadAiSetup().then(renderAiProfiles).catch(()=>{});
}
function renderAiProfiles(){
  const host=el('aiProfList');if(!host)return;
  const l=aiProfiles(),act=aiActiveProfile();
  const built=aiShared()?`<div class="aip${act?'':' on'}"><button class="aip-main" onclick="aiUseProfile('${AI_BUILT_IN}')" aria-pressed="${!act}"><span class="aip-dot"></span><span class="aip-txt"><b>Built in</b><span>Nothing to set up</span></span></button></div>`:'';
  host.innerHTML=built+(l.length?l.map(p=>`<div class="aip${act&&act.id===p.id?' on':''}"><button class="aip-main" onclick="aiUseProfile('${jsAttr(p.id)}')" aria-pressed="${act&&act.id===p.id}"><span class="aip-dot"></span><span class="aip-txt"><b>${esc(aiProfName(p))}</b><span>${esc(p.model)} · ${esc(aiKeyMask(p.key))}</span></span></button><button class="link-btn" onclick="openAiKey('${jsAttr(p.id)}')">Edit</button></div>`).join('')
    :built?'':`<div class="aip-empty">No AI added yet. Add one to start using Folio.</div>`);
  el('aiVaultBox').hidden=!l.length&&!window.supabaseUser;
}
function aiUseProfile(id){
  if(id!==AI_BUILT_IN&&!aiProfiles().some(p=>p.id===id))return;
  lsSet(AI_ACT_KEY,id);
  if(aiChatId){const c=aiChatById(aiChatId);if(c){c.pid=id;aiChatDirty(c.id);aiChatsStore();}}
  haptic('tap');renderAiProfiles();renderAiSettings();aiSyncHeader();
}
// The same sheet adds a person's own key and, from the admin panel, a key for everyone
// (`site` is that saved key, or {} for a new one). Those are checked and kept by the server.
let _aiKeySite=null;
async function openAiKey(id,site){
  _aiKeyEdit=id||null;_aiKeySite=site||null;
  const cur=site?(site.id?site:null):id?aiProfiles().find(p=>p.id===id):null;
  openModal('aiKeyModal');
  el('aiKeyTitle').textContent=cur?'Edit AI':'Add an AI';
  el('aiKeyAbout').textContent=site?'Folio uses this key for everyone who has not added their own. It is locked on the server and never shown again, to you or anyone.'
    :'Folio answers with your own key from any AI provider, free or paid. The key stays on this device unless you back it up, locked, from AI models. Each question passes it to the provider through Paisafolio\u2019s server, which never saves it.';
  el('aiKeyName').value=cur&&cur.name||'';
  el('aiKeyInput').value=cur&&cur.key||'';
  el('aiKeyInput').placeholder=site&&cur?'Saved, ends in '+cur.tail+'. Leave empty to keep it':'Paste your key';
  el('aiKeyRemove').style.display=cur?'':'none';
  _aiKeyModels=null;el('aiKeyModelRow').style.display='none';el('aiKeySave').style.display='none';aiKeyMsg('');
  const sel=el('aiKeyProvider');
  try{
    const list=(await loadAiSetup()).providers,have=site?_adminAi?_adminAi.keys:[]:aiProfiles();
    sel.innerHTML=list.map(p=>`<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('');
    sel.value=cur?cur.provider:(list.find(p=>p.id==='gemini'&&!have.length)||list.find(p=>!have.some(x=>x.provider===p.id))||list[0]).id;
    aiKeyProviderChanged(true);
    if(cur)checkAiKey(cur.model);
  }catch(e){aiKeyMsg('Could not load the provider list. Check your connection.',true);}
}
function aiKeyProviderChanged(keep){
  const p=aiSetup().providers.find(x=>x.id===el('aiKeyProvider').value),a=el('aiKeyGet');
  a.href=p&&p.console||'#';a.style.display=p&&p.console?'':'none';
  el('aiKeyNote').textContent=p&&p.note||'';
  if(!keep)aiKeyEdited();
}
function aiKeyEdited(){_aiKeyModels=null;el('aiKeyModelRow').style.display='none';el('aiKeySave').style.display='none';aiKeyMsg('');}
async function aiModelsOf(provider,key){
  if(_aiKeySite)return (await adminApi('aiModels',key?{provider,key}:{id:_aiKeySite.id})).models;
  let r,d=null;
  try{r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task:'models',byok:{provider,key}})});d=await r.json();}
  catch(e){throw new Error('Could not reach the server. Check your connection.');}
  if(!r.ok||!Array.isArray(d.models))throw new Error(d.error||'Could not check that key.');
  return d.models;
}
async function checkAiKey(want){
  const provider=el('aiKeyProvider').value,key=el('aiKeyInput').value.trim(),kept=_aiKeySite&&_aiKeySite.id&&_aiKeySite.provider===provider&&!key;
  if(!kept&&key.length<8){aiKeyMsg('Paste your API key first.',true);return;}
  const btn=el('aiKeyCheck');btn.disabled=true;aiKeyMsg('Checking');
  try{
    const list=await aiModelsOf(provider,key);
    if(!list.length){aiKeyMsg('That key works, but it has no chat models.',true);return;}
    _aiKeyModels=list;
    const p=aiSetup().providers.find(x=>x.id===provider)||{},ids=list.map(m=>m.id);
    const pick=(want&&ids.includes(want)&&want)||(p.suggest||[]).find(x=>ids.includes(x))||(list.find(m=>m.free)||list[0]).id;
    el('aiKeyModel').innerHTML=list.map(m=>`<option value="${esc(m.id)}">${esc(m.label&&m.label!==m.id?m.label+' ('+m.id+')':m.id)}${m.free?', free':''}</option>`).join('');
    el('aiKeyModel').value=pick;
    el('aiKeyModelRow').style.display='';el('aiKeySave').style.display='';
    aiKeyMsg('Key works. '+plural(list.length,'model')+' to choose from.');
  }catch(e){aiKeyMsg(e.message,true);}
  finally{btn.disabled=false;}
}
async function saveAiKey(){
  const provider=el('aiKeyProvider').value,key=el('aiKeyInput').value.trim(),model=el('aiKeyModel').value,name=el('aiKeyName').value.trim().slice(0,30);
  if(!_aiKeyModels||!model){aiKeyMsg('Check the key first.',true);return;}
  if(_aiKeySite){
    const b=el('aiKeySave');b.disabled=true;
    const ok=await adminDo('saveAiKey',{id:_aiKeySite.id,provider,key,model,name});
    b.disabled=false;el('aiKeyInput').value=ok?'':key;
    if(ok){haptic('success');closeModal('aiKeyModal');toast('AI saved for everyone','success');loadAdminAi();loadAiSetup(true).catch(()=>{});}
    return;
  }
  const l=aiProfiles();let p=_aiKeyEdit&&l.find(x=>x.id===_aiKeyEdit);
  if(p)Object.assign(p,{provider,key,model,name:name||undefined});
  else{p={id:uid(),provider,key,model};if(name)p.name=name;l.push(p);}
  if(!aiProfSave(l)){toast('Could not save on this device','error');return;}
  // A new AI becomes the one in use.
  if(!_aiKeyEdit||!aiActiveProfile())lsSet(AI_ACT_KEY,p.id);
  haptic('success');closeModal('aiKeyModal');renderAiProfiles();renderAiSettings();aiSyncHeader();toast('AI saved','success');
}
async function removeAiKey(){
  if(_aiKeySite){adminRemoveAi(_aiKeySite.id);return;}
  const p=aiProfiles().find(x=>x.id===_aiKeyEdit);if(!p)return;
  if(!await askConfirm({title:'Delete this AI?',message:'The key is removed from this device. Past chats stay.',confirmText:'Delete'}))return;
  aiProfSave(aiProfiles().filter(x=>x.id!==p.id));
  haptic('tap');closeModal('aiKeyModal');renderAiProfiles();renderAiSettings();aiSyncHeader();toast('AI deleted','success');
}
function aiKeyLabel(){
  const p=aiActiveProfile();if(!p)return'';
  const n=aiProfiles().length;
  return aiProfLabel(p)+(n>1?' · '+n+' saved':'');
}
// Encrypted key backup: AES-GCM with a PBKDF2 key from a passphrase that never leaves the device.
const b64e=u=>{let s='';new Uint8Array(u).forEach(b=>s+=String.fromCharCode(b));return btoa(s);};
const b64d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function aiVaultKeyFor(pass,salt){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:PBKDF2_ITERATIONS,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function aiVaultSeal(list,pass){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aiVaultKeyFor(pass,salt),new TextEncoder().encode(JSON.stringify(list)));
  return JSON.stringify({v:1,s:b64e(salt),i:b64e(iv),c:b64e(ct)});
}
async function aiVaultOpen(blob,pass){
  const o=JSON.parse(blob);
  const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64d(o.i)},await aiVaultKeyFor(pass,b64d(o.s)),b64d(o.c));
  return JSON.parse(new TextDecoder().decode(pt));
}
function aiVaultMsg(t,bad){const m=el('aiVaultMsg');if(m){m.textContent=t||'';m.classList.toggle('bad',!!bad);}}
function aiVaultReady(){
  if(!hasWebCrypto()){aiVaultMsg('This browser cannot lock keys.',true);return null;}
  if(!sbClient||!window.supabaseUser){aiVaultMsg('Sign in to use your account.',true);return null;}
  const pass=el('aiVaultPass').value;
  if(pass.length<8){aiVaultMsg('Choose a passphrase of at least 8 characters.',true);return null;}
  return pass;
}
function aiVaultFail(e){
  const m=String(e&&e.message||'');
  aiVaultMsg(/ai_vault|schema cache|does not exist/i.test(m)?'Account backup is not switched on yet. The owner needs to run the new block in schema.sql.':'Could not reach your account. Try again.',true);
}
async function aiVaultBackup(){
  const list=aiProfiles();if(!list.length){aiVaultMsg('Add an AI first.',true);return;}
  const pass=aiVaultReady();if(!pass)return;
  const b=el('aiVaultBack');b.disabled=true;aiVaultMsg('Locking and saving…');
  try{
    const blob=await aiVaultSeal(list,pass);
    const {error}=await sbClient.from('ai_vault').upsert({user_id:supabaseUser.id,blob,updated_at:new Date().toISOString()});
    if(error)throw error;
    el('aiVaultPass').value='';aiVaultMsg('Backed up '+list.length+' key'+(list.length===1?'':'s')+'. Keep the passphrase safe.');haptic('success');
  }catch(e){aiVaultFail(e);}
  finally{b.disabled=false;}
}
async function aiVaultRestore(){
  const pass=aiVaultReady();if(!pass)return;
  const b=el('aiVaultRest');b.disabled=true;aiVaultMsg('Opening…');
  try{
    const {data,error}=await sbClient.from('ai_vault').select('blob').eq('user_id',supabaseUser.id).maybeSingle();
    if(error)throw error;
    if(!data){aiVaultMsg('No backup found on this account.',true);return;}
    let got;try{got=await aiVaultOpen(data.blob,pass);}catch(e){aiVaultMsg('Wrong passphrase.',true);return;}
    const l=aiProfiles();let n=0;
    for(const p of Array.isArray(got)?got:[]){
      if(!p||!p.provider||!p.key||!p.model||l.some(x=>x.provider===p.provider&&x.key===p.key))continue;
      l.push({id:uid(),provider:String(p.provider).slice(0,40),key:String(p.key).slice(0,400),model:String(p.model).slice(0,120),...(p.name?{name:String(p.name).slice(0,30)}:{})});n++;
    }
    aiProfSave(l);if(!aiActiveProfile()&&l[0])lsSet(AI_ACT_KEY,l[0].id);
    el('aiVaultPass').value='';renderAiProfiles();renderAiSettings();aiSyncHeader();
    aiVaultMsg(n?'Restored '+n+' key'+(n===1?'':'s')+'.':'Everything in the backup is already on this device.');if(n)haptic('success');
  }catch(e){aiVaultFail(e);}
  finally{b.disabled=false;}
}
function renderAiSettings(){
  const p=aiPrefs();
  const tb=el('tog-aiBubble');
  if(tb){tb.className='toggle'+(p.bubble?' on':'');tb.setAttribute('aria-checked',p.bubble?'true':'false');}
  const th=el('tog-aiHeader');
  if(th){th.className='toggle'+(p.header?' on':'');th.setAttribute('aria-checked',p.header?'true':'false');}
  el('aiKeyRow').style.display=aiSetup().own===false?'none':'';
  el('aiKeySub').textContent=aiActiveProfile()?aiKeyLabel():aiShared()?'Folio is ready. Your own key is optional':'Not set. Folio needs a key from any AI provider';
  const sub=el('aiStatusSub');
  if(sub){aiChatsInit();sub.textContent=aiChats.length?aiChats.length+' saved conversation'+(aiChats.length===1?'':'s'):'Ask about anything in the app';}
}

// ASSISTANT BUBBLE
// Draggable, snaps to the nearest side, tucks away after a few idle seconds.
const AI_BUBBLE_TUCK_MS = 2600;
function aiPrefs(){
  const p = state.settings.ai || {};
  return {
    bubble: p.bubble !== false,          // shown unless turned off
    header: p.header !== false,
    side:   p.side === 'left' ? 'left' : 'right',
    y:      typeof p.y === 'number' ? p.y : 0.62,   // fraction of the viewport
  };
}
function setAiPref(k, v){
  state.settings.ai = { ...(state.settings.ai || {}), [k]: v };
  saveState();
}
let _aiTuckTimer = null;
// Position in pixels as one transform, so the snap animates.
let _bubX = 0, _bubY = 0, _bubTucked = false, _bubReady = false;

// Measured once per viewport size: reading it forces layout.
let _bubSize = null;
window.addEventListener('resize', () => { _bubSize = null; });
function bubbleSize(){
  if (_bubSize) return _bubSize;
  const b = el('aiBubble');
  const s = { w: (b && b.offsetWidth) || 50, h: (b && b.offsetHeight) || 50 };
  if (b && b.offsetWidth) _bubSize = s;
  return s;
}
// Rest position, clear of the header and nav.
function bubbleAnchor(side, yFrac){
  const { w, h } = bubbleSize();
  const vh = window.innerHeight, vw = window.innerWidth;
  return {
    x: side === 'left' ? 0 : vw - w,
    y: Math.max(70, Math.min(vh - h - 96, yFrac * vh)),
  };
}
// How far a tucked bubble sits past the edge.
function tuckOffset(){
  return bubbleSize().w * 0.5 * (aiPrefs().side === 'left' ? -1 : 1);
}
function paintBubble(){
  const b = el('aiBubble'); if (!b) return;
  const x = _bubX + (_bubTucked ? tuckOffset() : 0);
  b.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + _bubY.toFixed(1) + 'px,0)';
  b.classList.toggle('tucked', _bubTucked);
}
// Duration scales with distance.
function settleBubble(toX, toY){
  const b = el('aiBubble'); if (!b) return;
  const dist = Math.hypot(toX - _bubX, toY - _bubY);
  const dur = Math.max(0.28, Math.min(0.62, 0.26 + dist / 900));
  b.style.setProperty('--bub-dur', dur.toFixed(2) + 's');
  b.classList.remove('tucking');
  b.classList.add('settling');
  _bubX = toX; _bubY = toY;
  paintBubble();
}
function syncAiEntryPoints(){
  const p = aiPrefs();
  const b = el('aiBubble');
  if (b) {
    b.style.display = p.bubble ? 'flex' : 'none';
    b.classList.toggle('left', p.side === 'left');
    const a = bubbleAnchor(p.side, p.y);
    // First placement should not animate in from the corner of the screen.
    if (!_bubReady) { _bubReady = true; _bubTucked = true; b.classList.add('no-anim-once'); }
    _bubX = a.x; _bubY = a.y;
    paintBubble();
    requestAnimationFrame(() => b.classList.remove('no-anim-once'));
  }
  const h = el('aiHdrBtn');
  if (h) h.style.display = p.header ? '' : 'none';
}
function scheduleAiTuck(){
  const b = el('aiBubble'); if (!b) return;
  clearTimeout(_aiTuckTimer);
  untuckBubble();
  if (!aiPrefs().bubble) return;
  _aiTuckTimer = setTimeout(() => {
    if (b.classList.contains('dragging')) return;
    if (document.body.classList.contains('tour-open')) return;
    _bubTucked = true;
    // Tucking uses an ease, not the spring.
    b.classList.remove('settling');
    b.classList.add('tucking');
    paintBubble();
  }, AI_BUBBLE_TUCK_MS);
}
function untuckBubble(){
  const b = el('aiBubble'); if (!b || !_bubTucked) return;
  _bubTucked = false;
  b.classList.remove('settling');
  b.classList.add('tucking');
  paintBubble();
}
function setupAiBubble(){
  const b = el('aiBubble'); if (!b || b._wired) return;
  b._wired = true;
  let lastX = 0, grabX = 0, grabY = 0, baseX = 0, baseY = 0, moved = false, id = null;
  const onDown = (e) => {
    id = e.pointerId;
    b.setPointerCapture(id);
    lastX = grabX = e.clientX; grabY = e.clientY;
    baseX = _bubX; baseY = _bubY;
    moved = false;
    clearTimeout(_aiTuckTimer);
    _bubTucked = false;
    b.classList.remove('settling', 'tucking');
    b.classList.add('dragging');   // kills the transition, so drag is 1:1
    paintBubble();
  };
  const onMove = (e) => {
    if (id === null) return;
    const dx = e.clientX - grabX, dy = e.clientY - grabY;
    // A few pixels of slop, so a tap with a shaky thumb still counts as a tap.
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    const { w, h } = bubbleSize();
    if (!motionOff()) b.style.setProperty('--tilt', Math.max(-22, Math.min(22, (e.clientX - lastX) * 1.6)).toFixed(1) + 'deg');
    lastX = e.clientX;
    _bubX = Math.max(-w * 0.35, Math.min(window.innerWidth - w * 0.65, baseX + dx));
    _bubY = Math.max(60, Math.min(window.innerHeight - h - 70, baseY + dy));
    paintBubble();
  };
  const onUp = () => {
    if (id === null) return;
    try { b.releasePointerCapture(id); } catch (err) {}
    id = null;
    b.classList.remove('dragging');
    b.style.setProperty('--tilt', '0deg');
    // Open on click, not pointerup: the synthetic click would land on the new overlay and close it.
    if (!moved) { scheduleAiTuck(); return; }
    // Magnet: whichever side the middle of the bubble ended up nearest.
    const { w } = bubbleSize();
    const side = (_bubX + w / 2) < window.innerWidth / 2 ? 'left' : 'right';
    const yFrac = _bubY / window.innerHeight;
    setAiPref('side', side); setAiPref('y', yFrac);
    b.classList.toggle('left', side === 'left');
    const a = bubbleAnchor(side, yFrac);
    settleBubble(a.x, a.y);
    scheduleAiTuck();
    haptic('tap');
  };
  b.addEventListener('click', (e) => {
    // A drag ends with a click too; that one is not a tap.
    if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); return; }
    openAI(); scheduleAiTuck();
  });
  b.addEventListener('pointerdown', onDown);
  b.addEventListener('pointermove', onMove);
  b.addEventListener('pointerup', onUp);
  b.addEventListener('pointercancel', onUp);
  // Coming back to it un-tucks without needing a drag.
  b.addEventListener('pointerenter', () => { untuckBubble(); scheduleAiTuck(); });
  window.addEventListener('resize', () => {
    const p = aiPrefs();
    const a = bubbleAnchor(p.side, p.y);
    _bubX = a.x; _bubY = a.y;
    paintBubble();
  }, { passive: true });
}

// AI ASSISTANT ("Folio")
// Questions about the app's own numbers, via /api/ai so no key ships to the browser.
// The sheet states that a summary of the user's finances leaves the device.
let aiThread=[];            // [{role:'user'|'model', text}]
let aiBusy=false;
const AI_SUGGESTIONS=[
  'I spent 300 on lunch and 150 on a taxi today',
  'Show my spending by category as a chart',
  'Where is most of my money sitting?',
  'What did I spend the most on this month?',
  'Am I on track with my budget?',
  'Which holding is dragging my portfolio down?',
  'How much am I owed, and is any of it overdue?',
  'How long until I reach my goals at this rate?',
  'Were my past sales good calls?',
  'How has my spending changed over the year?',
  'Is my portfolio drifting from my targets?',
  'When did I last back up?',
];

// Compact summary of the app's data: it is what the model reads and what leaves the device.
function aiSnapshot(){
  const rate=getCurrRate(currentCurrency.code);
  const M=v=>+(num(v)*rate).toFixed(2);
  const assets=(state.assets||[]).map(a=>{
    const cv=getAssetCurrentValue(a),pnl=getAssetPnL(a),pp=getAssetPnLPct(a);
    const o={name:stripParens(a.name),type:catLabel(a.category),value:M(cv)};
    if(a.category!=='liquidity'){
      o.cost=M((a.buyPrice||0)*assetUnits(a));
      if(pnl!==null)o.gain=M(pnl);
      if(pp!==null)o.gainPct=+pp.toFixed(2);
      if(a.qty!=null)o.qty=a.qty;
      if(a.unit)o.unit=a.unit;
      const per=getAssetCurrentPrice(a);
      if(per!=null)o.pricePerUnit=M(per);
      if(a.coinId&&livePrices[a.coinId]&&livePrices[a.coinId].change24h!=null)
        o.change24hPct=+Number(livePrices[a.coinId].change24h).toFixed(2);
    }else{
      o.accountType=a.liquidityType||'Account';
      if(a.interest)o.interestRatePct=+num(a.interest).toFixed(2);
      if(a.maturity)o.maturity=String(a.maturity).split('T')[0];
    }
    if(a.ticker)o.ticker=a.ticker;
    if(a.isNepse)o.market='NEPSE';else if(usSym(a.coinId))o.market='US';
    if(a.date)o.since=String(a.date).split('T')[0];
    return o;
  });
  const byCat={};
  (state.assets||[]).forEach(a=>{
    const k=catLabel(a.category);
    byCat[k]=byCat[k]||{value:0,cost:0};
    byCat[k].value=+(byCat[k].value+M(getAssetCurrentValue(a))).toFixed(2);
    byCat[k].cost=+(byCat[k].cost+M(a.category==='liquidity'?(a.value||0):(a.buyPrice||0)*assetUnits(a))).toFixed(2);
  });
  const today=new Date(),dayNow=todayStr();
  const debts=(state.debts||[]).map(d=>{
    const rem=debtRemaining(d);
    const o={name:stripParens(d.name),direction:d.type==='owed'?'they owe me':'I owe them',remaining:M(rem)};
    if(d.due){o.due=String(d.due).split('T')[0];if(rem>0&&o.due<dayNow)o.overdue=true;}
    if(d.lentDate)o.since=String(d.lentDate).split('T')[0];
    if(d.note)o.note=d.note;
    const paid=(d.payments||[]).reduce((x,p)=>x+num(p.amount),0);
    if(paid>0){o.paidBack=M(paid);o.originally=M(num(d.amount));}
    if(d.interest&&d.interest.enabled){
      o.interest=d.interest.type==='pct'
        ? d.interest.rate+'% per '+d.interest.freq+(d.interest.compound?', compounding':', simple')
        : M(d.interest.flatAmount)+' flat per '+d.interest.freq;
    }
    return o;
  });
  const goals=(state.goals||[]).map(g=>({
    name:g.name,target:M(g.target),saved:M(g.saved),
    percent:g.target>0?+(((g.saved||0)/g.target)*100).toFixed(1):0,
    by:(g.date||g.deadline)?String(g.date||g.deadline).split('T')[0]:null,
    monthlyPlan:g.monthly?M(g.monthly):null,
    remaining:M(Math.max(0,num(g.target)-num(g.saved))),
    fundedBy:(g.linkedAssetIds||[]).map(id=>{
      const a=(state.assets||[]).find(x=>x.id===id);return a?stripParens(a.name):null;
    }).filter(Boolean),
  }));
  // Recurring investments: what is committed, and what is already overdue.
  const recurs=(state.recurs||[]).filter(r=>r.active!==false).map(r=>{
    const bill=recurKind(r)==='bill';
    const o={name:r.name,amount:M(r.amount),every:r.freq||'monthly',
      kind:bill?'bill (money out)':'investment (money in)',
      into:bill?spendCat(r.spendCat).label:catLabel(r.category)};
    if(!bill&&r.coinName)o.buys=r.coinName;
    if(r.nextDue){o.nextDue=String(r.nextDue).split('T')[0];
      if(o.nextDue<=dayNow)o.dueNow=true;}
    if(r.runCount)o.timesRun=r.runCount;
    return o;
  });
  // Habits, so "am I sticking to it" is answerable.
  const hAnchor=habitShift(today,0),hDays=new Date(hAnchor.getFullYear(),hAnchor.getMonth()+1,0).getDate();
  const habitList=(habits()||[]).map(h=>({
    name:h.name,
    doneThisMonth:habitMonthCount(h.id,hAnchor),
    ofDays:hDays,
    goal:habitMonthGoal(h,hAnchor),started:habitStart(h)||null,
    currentStreak:habitStreak(h.id),
  }));
  // Recent ledger in full plus income totals by kind.
  const ledger=(state.transactions||[]).slice().sort((a,b)=>
    new Date(b.date||0)-new Date(a.date||0));
  const recentTx=ledger.slice(0,30).map(t=>{
    const o={date:String(t.date||'').split('T')[0],what:stripParens(txDisplayName(t)),
      // The app's own wording (a deposit is not a purchase).
      type:(txTypeLabel(t)||'BUY').toLowerCase(),amount:M(t.amount)};
    if(t.enteredQty!=null||t.qty!=null)o.qty=t.enteredQty!=null?t.enteredQty:t.qty;
    if(t.enteredUnit)o.unit=t.enteredUnit;
    if(t.incomeKind)o.incomeKind=t.incomeKind;
    return o;
  });
  const incomeByKind={};
  ledger.filter(t=>(t.txType||t.type)==='income').forEach(t=>{
    const k=t.incomeKind||'Other';
    incomeByKind[k]=+((incomeByKind[k]||0)+M(t.amount)).toFixed(2);
  });
  // This month, whichever month the pages are showing.
  const mk=monthKey(today),sum=monthSummary(mk),st=budgetStatus(mk);
  const spendByCat={};
  Object.entries(sum.byCat).forEach(([id,v])=>{spendByCat[spendCat(id).label]=M(v);});
  const spending={month:mk,income:M(sum.income),spent:M(sum.spent),kept:M(sum.saved),byCategory:spendByCat};
  if(st)spending.budget={total:M(st.total),spent:M(st.spent),
    left:M(st.left),status:st.statusLabel,forecast:M(st.forecast),dayOfMonth:st.dayNow+'/'+st.dim};
  const lastMk=shiftMonth(mk,-1),last=monthSummary(lastMk);
  if(last.count)spending.lastMonth={month:lastMk,income:M(last.income),spent:M(last.spent)};

  // Everything the screens show. Never the PIN, session token or raw price cache.
  // Individual spends, not just totals.
  const spendRows=(state.spends||[]).slice()
    .sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
  const recentSpends=spendRows.slice(0,60).map(s=>{
    const o={date:String(s.date||'').split('T')[0],
      kind:s.kind==='income'?'income':'expense',
      amount:M(s.amount),category:spendCat(s.category).label};
    if(s.note)o.note=clip(s.note,60);
    if(s.account){const a=(state.assets||[]).find(x=>x.id===s.account);
      if(a)o.account=stripParens(a.name);}
    return o;
  });
  // A year of months, so a trend question has something to stand on.
  const spendHistory=[];
  for(let i=0;i<12;i++){
    const k=shiftMonth(mk,-i),m=monthSummary(k);
    if(!m.count&&i>1)continue;
    spendHistory.push({month:k,income:M(m.income),spent:M(m.spent),
      kept:M(m.income-m.spent),entries:m.count});
  }
  // Per-category budget.
  if(st){
    const bud=budgetFor(mk),byG={};
    SPEND_GROUPS.forEach(g=>{
      const planned=num(bud[g.id]);
      if(planned>0)byG[g.label]={planned:M(planned),spent:M(num(sum.byGroup&&sum.byGroup[g.id]))};
    });
    if(Object.keys(byG).length)spending.budget.byGroup=byG;
  }
  // Past sales against today's price, the same numbers the Reports card shows.
  let sellReview=null;
  try{
    const hs=hindsightRows(),HT=hindsightTotals(hs);
    if(hs.length)sellReview={
      totalSaved:M(HT.saved),totalMissed:M(HT.missed),net:M(HT.net),
      compared:HT.priced,noPriceToCompare:HT.unpriced,
      meaning:'positive means the price fell after selling, so selling saved that much; negative means it rose and that profit was missed',
      excludes:'commission, DP charges, capital gains tax, bonus or rights adjustments, and what was done with the proceeds',
      rows:hs.slice(0,25).map(r=>({name:stripParens(r.name),qty:r.qty,unit:r.unit,
        soldAt:M(r.sellPrice),nowAt:r.ltp===null?null:M(r.ltp),
        priceFrom:(HS_SRC[r.src]||{}).lbl||null,
        perUnit:r.diff===null?null:M(r.diff),
        savedOrMissed:r.total===null?null:M(r.total),sales:r.sales.length})),
    };
  }catch(e){}
  // What the person is aiming at, and how far the real book has drifted.
  let allocation=null;
  try{
    const t=allocTargets(),keys=Object.keys(t).filter(k=>num(t[k])>0);
    if(keys.length){
      const total=(state.assets||[]).reduce((x,a)=>x+getAssetCurrentValue(a),0);
      allocation=keys.map(k=>{
        const have=(state.assets||[]).filter(a=>a.category===k)
          .reduce((x,a)=>x+getAssetCurrentValue(a),0);
        const actual=total>0?(have/total)*100:0;
        return {category:catLabel(k),targetPct:+num(t[k]).toFixed(1),
          actualPct:+actual.toFixed(1),driftPct:+(actual-num(t[k])).toFixed(1),
          value:M(have)};
      });
    }
  }catch(e){}
  // Price sources and ages.
  const priceInfo={
    coinsAndMetals:lastPriceTs?relTime(lastPriceTs):'never fetched',
    online:navigator.onLine!==false,
  };
  if(typeof nepseAsOf!=='undefined'&&nepseAsOf){
    priceInfo.nepse=relTime(Date.parse(nepseAsOf));
    priceInfo.nepseStale=!!nepseStale;
    priceInfo.nepseSymbolsQuoted=Object.keys(nepsePrices||{}).length;
  }
  // Backup, sync and currency state.
  const appState={
    displayCurrency:currentCurrency.code,
    baseCurrency:baseCode(),
    signedIn:!!(typeof supabaseUser!=='undefined'&&supabaseUser),
    lastCloudSync:state.lastUpdated?relTime(Date.parse(state.lastUpdated)):'never',
    lastBackup:state.settings.lastBackupTs?relTime(state.settings.lastBackupTs):'never',
    autoBackup:state.settings.autoBackup!==false,
    balancesHidden:!!state.settings.hideBalance,
    appLock:!!state.settings.pinEnabled,
    version:'Paisafolio '+BUILD_ID,
    counts:{assets:(state.assets||[]).length,transactions:ledger.length,
      spendEntries:spendRows.length,debts:(state.debts||[]).length,
      goals:(state.goals||[]).length,habits:(habits()||[]).length,
      recurring:(state.recurs||[]).length},
  };

  const split=(typeof buildPnLSplit==='function')?buildPnLSplit():null;
  // Net worth by month: the last reading of each.
  const byMonth=new Map(buildNetWorthSeries().map(p=>[p.date.slice(0,7),M(p.netWorth)]));
  const hist=[...byMonth].map(([month,netWorth])=>({month,netWorth}));
  return {
    currency:currentCurrency.code,symbol:currentCurrency.sym,
    today:dayKey(today),
    netWorth:M(calcNetWorth()),
    totals:{
      assets:M((state.assets||[]).reduce((s,a)=>s+getAssetCurrentValue(a),0)),
      owedToMe:M((state.debts||[]).filter(d=>d.type==='owed').reduce((s,d)=>s+debtRemaining(d),0)),
      iOwe:M((state.debts||[]).filter(d=>d.type==='iowe').reduce((s,d)=>s+debtRemaining(d),0)),
    },
    realisedGain:split?M(split.realized):null,
    unrealisedGain:split?M(split.unrealized):null,
    byCategory:byCat,assets,debts,goals,spending,
    cashTotal:M((state.assets||[]).filter(a=>a.category==='liquidity')
      .reduce((x,a)=>x+getAssetCurrentValue(a),0)),
    recurring:recurs,
    habits:habitList,
    investmentIncomeByKind:incomeByKind,
    recentTransactions:recentTx,
    transactionCount:ledger.length,
    netWorthByMonth:hist.slice(-18),
    recentSpending:recentSpends,
    spendingByMonth:spendHistory,
    sellReview,
    allocationTargets:allocation,
    prices:priceInfo,
    app:appState,
    recordable:aiRecordable(),
  };
}

// Trim here to stay valid JSON under the server's cap; `trimmed` says what was dropped.
const AI_SNAPSHOT_BUDGET=120000;
function fitSnapshot(snap){
  const steps=[
    ['recentSpending',30],['recentTransactions',20],
    ['recentSpending',15],['spendingByMonth',6],
    ['recentTransactions',10],['netWorthByMonth',12],
  ];
  let out=snap,i=0;
  const size=()=>{try{return JSON.stringify(out).length;}catch(e){return 0;}};
  while(size()>AI_SNAPSHOT_BUDGET&&i<steps.length){
    const [key,n]=steps[i++];
    if(Array.isArray(out[key])&&out[key].length>n){
      out[key]=out[key].slice(0,n);
      out.trimmed=out.trimmed||{};
      out.trimmed[key]='only the most recent '+n+' are included';
    }
  }
  if(size()>AI_SNAPSHOT_BUDGET&&Array.isArray(out.assets)&&out.assets.length>150){
    out.assets=out.assets.slice(0,150);
    out.trimmed=out.trimmed||{};out.trimmed.assets='largest 150 only';
  }
  if(out.sellReview&&size()>AI_SNAPSHOT_BUDGET&&(out.sellReview.rows||[]).length>10){
    out.sellReview.rows=out.sellReview.rows.slice(0,10);
    out.trimmed=out.trimmed||{};out.trimmed.sellReview='top 10 rows only, totals are still complete';
  }
  return out;
}

function openAI(){
  document.documentElement.classList.remove('fo-new');
  aiChatsInit();aiCloseDrawer();aiCloseModelMenu();
  renderAIThread();aiSyncHeader();
  loadAiSetup().then(()=>{if(!aiThread.length)renderAIThread();}).catch(()=>{});
  aiPullSoon();
  openModal('aiModal');
  // No auto-focus: the keyboard would cover the suggestions.
}
function aiAsk(q){
  const inp=el('aiInput');
  if(inp)inp.value=q;
  sendAI();
}
// Set while an answer is on its way; stopping keeps what has been written.
let _aiStop=null;
function stopAI(){if(_aiStop)_aiStop.abort();finishAiReveal();}
const aiTell=t=>aiThread.push({role:'model',error:true,...t});
async function sendAI(){
  if(aiBusy){stopAI();return;}
  const inp=el('aiInput'),q=inp.value.trim(),img=aiImage;
  if(!q&&!img)return;
  inp.value='';autoGrowAI();aiImage=null;syncAiImageRow();
  aiThread.push({role:'user',text:q,img:img?img.thumb:null});
  const byok=aiByok(),set=aiSetup();
  if(!byok&&!set.shared&&_aiSetupAt){
    aiTell(set.own===false?{text:'Folio is not available right now.'}:{text:'Folio needs an AI key.',setup:true,detail:'Add a key from any AI provider (Google Gemini, OpenAI, Claude, Groq and more). Free keys work.'});
    renderAIThread();return;
  }
  aiBusy=true;_aiStop=new AbortController();folioBusy(true);
  renderAIThread(true);
  let msg=null;
  try{
    const res=await fetch('/api/ai',{
      method:'POST',headers:byok?{'Content-Type':'application/json'}:await signedHeaders(),signal:_aiStop.signal,
      body:JSON.stringify({
        message:q,
        image:img?{mime:img.mime,data:img.data}:undefined,
        snapshot:fitSnapshot(aiSnapshot()),
        // Everything before this turn, so follow-ups have something to attach to.
        history:aiThread.slice(0,-1).slice(-12).map(t=>({role:t.role,text:(t.img?'[sent a photo] ':'')+aiHistoryText(t)})).filter(t=>t.text.trim()),
        byok,live:set.reply==='live',
      }),
    });
    if(res.ok&&/ndjson/.test(res.headers.get('content-type')||'')){
      aiThread.push(msg={role:'model',text:'',shown:0});
      await readLiveAnswer(res,msg);
    }else{
      const d=await res.json().catch(()=>({}));
      if(!res.ok||d.error)aiTell({text:d.error||'Could not reach Folio.',setup:!!d.setup,signIn:!!d.signIn,detail:d.detail});
      else{aiThread.push(msg={role:'model',text:'',shown:0});aiFinish(msg,d.text);await revealAnswer(msg);}
    }
  }catch(e){
    if(msg&&msg.text)aiFinish(msg,msg.text);
    else{if(msg)aiThread.splice(aiThread.indexOf(msg),1);
      aiTell({text:e.name==='AbortError'?'Stopped.':e.said||(navigator.onLine?'Could not reach Folio.':'You are offline. Folio needs a connection.')});}
  }
  aiBusy=false;_aiStop=null;
  if(msg){delete msg.shown;delete msg.filling;}
  renderAIThread();haptic('tap');folioDone();
}
// The whole reply, split into its words and the entries and charts it proposes.
function aiFinish(msg,text){
  const pb=parseAiBlocks(text);
  msg.text=pb.text||(pb.blocks.length?'':'No answer came back.');msg.blocks=pb.blocks;
}
// What can be shown of an answer still being written: entries and charts wait until it is whole.
function aiSoFar(raw){return raw.replace(/```[ \t]*folio-(?:action|chart)[\s\S]*?(?:```|$)/g,'').replace(/`{1,3}[ \t]*[a-z-]*$/,'').trimEnd();}
// One JSON object per line: {t} more words, {again} starts over, {done,text} the whole, {error}.
async function readLiveAnswer(res,msg){
  const from=res.body.getReader(),read=new TextDecoder();
  let left='',raw='',whole=null,ended=false;
  const drawn=revealLive(msg,()=>ended);
  try{
    for(;;){
      const {done,value}=await from.read();if(done)break;
      const lines=(left+read.decode(value,{stream:true})).split('\n');left=lines.pop();
      for(const l of lines){
        if(!l)continue;
        const o=JSON.parse(l);
        if(o.t){raw+=o.t;msg.text=aiSoFar(raw);const filling=(raw.match(/```/g)||[]).length%2===1&&/```[ \t]*folio-[^`]*$/.test(raw);if(filling!==!!msg.filling){msg.filling=filling;renderAIThread();}}
        else if(o.again){raw='';msg.text='';msg.shown=0;}
        else if(o.done)whole=o.text;
        else if(o.error)throw Object.assign(new Error(o.error),{said:o.error});
      }
    }
    if(whole==null&&!raw)throw new Error('cut off');
    const pb=parseAiBlocks(whole==null?raw:whole);
    msg.text=pb.text;msg.blocks=pb.blocks;
    ended=true;await drawn;
    if(!pb.text&&!pb.blocks.length)msg.text='No answer came back.';
  }finally{ended=true;}
}
// FOLIO CONVERSATIONS
// Every chat is kept on this device (per account) and, when the account has the ai_chats table,
// synced to it so it follows you to another device. A new chat only exists once you send something.
const AI_CHATS_MAX=120,AI_MSGS_MAX=300,AI_CHATS_BYTES=3e6;
let aiChats=[],aiChatId=null,aiChatsFor=null,_aiDirty=new Set(),_aiSaveT=null,_aiSyncOff=false,_aiLastPull=0;
let _aiMenuId=null,_aiRenId=null;
const aiChatById=id=>aiChats.find(c=>c.id===id);
const aiChatsKey=()=>'pf_ai_chats:'+((window.supabaseUser&&supabaseUser.id)||'local');
function aiChatsInit(){
  const who=aiChatsKey();if(aiChatsFor===who)return;
  aiChatsFor=who;aiChats=[];aiChatId=null;aiThread=[];_aiDirty=new Set();_aiLastPull=0;_aiSyncOff=false;
  try{const d=JSON.parse(lsGet(who)||'null');if(d&&Array.isArray(d.chats))aiChats=d.chats.filter(c=>c&&c.id&&Array.isArray(c.msgs));
    _aiDirty=new Set(d&&d.dirty||[]);}catch(e){}
  // A reply that was mid-reveal when the app closed is shown whole.
  aiChats.forEach(c=>c.msgs.forEach(m=>{delete m.shown;}));
}
function aiChatsStore(){
  const clean=c=>({...c,msgs:c.msgs.slice(-AI_MSGS_MAX).map(m=>{const x={...m};delete x.shown;if(x.blocks)x.blocks=x.blocks.map(b=>{const y={...b};delete y.drawn;return y;});return x;})});
  let list=aiChats.map(clean);
  const size=()=>{try{return JSON.stringify(list).length;}catch(e){return 0;}};
  // Over budget: the oldest unpinned chats go first.
  while(list.length>1&&(list.length>AI_CHATS_MAX||size()>AI_CHATS_BYTES)){
    const i=list.map((c,k)=>[c,k]).filter(([c])=>!c.pinned&&c.id!==aiChatId).sort((a,b)=>a[0].updated-b[0].updated)[0];
    if(!i)break;list.splice(i[1],1);
  }
  if(list.length!==aiChats.length)aiChats=aiChats.filter(c=>list.some(x=>x.id===c.id));
  lsSet(aiChatsKey(),JSON.stringify({chats:list,dirty:[..._aiDirty]}));
}
function aiChatDirty(id){_aiDirty.add(id);}
// First words of the first message become the title; a rename sticks.
function aiAutoTitle(msgs){
  const u=msgs.find(m=>m.role==='user');
  const t=((u&&u.text)||'').replace(/\s+/g,' ').trim();
  return t?(t.length>48?t.slice(0,47).trimEnd()+'…':t):(u&&u.img?'Photo':'New chat');
}
// Called after every render of the thread: creates the chat on the first message, then keeps it current.
function aiChatPersistSoon(){
  if(!aiThread.length)return;
  clearTimeout(_aiSaveT);_aiSaveT=setTimeout(aiChatPersist,500);
}
function aiChatPersist(){
  if(!aiThread.length)return;
  let c=aiChatId&&aiChatById(aiChatId);
  if(!c){
    const p=aiActiveProfile();
    c={id:uid(),title:aiAutoTitle(aiThread),pinned:false,created:Date.now(),updated:Date.now(),pid:p?p.id:AI_BUILT_IN,msgs:aiThread};
    aiChats.unshift(c);aiChatId=c.id;
  }
  c.msgs=aiThread;c.updated=Date.now();
  aiChatDirty(c.id);aiChatsStore();aiSyncHeader();aiPushSoon();
}
function aiBusyGuard(){if(aiBusy){toast('Folio is still answering','error');return true;}return false;}
function aiNewChat(){
  if(aiBusyGuard())return;
  clearTimeout(_aiSaveT);aiChatPersist();
  aiChatId=null;aiThread=[];_aiRenId=null;_aiMenuId=null;
  aiCloseDrawer();aiCloseModelMenu();renderAIThread();haptic('tap');
}
function aiOpenChat(id){
  if(aiBusyGuard())return;
  const c=aiChatById(id);if(!c)return;
  clearTimeout(_aiSaveT);aiChatPersist();
  aiChatId=c.id;aiThread=c.msgs;_aiMenuId=null;_aiRenId=null;
  if(c.pid&&(c.pid===AI_BUILT_IN?aiShared():aiProfiles().some(p=>p.id===c.pid)))lsSet(AI_ACT_KEY,c.pid);
  aiCloseDrawer();renderAIThread();haptic('tap');
}
function aiRenameCurrent(){
  if(!aiChatId){return;}
  _aiRenId=aiChatId;_aiMenuId=null;aiOpenDrawer();
}
function aiRenameCommit(id,val){
  const c=aiChatById(id);_aiRenId=null;
  const t=String(val||'').replace(/\s+/g,' ').trim().slice(0,80);
  if(c&&t&&t!==c.title){c.title=t;c.titled=true;c.updated=Date.now();aiChatDirty(id);aiChatsStore();aiPushSoon();}
  aiRenderDrawer();aiSyncHeader();
}
function aiPinChat(id){
  const c=aiChatById(id);if(!c)return;
  c.pinned=!c.pinned;_aiMenuId=null;aiChatDirty(id);aiChatsStore();aiPushSoon();aiRenderDrawer();haptic('tap');
}
async function aiDeleteChat(id){
  const c=aiChatById(id);if(!c)return;
  aiCloseRowMenu();
  if(id===aiChatId&&aiBusyGuard())return;
  if(!await askConfirm({title:'Delete this chat?',message:'"'+c.title+'" is removed from all your devices.',confirmText:'Delete'}))return;
  aiChats=aiChats.filter(x=>x.id!==id);
  aiTomb(id);
  if(id===aiChatId){aiChatId=null;aiThread=[];renderAIThread();}
  _aiMenuId=null;aiChatsStore();aiPushSoon();aiRenderDrawer();haptic('tap');
}
async function aiDeleteAllChats(){
  if(aiBusyGuard()||!aiChats.length)return;
  if(!await askConfirm({title:'Delete all chats?',message:'All '+aiChats.length+' conversations are removed from all your devices. Pinned ones too.',confirmText:'Delete all'}))return;
  aiChats.forEach(c=>aiTomb(c.id));
  aiChats=[];aiChatId=null;aiThread=[];aiChatsStore();aiPushSoon();renderAIThread();aiRenderDrawer();haptic('tap');
}
// A deleted chat is remembered as a stub so other devices drop it too.
function aiTomb(id){aiChatDirty(id);const t=lsGet(aiChatsKey()+':gone');let g=[];try{g=JSON.parse(t||'[]');}catch(e){}g.push(id);lsSet(aiChatsKey()+':gone',JSON.stringify(g.slice(-300)));}
function aiGone(){try{return JSON.parse(lsGet(aiChatsKey()+':gone')||'[]');}catch(e){return[];}}
function aiCopyChat(id){
  const c=aiChatById(id);if(!c)return;
  const txt=c.title+'\n\n'+c.msgs.map(m=>(m.role==='user'?'You: ':'Folio: ')+(m.role==='user'?(m.text||'[photo]'):aiHistoryText(m))).join('\n\n');
  _aiMenuId=null;aiRenderDrawer();
  (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>toast('Chat copied','success'),()=>toast('Could not copy','error'));
}
// DRAWER
function aiOpenDrawer(){
  aiChatsInit();const d=el('aiDrawer');if(!d)return;
  d.hidden=false;requestAnimationFrame(()=>d.classList.add('open'));
  el('aiDrawerBtn').setAttribute('aria-expanded','true');aiRenderDrawer();aiPullSoon(true);
}
function aiCloseDrawer(){
  const d=el('aiDrawer');if(!d||d.hidden)return;
  d.classList.remove('open');aiCloseRowMenu();_aiRenId=null;
  el('aiDrawerBtn').setAttribute('aria-expanded','false');
  setTimeout(()=>{if(!d.classList.contains('open'))d.hidden=true;},motionOff()?0:240);
}
function aiToggleDrawer(){aiCloseModelMenu();const d=el('aiDrawer');(d&&!d.hidden&&d.classList.contains('open'))?aiCloseDrawer():aiOpenDrawer();}
function aiGroupOf(t){
  const d0=new Date();d0.setHours(0,0,0,0);const day=864e5,age=d0.getTime()-t;
  return t>=d0.getTime()?'Today':age<=day?'Yesterday':age<=7*day?'Previous 7 days':age<=30*day?'Previous 30 days':'Older';
}
function aiRenderDrawer(){
  const host=el('aiChatList');if(!host)return;
  const q=(el('aiChatSearch').value||'').trim().toLowerCase();
  let list=aiChats.filter(c=>!q||c.title.toLowerCase().includes(q)||c.msgs.some(m=>(m.text||'').toLowerCase().includes(q)));
  list=list.slice().sort((a,b)=>b.updated-a.updated);
  const groups=[];const put=(name,items)=>{if(items.length)groups.push([name,items]);};
  put('Pinned',list.filter(c=>c.pinned));
  const rest=list.filter(c=>!c.pinned);
  ['Today','Yesterday','Previous 7 days','Previous 30 days','Older'].forEach(g=>put(g,rest.filter(c=>aiGroupOf(c.updated)===g)));
  const row=c=>{
    const cur=c.id===aiChatId,ren=_aiRenId===c.id,open=_aiMenuId===c.id,jid=jsAttr(c.id);
    return `<div class="ai-row${cur?' cur':''}${open?' menu':''}" data-id="${esc(c.id)}">`+
      (ren?`<input class="ai-ren" id="aiRenIn" maxlength="80" value="${esc(c.title)}" aria-label="Chat name" onkeydown="if(event.key==='Enter')this.blur();if(event.key==='Escape'){this.dataset.x=1;this.blur();}" onblur="aiRenameCommit('${jid}',this.dataset.x?null:this.value)"/>`
        :`<button class="ai-row-main" onclick="aiOpenChat('${jid}')"><span class="ai-row-t">${esc(c.title)}</span></button>`+
         `<button class="ai-row-more" onclick="aiRowMenu('${jid}')" aria-label="Chat options" aria-haspopup="menu" aria-expanded="${open}"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>`)+
`</div>`;
  };
  host.innerHTML=groups.length?groups.map(([n,items])=>`<div class="ai-grp">${esc(n)}</div>`+items.map(row).join('')).join('')
    :`<div class="ai-dr-empty">${q?'No chats match.':'Your conversations will show up here.'}</div>`;
  el('aiDelAll').style.display=aiChats.length?'':'none';
  const st=el('aiSyncState');if(st)st.textContent=!window.supabaseUser?'Saved on this device':_aiSyncOff?'Saved on this device only':'Synced to your account';
  const ri=el('aiRenIn');if(ri&&document.activeElement!==ri){ri.focus();ri.select();}
  aiPlaceRowMenu();
  attachContextMenu(host,'.ai-row-main',n=>{_aiMenuId=n.parentElement.dataset.id;aiRenderDrawer();});
}
function aiRowMenu(id){_aiMenuId=_aiMenuId===id?null:id;aiRenderDrawer();}
function aiCloseRowMenu(){if(!_aiMenuId)return false;_aiMenuId=null;aiRenderDrawer();return true;}
// The options of one chat, floating by its row: from the dots, or by holding the chat.
const AI_ROW_ICONS={ren:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>',pin:'<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v5"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',del:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'};
function aiPlaceRowMenu(){
  const pop=el('aiRowPop'),c=_aiMenuId&&aiChatById(_aiMenuId),row=c&&el('aiChatList').querySelector('.ai-row.menu');
  pop.hidden=el('aiRowPopBg').hidden=!row;if(!row)return;
  const id=jsAttr(c.id),item=(k,t,f)=>`<button role="menuitem" class="${k}" onclick="${f}('${id}')"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" aria-hidden="true">${AI_ROW_ICONS[k]}</svg>${t}</button>`;
  pop.innerHTML=item('ren','Rename','aiStartRename')+item('pin',c.pinned?'Unpin':'Pin','aiPinChat')+item('copy','Copy','aiCopyChat')+item('del','Delete','aiDeleteChat');
  // Under the row, or above it when there is no room below.
  const panel=pop.parentElement,p=panel.getBoundingClientRect(),r=row.getBoundingClientRect(),h=pop.offsetHeight,up=r.bottom+h+8>p.bottom;
  pop.classList.toggle('up',up);pop.style.top=Math.max(8,up?r.top-p.top-h-2:r.bottom-p.top+2)+'px';
}
function aiStartRename(id){_aiRenId=id;_aiMenuId=null;aiRenderDrawer();}
// HEADER: chat name and the AI in use
function aiSyncHeader(){
  const c=aiChatId&&aiChatById(aiChatId),t=el('aiTitle');
  if(t){t.textContent=c?c.title:'Folio';t.disabled=!c;}
  const p=aiActiveProfile(),m=el('aiModelPill'),fixed=aiSetup().own===false;
  m.textContent=p?aiProfLabel(p):aiShared()?'Built in':fixed?'':aiSetup().shared?'Sign in to use it':'Add an AI';
  m.classList.toggle('none',!aiReady());m.disabled=fixed;
}
function aiToggleModelMenu(e){
  if(e)e.stopPropagation();
  const m=el('aiModelMenu');if(!m)return;
  if(!m.hidden){aiCloseModelMenu();return;}
  aiCloseDrawer();
  const act=aiActiveProfile();
  m.innerHTML=(aiShared()?`<button class="${act?'':'on'}" onclick="aiPickModel('${AI_BUILT_IN}')"><b>Built in</b><span>Nothing to set up</span></button>`:'')
    +aiProfiles().map(p=>`<button class="${act&&act.id===p.id?'on':''}" onclick="aiPickModel('${jsAttr(p.id)}')"><b>${esc(aiProfName(p))}</b><span>${esc(p.model)}</span></button>`).join('')
    +`<button class="more" onclick="aiCloseModelMenu();openAiProfiles()">Manage AIs…</button>`;
  m.hidden=false;el('aiModelPill').setAttribute('aria-expanded','true');
  setTimeout(()=>document.addEventListener('click',aiCloseModelMenu,{once:true}),0);
}
function aiCloseModelMenu(){const m=el('aiModelMenu');if(m&&!m.hidden){m.hidden=true;const b=el('aiModelPill');if(b)b.setAttribute('aria-expanded','false');}}
function aiPickModel(id){aiCloseModelMenu();aiUseProfile(id);}
// ACCOUNT SYNC (table ai_chats). Fails quietly into device-only when the table is missing.
let _aiPushT=null;
function aiSyncOk(){return !_aiSyncOff&&sbClient&&window.supabaseUser;}
function aiSyncError(e){const m=String(e&&(e.message||e.code)||'');if(/ai_chats|schema cache|42P01|PGRST205|does not exist/i.test(m))_aiSyncOff=true;}
function aiPushSoon(){if(!aiSyncOk())return;clearTimeout(_aiPushT);_aiPushT=setTimeout(aiPush,2500);}
async function aiPush(){
  if(!aiSyncOk()||!_aiDirty.size)return;
  const ids=[..._aiDirty],uidv=supabaseUser.id,gone=new Set(aiGone());
  const rows=ids.map(id=>{
    const c=aiChatById(id);
    if(c)return {id,user_id:uidv,title:c.title.slice(0,200),pinned:!!c.pinned,data:{msgs:c.msgs.slice(-AI_MSGS_MAX),pid:c.pid||null,created:c.created,titled:!!c.titled},updated_at:new Date(c.updated).toISOString(),deleted_at:null};
    return gone.has(id)?{id,user_id:uidv,title:'',pinned:false,data:{},updated_at:new Date().toISOString(),deleted_at:new Date().toISOString()}:null;
  }).filter(Boolean);
  if(!rows.length){_aiDirty.clear();aiChatsStore();return;}
  try{
    const {error}=await sbClient.from('ai_chats').upsert(rows,{onConflict:'user_id,id'});
    if(error)throw error;
    ids.forEach(i=>_aiDirty.delete(i));aiChatsStore();
  }catch(e){aiSyncError(e);}
}
function aiPullSoon(force){if(Date.now()-_aiLastPull>(force?15e3:6e4))aiPull();}
async function aiPull(){
  if(!aiSyncOk())return;
  _aiLastPull=Date.now();
  try{
    const {data,error}=await sbClient.from('ai_chats').select('id,title,pinned,data,updated_at,deleted_at').eq('user_id',supabaseUser.id).order('updated_at',{ascending:false}).limit(AI_CHATS_MAX);
    if(error)throw error;
    let changed=false;
    for(const r of data||[]){
      const loc=aiChatById(r.id),ts=Date.parse(r.updated_at)||0;
      if(_aiDirty.has(r.id))continue;                       // our unsent change wins until it lands
      if(r.deleted_at){if(loc){aiChats=aiChats.filter(c=>c.id!==r.id);if(aiChatId===r.id&&!aiBusy){aiChatId=null;aiThread=[];renderAIThread();}changed=true;}continue;}
      if(!loc&&aiGone().includes(r.id))continue;
      if(loc&&loc.updated>=ts)continue;
      const d=r.data||{};if(!Array.isArray(d.msgs))continue;
      d.msgs.forEach(m=>{delete m.shown;});
      const c={id:r.id,title:String(r.title||'Chat').slice(0,200),pinned:!!r.pinned,created:d.created||ts,updated:ts,pid:d.pid||null,titled:!!d.titled,msgs:d.msgs};
      if(loc){if(loc.id===aiChatId&&aiBusy)continue;Object.assign(loc,c);if(loc.id===aiChatId){aiThread=loc.msgs;renderAIThread();}}
      else aiChats.push(c);
      changed=true;
    }
    if(changed){aiChatsStore();aiRenderDrawer();}
    if(_aiDirty.size)aiPush();
  }catch(e){aiSyncError(e);}
  aiRenderDrawer();
}

function autoGrowAI(){
  const t=el('aiInput');if(!t)return;
  t.style.height='auto';
  t.style.height=Math.min(120,t.scrollHeight)+'px';
}
function onAIKey(e){
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendAI();}
}
// HOW ANSWERS APPEAR. The admin picks: live as they are written, typed out, or all at once.
const AI_SPEEDS={fast:9,normal:20,slow:38};   // ms between words when typed out
let _aiRevealStop=false;
// Cut mid-way, bold text is closed early rather than showing its stars.
function aiCut(m){const t=m.text.slice(0,m.shown).replace(/\*$/,'');return (t.match(/\*\*/g)||[]).length%2?/\*\*$/.test(t)?t.slice(0,-2):t+'**':t;}
// Redraws only the last message, so a long chat stays smooth.
function drawReveal(msg){
  const host=el('aiThread'),last=host.querySelector('.revealing');
  if(!last){renderAIThread();return;}
  const low=host.scrollHeight-host.scrollTop-host.clientHeight<60;
  last.innerHTML=mdLite(aiCut(msg));if(low)host.scrollTop=host.scrollHeight;
}
function revealAnswer(msg){
  const {reply,speed}=aiSetup();
  if(reply==='once'||motionOff()){msg.shown=msg.text.length;return Promise.resolve();}
  _aiRevealStop=false;
  return new Promise(done=>{
    const step=()=>{
      const total=msg.text.length,next=msg.text.indexOf(' ',msg.shown+1);
      msg.shown=_aiRevealStop||next<0?total:next+1;
      if(msg.shown>=total){done();return;}
      drawReveal(msg);setTimeout(step,AI_SPEEDS[speed]||AI_SPEEDS.normal);
    };
    step();
  });
}
// Words arrive in lumps; this lets them out evenly, faster the further behind it is.
function revealLive(msg,ended){
  _aiRevealStop=motionOff();
  return new Promise(done=>{
    const step=()=>{
      const total=msg.text.length,behind=total-msg.shown;
      if(ended()&&(behind<=0||_aiRevealStop)){msg.shown=total;done();return;}
      if(behind>0){msg.shown=_aiRevealStop?total:Math.min(total,msg.shown+Math.max(3,Math.ceil(behind/9)));drawReveal(msg);}
      setTimeout(step,33);
    };
    step();
  });
}
// Tapping the thread while it unrolls shows the rest at once.
function finishAiReveal(){_aiRevealStop=true;}
function renderAIThread(thinking){
  const host=el('aiThread');if(!host)return;
  const send=el('aiSendBtn');send.classList.toggle('stop',aiBusy);send.setAttribute('aria-label',aiBusy?'Stop':'Send');
  if(!aiThread.length&&!thinking){
    host.innerHTML=`<div class="ai-intro"><div class="ai-scene"><div class="scene" aria-hidden="true"></div><div class="front-ridge" aria-hidden="true"></div>${folioMark(44)}<h3>Ask about your money, or tell me what happened</h3></div>`
      +`<p>Say what you spent, lent, bought or sold, or send a photo of a receipt. I fill in the entry and you check it before it is saved.</p>`
      +`<div class="ai-chips">${AI_SUGGESTIONS.map(s=>`<button class="ai-chip" onclick="aiAsk(${JSON.stringify(s).replace(/"/g,'&quot;')})">${esc(s)}</button>`).join('')}</div>`
      +`<p class="ai-privacy">To answer, a summary of your figures goes to ${aiActiveProfile()?'the AI service you chose':'an outside AI service'}, through this app\u2019s server. The app does not keep it there.</p></div>`;
    fillScenes();
    return;
  }
  let html=aiThread.map((t,mi)=>{
    if(t.role==='user')return (t.img?`<img class="ai-msg-img" src="${t.img}" alt="Your photo"/>`:'')+(t.text?`<div class="ai-msg user">${esc(t.text)}</div>`:'');
    if(t.error)return `<div class="ai-msg err">${esc(t.text)}${t.detail?`<span class="ai-err-detail">${esc(t.detail)}</span>`:''}${t.setup?`<button class="ai-open" onclick="closeModal('aiModal');openAiKey()">Add your AI key${svgIcon('chevron',14)}</button>`:''}${t.signIn&&!window.supabaseUser?`<button class="ai-open" onclick="closeModal('aiModal');openAuthModal()">Sign in${svgIcon('chevron',14)}</button>`:''}</div>`;
    // `shown` is there while an answer is still coming in.
    const revealing=t.shown!==undefined;
    const body=revealing?aiCut(t):t.text;
    const extra=!revealing&&t.blocks&&t.blocks.length?aiBlocksHtml(mi,t):'';
    return (body.trim()?`<div class="ai-msg model${revealing?' revealing':''}">${mdLite(body)}</div>`:'')+extra;
  }).join('');
  const at=aiThread[aiThread.length-1];
  if(thinking||(aiBusy&&(!at.text||at.filling)))html+=`<div class="ai-msg model thinking" role="status">${folioMark(24)}<span>${at.filling?'Filling it in':'Reading your figures'}</span></div>`;
  host.innerHTML=html;
  mountAiCharts(host);
  host.scrollTop=host.scrollHeight;
  aiChatPersistSoon();
}

// FOLIO ACTIONS AND CHARTS
// The model proposes entries and charts as fenced JSON blocks. Nothing is written until
// the person taps Save, and every field is re-checked here: the reply is untrusted.
const AI_ACTIONS=['expense','income','lend','borrow','buy','sell','open'];
const AI_PALETTE=['#f5a623','#16d6a4','#5aa6ff','#b39bff','#ff5b75','#ff7b3a','#ffd700','#8d99ae'];
let _aiCharts=[];
// What Folio needs to fill an entry in: real category ids, accounts and people.
function aiRecordable(){
  const rate=getCurrRate(currentCurrency.code);
  return {
    expenseCategories:SPEND_CATS.map(c=>({id:c.id,label:c.label})),
    incomeCategories:INCOME_CATS.map(c=>({id:c.id,label:c.label})),
    accounts:cashAccounts().map(a=>({id:a.id,name:a.name,balance:+(num(a.value)*rate).toFixed(2)})),
    defaultAccount:(()=>{const d=defaultSpendAccount();const a=cashAccounts().find(x=>x.id===d);return a?a.name:null;})(),
    people:[...new Set((state.debts||[]).map(d=>d.name).filter(Boolean))].slice(0,50),
    holdings:(state.assets||[]).filter(a=>a.category!=='liquidity').slice(0,120).map(a=>{
      const o={id:a.id,name:stripParens(a.name),type:a.category};
      if(a.ticker)o.ticker=a.ticker;if(a.unit)o.unit=a.unit;if(a.qty!=null)o.qty=a.qty;if(assetNoQty(a))o.noQuantity=true;return o;}),
    currencies:CURRENCIES.map(c=>c.code),
  };
}
function parseAiBlocks(src){
  const blocks=[];
  const text=String(src||'').replace(/```[ \t]*folio-(action|chart)[ \t]*\n([\s\S]*?)```/g,(m,kind,body)=>{
    let d=null;try{d=JSON.parse(body.trim());}catch(e){}
    (Array.isArray(d)?d:[d]).forEach(x=>{const v=kind==='action'?cleanAiAction(x):cleanAiChart(x);if(v)blocks.push({kind,data:v,state:'new'});});
    return '';
  }).replace(/\n{3,}/g,'\n\n').trim();
  return {text,blocks:blocks.slice(0,12)};
}
function isDayStr(v){return /^\d{4}-\d{2}-\d{2}$/.test(String(v||''))&&!isNaN(parseDay(v));}
function cleanAiAction(x){
  if(!x||typeof x!=='object')return null;
  const a=String(x.action||'').toLowerCase();
  if(!AI_ACTIONS.includes(a))return null;
  if(a==='open'){const p=String(x.page||'');return PAGES.includes(p)?{action:a,page:p}:null;}
  if(a==='buy'||a==='sell')return cleanAiTrade(a,x);
  const amount=Number(x.amount);
  if(!isFinite(amount)||amount<=0||amount>1e12)return null;
  const date=isDayStr(x.date)?String(x.date):todayStr();
  const note=String(x.note||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,120);
  if(a==='expense'||a==='income'){
    const cats=a==='income'?INCOME_CATS:SPEND_CATS;
    let cat=cats.find(c=>c.id===x.category);
    if(!cat){const g=note?guessCategoryRule(note,a):null;cat=(g&&cats.find(c=>c.id===g.cat))||cats.find(c=>c.id==='other')||cats[0];}
    const accts=cashAccounts();let account=null;
    if(x.account){const k=String(x.account).toLowerCase();
      const f=accts.find(c=>c.id===x.account)||accts.find(c=>c.name.toLowerCase()===k)||accts.find(c=>c.name.toLowerCase().includes(k));
      if(f)account=f.id;}
    if(!account){const d=defaultSpendAccount();account=d===CASH_NONE?null:d;}
    return {action:a,amount,category:cat.id,note,date,account};
  }
  const person=String(x.person||x.name||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,60);
  if(!person)return null;
  return {action:a,amount,person,note,date,due:isDayStr(x.due)?String(x.due):''};
}
function aiFindAsset(k){
  if(!k)return null;const list=(state.assets||[]).filter(a=>a.category!=='liquidity');
  const q=String(k).trim().toLowerCase();if(!q)return null;
  return list.find(a=>a.id===k)||list.find(a=>stripParens(a.name).toLowerCase()===q)
    ||list.find(a=>(a.ticker||'').toLowerCase()===q||(a.coinId||'')===q)
    ||(q.length>=3?list.find(a=>a.name.toLowerCase().includes(q)):null)||null;
}
// A buy or sell. Two of quantity, price and total give the third.
function cleanAiTrade(a,x){
  const pos=v=>{const n=Number(v);return isFinite(n)&&n>0&&n<1e13?n:0;};
  let qty=pos(x.qty),price=pos(x.price);const total=pos(x.total);
  if(!price&&qty&&total)price=total/qty;
  if(!qty&&price&&total)qty=total/price;
  const priceCcy=CURRENCIES.some(c=>c.code===x.priceCcy)?x.priceCcy:currentCurrency.code;
  const date=isDayStr(x.date)?String(x.date):todayStr();
  const note=String(x.note||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,120);
  const asset=aiFindAsset(x.asset)||(x.new&&aiFindAsset(x.new.symbol||x.new.name));
  if(asset){
    if(assetNoQty(asset)){price=price||total;qty=1;}
    if(!qty||!price)return null;
    return {action:a,assetId:asset.id,name:stripParens(asset.name),unit:asset.unit||'',qty,price,priceCcy,date,note};
  }
  if(a==='sell')return null;
  const nw=x.new&&typeof x.new==='object'?x.new:{};
  const name=String(nw.name||x.asset||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,60);
  if(!name||!qty||!price)return null;
  const type=['crypto','stock','commodity','property','other'].includes(nw.type)?nw.type:'other';
  return {action:a,isNew:true,newType:type,name,symbol:String(nw.symbol||'').toUpperCase().replace(/[^A-Z0-9.-]/g,'').slice(0,15),
    unit:type==='commodity'&&['gram','tola','troy oz','kg','barrel','litre'].includes(nw.unit)?nw.unit:'',qty:type==='property'?1:qty,price,priceCcy,date,note};
}
function cleanAiChart(x){
  if(!x||typeof x!=='object')return null;
  const type=['bar','line','pie','doughnut'].includes(x.type)?x.type:'bar';
  const round=type==='pie'||type==='doughnut';
  const labels=(Array.isArray(x.labels)?x.labels:[]).slice(0,24).map(l=>String(l).slice(0,40));
  if(!labels.length)return null;
  const series=(Array.isArray(x.series)?x.series:[]).slice(0,round?1:3).map(sr=>({
    name:String((sr&&sr.name)||'').slice(0,40),
    data:labels.map((_,i)=>{const v=Number(sr&&Array.isArray(sr.data)?sr.data[i]:NaN);return isFinite(v)?v:0;}),
  })).filter(sr=>sr.data.some(v=>v!==0));
  if(!series.length)return null;
  return {type,title:String(x.title||'').slice(0,80),labels,series,unit:['money','percent','count'].includes(x.unit)?x.unit:'money'};
}
// The model keeps a note of what it proposed, so follow-ups make sense.
function aiHistoryText(t){
  if(!t.blocks||!t.blocks.length)return t.text;
  const notes=t.blocks.map(b=>b.kind==='chart'?`[chart shown: ${b.data.title||b.data.type}]`
    :b.data.action==='open'?`[offered to open ${b.data.page}]`
    :(b.data.action==='buy'||b.data.action==='sell')?`[proposed ${b.data.action} ${b.data.qty} ${b.data.name} at ${b.data.price} ${b.data.priceCcy}: ${b.state==='saved'?'saved by the user':b.state==='opened'?'opened in the form':'not saved yet'}]`
    :`[proposed ${b.data.action} ${b.data.amount}${b.data.person?' '+b.data.person:''}: ${b.state==='saved'?'saved by the user':b.state==='opened'?'opened in the form':'not saved yet'}]`);
  return (t.text?t.text+'\n':'')+notes.join('\n');
}
function aiBlk(m,b){const t=aiThread[m];return t&&t.blocks&&t.blocks[b];}
const aiToBase=v=>v/(getCurrRate(currentCurrency.code)||1);
function aiBlocksHtml(mi,t){
  const parts=[];let pending=0,lastSpend=-1;
  t.blocks.forEach((blk,bi)=>{let html='';
    if(blk.kind==='chart'){
      const round=blk.data.type==='pie'||blk.data.type==='doughnut';
      parts.push(`<div class="ai-chart">${blk.data.title?`<div class="ai-chart-t">${esc(blk.data.title)}</div>`:''}<div class="ai-chart-box${round?' round':''}"><canvas data-aichart="${mi}-${bi}" role="img" aria-label="${esc(blk.data.title||'Chart')}"></canvas></div></div>`);
      return;
    }
    const d=blk.data;
    if(d.action==='open'){parts.push(`<button class="ai-open" onclick="aiOpenPage(${mi},${bi})">Open ${esc(navPageLabel(d.page))}${svgIcon('chevron',14)}</button>`);return;}
    if(d.action==='buy'||d.action==='sell'){parts.push(aiTradeCard(mi,bi,blk));return;}
    const spend=d.action==='expense'||d.action==='income';
    if(spend){lastSpend=parts.length;if(blk.state==='new')pending++;}
    const cats=d.action==='income'?INCOME_CATS:SPEND_CATS;
    const cat=spend?(cats.find(c=>c.id===d.category)||{label:'Other'}).label:'';
    const acct=d.account?cashAccounts().find(a=>a.id===d.account):null;
    const head={expense:'Expense',income:'Income',lend:'You lent',borrow:'You borrowed'}[d.action];
    const what=spend?cat:d.person;
    const meta=[d.date===todayStr()?'Today':formatDate(parseDay(d.date)),
      acct?(d.action==='income'?'into ':'from ')+acct.name:'',d.due?'due '+formatDate(parseDay(d.due)):''].filter(Boolean).join(' · ');
    const sign=(d.action==='expense'||d.action==='lend')?'−':'+';
    const was=blk.state==='opened'?`<span class="ai-act-was">Opened before</span>`:'';
    const btns=blk.state==='saved'?`<span class="ai-act-done">${svgIcon('check',14)}Saved</span><button class="ai-act-btn ghost" onclick="aiUndoAction(${mi},${bi})">Undo</button>`
      :spend?`<button class="ai-act-btn ghost" onclick="aiEditAction(${mi},${bi})">Edit</button><button class="ai-act-btn" onclick="aiSaveAction(${mi},${bi})">Save</button>`
      :`<button class="ai-act-btn" onclick="aiEditAction(${mi},${bi})">Review and save</button>`;
    const btnsAll=was+btns;
    html+=`<div class="ai-act ${blk.state}"><div class="ai-act-top"><div class="ai-act-what"><span class="ai-act-kind">${head}</span><b>${esc(what)}</b>${d.note?`<span class="ai-act-note">${esc(d.note)}</span>`:''}</div>`+
      `<div class="ai-act-amt ${sign==='+'?'pos':'neg'}">${sign}${fmt(aiToBase(d.amount))}</div></div>`+
      `<div class="ai-act-bot"><span class="ai-act-meta">${esc(meta)}</span><span class="ai-act-btns">${btnsAll}</span></div></div>`;
    parts.push(html);
  });
  // "Save all" sits under the last entry it saves.
  if(pending>1)parts.splice(lastSpend+1,0,`<button class="ai-act-all" onclick="aiSaveAll(${mi})">Save all ${pending}</button>`);
  return parts.join('');
}
// One new spending entry, the same way the Add sheet records it. Returns an error or null.
function recordSpend(d){
  const amount=aiToBase(d.amount);
  const acct=d.account?(state.assets||[]).find(a=>a.id===d.account&&a.category==='liquidity'):null;
  if(d.action==='expense'&&acct){creditInterest(acct);if(num(acct.value)+1e-9<amount)return acct.name+' only has '+fmt(acct.value);}
  state.spends=state.spends||[];
  const rec={id:uid(),kind:d.action,amount,category:d.category,note:d.note||null,date:dayToISO(d.date),
    account:acct?acct.id:null,linkId:acct?uid():null};
  state.spends.push(rec);applySpendCash(rec);
  return {id:rec.id};
}
function aiSaveAction(m,b,quiet){
  const blk=aiBlk(m,b);if(!blk||(blk.state!=='new'&&blk.state!=='opened'))return false;
  const r=recordSpend(blk.data);
  if(typeof r==='string'){toast(r,'error');haptic('error');return false;}
  blk.state='saved';blk.recId=r.id;
  if(!quiet){saveState();renderAll();renderAIThread();haptic('success');toast(blk.data.action==='income'?'Income added':'Expense added','success');}
  return true;
}
function aiSaveAll(m){
  const t=aiThread[m];if(!t||!t.blocks)return;let n=0;
  t.blocks.forEach((blk,b)=>{if(blk.kind==='action'&&(blk.data.action==='expense'||blk.data.action==='income')&&aiSaveAction(m,b,true))n++;});
  if(n){saveState();renderAll();haptic('success');toast(n+' entries added','success');}
  renderAIThread();
}
function aiUndoAction(m,b){
  const blk=aiBlk(m,b);if(!blk||blk.state!=='saved')return;
  const rec=(state.spends||[]).find(x=>x.id===blk.recId);
  if(rec){reverseSpendCash(rec);state.spends=state.spends.filter(x=>x.id!==rec.id);saveState();renderAll();}
  blk.state='new';blk.recId=null;haptic('tap');renderAIThread();
}
// Opens the normal sheet with everything filled in.
function aiEditAction(m,b){
  const blk=aiBlk(m,b);if(!blk||(blk.state!=='new'&&blk.state!=='opened'))return;const d=blk.data;
  if(d.action==='expense'||d.action==='income'){
    openAddSpend(d.action);
    setMoneyField('spendAmount',aiToBase(d.amount));
    spendCatChoice=d.category;spendCatPicked=true;_catSettled=true;buildSpendCatSelect();
    el('spendNote').value=d.note||'';syncSpendNoteCopy();
    el('spendDate').value=d.date;
    spendAccountChoice=d.account||CASH_NONE;buildSpendAccountSelect();
  }else{
    openAddDebt();
    setDebtType(d.action==='lend'?'owed':'iowe');
    el('debtName').value=d.person;
    setMoneyField('debtAmount',aiToBase(d.amount));
    el('debtNote').value=d.note||'';
    el('debtLentDate').value=d.date;syncLentQuickBtns();
    if(d.due)setDueDateEnabled(true,d.due);
  }
  blk.state='opened';renderAIThread();
}
function aiOpenPage(m,b){const blk=aiBlk(m,b);if(!blk)return;closeModal('aiModal');goPage(blk.data.page);}
function mountAiCharts(host){
  _aiCharts.forEach(c=>{try{c.destroy();}catch(e){}});_aiCharts=[];
  if(!window.Chart)return;
  const T=themeColors(),sym=currentCurrency.sym;
  host.querySelectorAll('canvas[data-aichart]').forEach(cv=>{
    const [m,b]=cv.dataset.aichart.split('-').map(Number);const blk=aiBlk(m,b);if(!blk)return;
    const c=blk.data,round=c.type==='pie'||c.type==='doughnut';
    const fv=v=>c.unit==='percent'?(+v).toFixed(1)+'%':c.unit==='count'?String(Math.round(v)):sym+compactNum(v);
    const tip=v=>c.unit==='money'?sym+tipAmt(+v,0):fv(v);
    const ds=c.series.map((sr,i)=>round
      ?{label:sr.name,data:sr.data,backgroundColor:c.labels.map((_,j)=>AI_PALETTE[j%AI_PALETTE.length]),borderColor:T.card,borderWidth:2}
      :c.type==='line'
      ?{label:sr.name,data:sr.data,borderColor:AI_PALETTE[i],backgroundColor:AI_PALETTE[i],tension:.35,pointRadius:2,borderWidth:2}
      :{label:sr.name,data:sr.data,backgroundColor:AI_PALETTE[i],borderRadius:5,barPercentage:.75});
    // Only a chart's first appearance animates; later re-renders are instant.
    const anim={duration:(blk.drawn||motionOff())?0:500};blk.drawn=true;
    _aiCharts.push(new Chart(cv,{type:c.type,data:{labels:c.labels,datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:anim,
      plugins:{legend:{display:round||c.series.length>1,position:'bottom',labels:{color:T.text2,boxWidth:10,font:{size:10}}},
        tooltip:{callbacks:{label:x=>(x.dataset.label?x.dataset.label+': ':'')+tip(round?x.parsed:x.parsed.y)}}},
      scales:round?{}:{x:{ticks:{color:T.text3,font:{size:9},maxRotation:0,autoSkip:true},grid:{display:false}},
        y:{beginAtZero:true,ticks:{color:T.text3,font:{size:9},callback:v=>fv(v)},grid:{color:T.border}}}}}));
  });
}

// Minimal markdown: escape everything, then restore known shapes (bold, code, lists, tables).
function mdLite(src){
  // Pull code blocks and spans before escaping; placeholders are control characters.
  const code=[],pre=[];
  const marked=String(src||'').replace(/[\u0001\u0002]/g,'').replace(/```[^\n]*\n([\s\S]*?)(?:```|$)/g,(m,c)=>{pre.push(c.replace(/\n$/,''));return '\n\u0002'+(pre.length-1)+'\u0002\n';}).replace(/`([^`\n]+)`/g,(m,c)=>{code.push(c);return '\u0001'+(code.length-1)+'\u0001';});
  const lines=esc(marked).split('\n');
  const inline=s=>s
    .replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>')
    .replace(/\u0001(\d+)\u0001/g,(m,i)=>'<code>'+esc(code[+i])+'</code>');
  let out='',list=null,tbl=null;
  const closeList=()=>{if(list){out+='</'+list+'>';list=null;}};
  const closeTbl=()=>{if(tbl){out+='</tbody></table></div>';tbl=null;}};
  for(let i=0;i<lines.length;i++){
    const raw=lines[i],line=raw.trim();
    // Table: a pipe row followed by a --- separator row.
    if(!tbl&&/^\|.*\|$/.test(line)&&/^\|[\s:|-]+\|$/.test((lines[i+1]||'').trim())){
      closeList();
      const cells=line.slice(1,-1).split('|').map(c=>inline(c.trim()));
      out+='<div class="ai-tbl-wrap"><table class="ai-tbl"><thead><tr>'+cells.map(c=>`<th>${c}</th>`).join('')+'</tr></thead><tbody>';
      tbl=true;i++;continue;
    }
    if(tbl){
      if(/^\|.*\|$/.test(line)){
        out+='<tr>'+line.slice(1,-1).split('|').map(c=>`<td>${inline(c.trim())}</td>`).join('')+'</tr>';
        continue;
      }
      closeTbl();
    }
    if(!line){closeList();continue;}
    const f=line.match(/^\u0002(\d+)\u0002$/);
    if(f){closeList();out+='<pre class="ai-pre"><code>'+esc(pre[+f[1]])+'</code></pre>';continue;}
    const b=line.match(/^[-*•]\s+(.*)$/);
    if(b){if(list!=='ul'){closeList();out+='<ul>';list='ul';}out+=`<li>${inline(b[1])}</li>`;continue;}
    const n=line.match(/^\d+[.)]\s+(.*)$/);
    if(n){if(list!=='ol'){closeList();out+='<ol>';list='ol';}out+=`<li>${inline(n[1])}</li>`;continue;}
    const h=line.match(/^#{1,4}\s+(.*)$/);
    if(h){closeList();out+=`<h4>${inline(h[1])}</h4>`;continue;}
    closeList();
    out+=`<p>${inline(line)}</p>`;
  }
  closeList();closeTbl();
  return out;
}
// FOLIO TRADES
// Buys and sells go through the normal Record Buy/Sell form, filled in, so every check
// that form makes (cash cover, quantity held, unit conversion) still applies.
function aiCcyAmt(v,code){const c=CURRENCIES.find(x=>x.code===code)||currentCurrency;
  return c.sym+(+v).toLocaleString(undefined,{maximumFractionDigits:v<1?8:2});}
function aiQtyTxt(d){const q=+(+d.qty).toPrecision(6);return d.unit?q+' '+d.unit:String(q);}
function aiTradeCard(mi,bi,blk){
  const d=blk.data,sell=d.action==='sell';
  const head=d.isNew?'New holding':sell?'Sell':'Buy';
  const kind=d.isNew?(ASSET_TYPES.find(t=>t.id===d.newType)||{label:''}).label:'';
  const line=d.qty===1&&(d.newType==='property'||(!d.isNew&&assetNoQty(state.assets.find(a=>a.id===d.assetId))))
    ?'':aiQtyTxt(d)+' at '+aiCcyAmt(d.price,d.priceCcy)+' each';
  const meta=[d.date===todayStr()?'Today':formatDate(parseDay(d.date)),kind,d.note].filter(Boolean).join(' \u00b7 ');
  const was=blk.state==='opened'?`<span class="ai-act-was">Opened before</span>`:'';
  const btns=was+(blk.state==='saved'?`<span class="ai-act-done">${svgIcon('check',14)}Saved</span>`
    :d.isNew?`<button class="ai-act-btn" onclick="aiTradeReview(${mi},${bi})">Review and add</button>`
    :`<button class="ai-act-btn ghost" onclick="aiTradeReview(${mi},${bi})">Edit</button><button class="ai-act-btn" onclick="aiTradeSave(${mi},${bi})">Save</button>`);
  return `<div class="ai-act ${blk.state}"><div class="ai-act-top"><div class="ai-act-what"><span class="ai-act-kind">${head}</span><b>${esc(d.name)}${d.symbol&&d.symbol!==d.name.toUpperCase()?' <span class="ai-act-note">'+esc(d.symbol)+'</span>':''}</b>${line?`<span class="ai-act-note">${esc(line)}</span>`:''}</div>`+
    `<div class="ai-act-amt ${sell?'pos':'neg'}">${sell?'+':'\u2212'}${esc(aiCcyAmt(d.qty*d.price,d.priceCcy))}</div></div>`+
    `<div class="ai-act-bot"><span class="ai-act-meta">${esc(meta)}</span><span class="ai-act-btns">${btns}</span></div></div>`;
}
// Opens the holding with its Buy or Sell form filled in.
function aiFillTradeForm(d){
  const a=state.assets.find(x=>x.id===d.assetId);if(!a)return false;
  openAssetDetail(a.id);toggleTxForm(d.action);
  if(!el('txQty'))return false;
  // Folio speaks in the holding's own unit, not the one last picked in the form.
  if(a.unit&&txUnit!==a.unit){txUnit=a.unit;drawTradePair(a);}
  if(!assetNoQty(a))el('txQty').value=String(+(+d.qty).toPrecision(12));
  onTxPriceCcyChange(d.priceCcy);buildCompactCcySelect('txPriceCcyWrap',d.priceCcy,onTxPriceCcyChange);
  if(!assetNoQty(a))setTxPriceEntryMode(true);
  el('txPrice').value=String(+(+(assetNoQty(a)?d.price*d.qty:d.price)).toPrecision(12));
  if(el('txDate'))el('txDate').value=d.date;
  if(el('txNotes'))el('txNotes').value=d.note||'';
  updateTxSellPreview();updateTxCashHint(d.action);
  return true;
}
async function aiTradeSave(m,b){
  const blk=aiBlk(m,b);if(!blk||(blk.state!=='new'&&blk.state!=='opened'))return;
  const before=(state.transactions||[]).length;
  if(!aiFillTradeForm(blk.data)){toast('That holding is gone','error');return;}
  await saveTx();
  if((state.transactions||[]).length>before){
    blk.state='saved';closeModal('assetDetailModal',true);renderAIThread();
  }
}
function aiTradeReview(m,b){
  const blk=aiBlk(m,b);if(!blk||(blk.state!=='new'&&blk.state!=='opened'))return;const d=blk.data;
  if(d.isNew)aiFillNewAsset(d);else if(!aiFillTradeForm(d)){toast('That holding is gone','error');return;}
  blk.state='opened';renderAIThread();
}
// A holding they don't have yet: Add Asset with the type, name, amount and date filled in.
// They still pick the exact coin or stock so live prices work.
function aiFillNewAsset(d){
  openAddAsset();setAssetType(d.newType);
  const q=d.symbol||d.name;
  if(d.newType==='commodity'){
    const said=(d.name+' '+d.symbol).toLowerCase(),c=COMMODITIES.find(x=>said.includes(x.id))||(/\bxag\b/.test(said)?COMMODITIES[1]:/\bxau\b/.test(said)?COMMODITIES[0]:null);
    if(c){selectedCommodityUnit=c.unitOptions.includes(d.unit)?d.unit:c.defaultUnit;setCommodity(c.id);}else{setAssetType('other');el('assetName').value=d.name;}
  }
  if(d.newType==='crypto'&&el('cryptoSearch')){el('cryptoSearch').value=q;onCryptoSearch();}
  else if(d.newType==='stock'&&el('stockSearch')){el('stockSearch').value=q;onStockSearch();}
  else if(el('assetName'))el('assetName').value=d.name;
  if(el('assetQty')&&d.newType!=='property')el('assetQty').value=String(+(+d.qty).toPrecision(12));
  onBuyPriceCcyChange(d.priceCcy);buildCompactCcySelect('buyPriceCcyWrap',d.priceCcy,onBuyPriceCcyChange);
  if(el('assetBuyPrice'))el('assetBuyPrice').value=String(+(+(d.newType==='property'?d.price*d.qty:d.price)).toPrecision(12));
  if(el('assetDate'))el('assetDate').value=d.date;
  if(el('assetNotes'))el('assetNotes').value=d.note||'';
}

// FOLIO PHOTOS
// One photo per message, shrunk on the device before it is sent.
let aiImage=null;
let aiPhotoAsk=false;   // send the photo by itself: it came from the add sheet
function aiPickImage(ask){aiPhotoAsk=ask===true;const f=el('aiImgFile');if(f){f.value='';f.click();}}
function aiImageChosen(inp){const f=inp.files&&inp.files[0];if(f)aiLoadImage(f);}
function aiPaste(e){const it=[...((e.clipboardData&&e.clipboardData.items)||[])].find(i=>i.type&&i.type.startsWith('image/'));
  if(it){const f=it.getAsFile();if(f){e.preventDefault();aiLoadImage(f);}}}
function aiLoadImage(file){
  if(!/^image\//.test(file.type||'')){toast('Pick a photo or screenshot','error');return;}
  if(file.size>25e6){toast('That image is too large','error');return;}
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{
    const MAX=1600,k=Math.min(1,MAX/Math.max(img.naturalWidth,img.naturalHeight));
    const w=Math.max(1,Math.round(img.naturalWidth*k)),h=Math.max(1,Math.round(img.naturalHeight*k));
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
    URL.revokeObjectURL(url);
    const dataUrl=cv.toDataURL('image/jpeg',.82);
    const t=document.createElement('canvas'),tk=Math.min(1,240/Math.max(w,h));t.width=Math.round(w*tk);t.height=Math.round(h*tk);
    t.getContext('2d').drawImage(cv,0,0,t.width,t.height);
    aiImage={mime:'image/jpeg',data:dataUrl.split(',')[1],thumb:t.toDataURL('image/jpeg',.7)};
    syncAiImageRow();haptic('tap');
    if(aiPhotoAsk&&aiReady()){aiPhotoAsk=false;el('aiInput').value='Add this';sendAI();}else el('aiInput').focus();
  };
  img.onerror=()=>{URL.revokeObjectURL(url);toast("Couldn't open that image",'error');};
  img.src=url;
}
function aiClearImage(){aiImage=null;syncAiImageRow();}
function syncAiImageRow(){const row=el('aiImgRow');if(!row)return;
  if(!aiImage){row.hidden=true;row.innerHTML='';return;}
  row.hidden=false;
  row.innerHTML=`<div class="ai-img-chip"><img src="${aiImage.thumb}" alt="Attached photo"/><button type="button" onclick="aiClearImage()" aria-label="Remove photo"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><span class="ai-img-hint">Folio will read this photo</span>`;
}

// Escape closes the chat list or model menu before it closes Folio itself.
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const d=el('aiDrawer'),m=el('aiModelMenu');
  if(d&&!d.hidden){aiCloseRowMenu()||aiCloseDrawer();e.stopImmediatePropagation();e.preventDefault();}
  else if(m&&!m.hidden){aiCloseModelMenu();e.stopImmediatePropagation();e.preventDefault();}
},true);
// Chats are written a moment after each change; leaving the page flushes them.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&aiThread.length){clearTimeout(_aiSaveT);aiChatPersist();aiPush();}});
