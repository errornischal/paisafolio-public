// ADMIN, FOLIO: the AIs that answer for everyone, who may ask how much, and how answers look.
// /api/admin keeps the keys; a saved one never comes back, only its last four characters.
let _adminAi=null,_aiSaveT2=0;
const AI_CHOICES={
  reply:['Answers appear',[['live','Live'],['typed','Typed'],['once','At once']]],
  speed:['Typing speed',[['slow','Slow'],['normal','Normal'],['fast','Fast']]],
  length:['Answer length',[['short','Short'],['normal','Normal'],['long','Long']]],
};
const AI_SWITCHES=[['on','Built-in Folio','Works without a key of their own'],['guests','People without an account','Counted by device address'],['own','People can add their own key','Then their questions use that key']];
const AI_LIMITS=[['perDay','Signed in, each'],['guestDay','No account, each'],['allDay','Everyone together']];
function loadAdminAi(){return adminLoad('admAi','loadAdminAi',async()=>{_adminAi=await adminApi('ai');drawAdminAi();loadAiSetup().catch(()=>{});});}
// What the last question said about a key.
function aiKeyState(k){
  const rest=k.rest_until?Date.parse(k.rest_until)-Date.now():0,code=parseInt(k.last_error,10);
  const why={401:'key refused',403:'key refused',402:'out of credit',404:'model not found',408:'too slow',413:'records too long for it',429:'limit reached'}[code]||(k.last_error?'not answering':'');
  if(!k.active)return ['off','Off'];
  if(rest>0)return ['bad',cap(why)+', trying again in '+(rest>36e5?plural(Math.ceil(rest/36e5),'hour'):plural(Math.ceil(rest/6e4),'minute'))];
  if(why)return ['warn','Last time: '+why];
  return k.last_ok?['ok','Working, last used '+relTime(Date.parse(k.last_ok))]:['new','Not used yet'];
}
const cap=s=>s.replace(/^./,c=>c.toUpperCase());
function drawAdminAi(){
  const box=el('admAi'),{settings:s,keys,today,week}=_adminAi,open=new Set([...box.querySelectorAll('details[open]')].map(d=>d.dataset.id));
  const seg=k=>{const [label,list]=AI_CHOICES[k];return `<div class="s-item s-item-static s-seg wide"><span class="s-item-name">${label}</span><span class="seg" role="group" aria-label="${label}">${list.map(([v,l])=>`<button class="${s[k]===v?'on':''}" aria-pressed="${s[k]===v}" onclick="adminAiSet('${k}','${v}')">${l}</button>`).join('')}</span></div>`;};
  box.innerHTML=`<div class="adm-top"><b class="num">${esc(fmtCount(today.answers))}</b><span>${today.answers===1?'answer':'answers'} today</span><p>${esc(plural(today.people,'person','people'))} asked today, ${esc(fmtCount(week))} questions in 7 days</p>${admBar('Of today\u2019s limit',today.all,s.allDay)}</div>`
    +'<div class="adm-cols"><section><h3>AIs, tried from the top</h3>'
    +(keys.length?`<div class="panel">${keys.map((k,i)=>{const [tone,says]=aiKeyState(k),name=k.name||aiProvLabel(k.provider);
      return `<details class="adm-user adm-ai" data-id="${k.id}"${open.has(String(k.id))?' open':''}><summary><span class="adm-face num" aria-hidden="true">${i+1}</span><span class="s-item-info"><span class="s-item-name">${esc(name)}</span><span class="s-item-sub">${esc(k.model)}</span><span class="adm-ai-state ${tone}">${esc(says)}</span></span></summary>`
        +`<div class="adm-more">${admFacts([['Answers given',k.uses]]).replace('</dl>',`<div><dt>Key ends in</dt><dd>${esc(k.tail)}</dd></div></dl>`)}${k.last_error?`<p class="adm-ai-err">${esc(k.last_error)}</p>`:''}`
        +`<div class="adm-acts"><button class="preset-btn" onclick="adminTestAi(${k.id},this)">Test</button><button class="preset-btn" onclick="openAiKey(null,_adminAi.keys[${i}])">Edit</button>`
        +`<button class="preset-btn" onclick="adminMoveAi(${i},-1)"${i?'':' disabled'}>Move up</button><button class="preset-btn" onclick="adminMoveAi(${i},1)"${i<keys.length-1?'':' disabled'}>Move down</button>`
        +`<button class="preset-btn" onclick="adminToggleAi(${k.id},${!k.active})">${k.active?'Turn off':'Turn on'}</button><button class="preset-btn red" onclick="adminRemoveAi(${k.id})">Delete</button></div></div></details>`;}).join('')}</div>`
      :'<p class="set-hint">Add one key and everyone can use Folio straight away. Google Gemini has a free one. A second key, or a second provider, takes over whenever the first stops.</p>')
    +`<button class="submit-btn" onclick="openAiKey(null,{})">Add an AI</button></section>`
    +'<section><h3>How it answers</h3><div class="panel">'+seg('reply')+(s.reply==='typed'?seg('speed'):'')+seg('length')+'</div>'
    +`<label class="form-lbl adm-ai-extra" for="admAiExtra">Tell Folio anything extra</label><textarea class="form-input" id="admAiExtra" rows="3" maxlength="1000" placeholder="Answer in Nepali when the question is in Nepali" onchange="adminAiSet('extra',this.value)">${esc(s.extra)}</textarea>`
    +'<h3>Who can use it</h3><div class="panel">'
    +AI_SWITCHES.map(([k,n,sub])=>`<button class="s-item" role="switch" aria-checked="${s[k]}" onclick="adminAiSet('${k}',${!s[k]})"><span class="s-item-info"><span class="s-item-name">${n}</span><span class="s-item-sub">${sub}</span></span><span class="toggle${s[k]?' on':''}"></span></button>`).join('')+'</div>'
    +'<h3>Questions a day</h3><div class="panel">'
    +AI_LIMITS.map(([k,n])=>`<label class="s-item s-item-static adm-num"><span class="s-item-name">${n}</span><input class="form-input num" inputmode="numeric" maxlength="6" value="${s[k]}" onchange="adminAiSet('${k}',this.value)"/></label>`).join('')+'</div></section></div>';
}
// Shown at once, saved right after; a refusal puts the old value back.
async function adminAiSet(k,v){
  const was=_adminAi.settings;
  if(typeof was[k]==='number'){v=parseInt(String(v).replace(/\D/g,''),10);if(isNaN(v)){drawAdminAi();return;}}
  if(was[k]===v)return;
  _adminAi.settings={...was,[k]:v};haptic('tap');drawAdminAi();
  const r=await adminDo('saveAiSettings',{settings:_adminAi.settings});
  _adminAi.settings=r?r.settings:was;drawAdminAi();
  if(r){_aiSetup={...aiSetup(),reply:r.settings.reply,speed:r.settings.speed,own:r.settings.own};renderAiSettings();clearTimeout(_aiSaveT2);_aiSaveT2=setTimeout(()=>loadAiSetup(true).catch(()=>{}),800);}
}
async function adminMoveAi(i,by){
  const k=_adminAi.keys;[k[i],k[i+by]]=[k[i+by],k[i]];haptic('tap');drawAdminAi();
  if(!await adminDo('orderAiKeys',{ids:k.map(x=>x.id)}))loadAdminAi();
}
async function adminToggleAi(id,active){if(await adminDo('setAiKey',{id,active})){haptic('tap');loadAdminAi();loadAiSetup(true).catch(()=>{});}}
async function adminRemoveAi(id){
  if(!await askConfirm({title:'Delete this AI?',message:'Its key is removed from the server. The other AIs carry on.',confirmText:'Delete'}))return;
  if(await adminDo('setAiKey',{id,remove:true})){closeModal('aiKeyModal');toast('AI deleted','success');loadAdminAi();loadAiSetup(true).catch(()=>{});}
}
async function adminTestAi(id,btn){
  btn.disabled=true;btn.textContent='Testing';
  const r=await adminDo('testAiKey',{id});
  if(r)toast(r.ok?'It answered in '+(r.ms/1000).toFixed(1)+' s':'It did not answer. See the note under it.',r.ok?'success':'error');
  loadAdminAi();
}
