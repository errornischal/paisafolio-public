// SETTINGS
// The version comes from the service worker's cache name, so it cannot go stale.
let BUILD_ID='web';
async function loadAppVersion(){
  try{
    const vs=(await caches.keys()).map(k=>/^paisafolio-v([\d.]+)-shell$/.exec(k)).filter(Boolean).map(m=>m[1]);
    if(!vs.length)return;
    BUILD_ID='v'+vs.sort((a,b)=>verNewer(a,b)?1:-1).pop();syncBuildStamp();
  }catch(e){}
}
function swActive(){return !!(navigator.serviceWorker&&navigator.serviceWorker.controller);}
function syncBuildStamp(){const n=el('buildStamp');if(n)n.textContent=(BUILD_ID==='web'?'Web':BUILD_ID)+(swActive()?', works offline':', online only');}
async function copyBuildInfo(){
  const info=['build '+BUILD_ID,'ua '+navigator.userAgent,'screen '+innerWidth+'x'+innerHeight+' dpr'+(devicePixelRatio||1),'sw '+(swActive()?'active':'none')].join('\n');
  try{await navigator.clipboard.writeText(info);toast('Version details copied','success');}
  catch(e){toast(BUILD_ID,'success');}
  haptic('tap');
}

function renderSettings(){
  const s=state.settings;
  ['hideBalance','haptics','reduceMotion'].forEach(k=>setSwitch('tog-'+k,!!s[k]));
  ['Auto','Dark','Light'].forEach(n=>{const b=el('themeOpt'+n),on=s.theme===n.toLowerCase();if(b){b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);}});
  renderCurrGrid();syncDateFmt();syncFontSettingsLabel();updateAuthUI();syncAppLockUI();renderHapticSeg();
  renderAiSettings();syncAiEntryPoints();syncBackupsSub();updateSyncLabel();syncBuildStamp();
  if(currentPage==='settings')renderThemePics();
}
function toggleSetting(key){
  if(key==='hideBalance'){quickToggleBalance();return;}
  state.settings[key]=!state.settings[key];saveState();haptic('tap');
  if(key==='reduceMotion')document.body.classList.toggle('no-anim',motionOff());
  renderSettings();renderAll();
}
function quickToggleBalance(){
  const hide=state.settings.hideBalance=!state.settings.hideBalance;
  saveState();haptic('tap');syncPrivacyIcon();invalidateCharts();renderSettings();renderAll();
  announce(hide?'Balances hidden':'Balances shown');
}
function syncPrivacyIcon(){
  const i=el('privacyIcon');if(!i)return;
  i.innerHTML=state.settings.hideBalance
    ?'<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22"/>'
    :'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
}
// Sort names, views and tabs of the other pages, from what this device remembers.
function syncAssetDebtUIFromSettings(){
  const txt=(id,v)=>{const n=el(id);if(n)n.textContent=v;},cls=(id,c,on)=>{const n=el(id);if(n)c.forEach(x=>n.classList.toggle(x,on));};
  txt('assetSortLbl',SORT_LBL[assetSort]||'Value');txt('debtSortLbl',DEBT_SORT_LBL[debtSort]||'Amount');txt('goalSortLbl',GOAL_SORT_LBL[goalSort]||'Progress');
  cls('viewCardsBtn',['on'],assetView==='cards');cls('viewTableBtn',['on'],assetView==='table');
  cls('dTabOwed',['active','grn'],activeDebtTab==='owed');cls('dTabIOwe',['active','rd'],activeDebtTab==='iowe');
  document.querySelectorAll('.cat-pill').forEach(p=>p.classList.toggle('active',p.dataset.cat===activeCat));
}

// THEME PICTURES: Home in small, in each theme, at this hour, with your own line.
function themeLine(){
  const s=buildNetWorthSeries().slice(-90).map(p=>num(p.netWorth)),step=Math.max(1,Math.floor(s.length/12));
  let v=s.filter((x,i)=>(s.length-1-i)%step===0);
  if(v.length<4||Math.max(...v)===Math.min(...v))v=[2,2.6,2.3,3.4,4.4,4.1,5.4];
  const lo=Math.min(...v),hi=Math.max(...v);
  return v.map((x,i)=>[i/(v.length-1)*92,34-(x-lo)/(hi-lo)*24]);
}
function renderThemePics(){
  const pts=themeLine(),d=ridgePath(pts),e=pts[pts.length-1];
  document.querySelectorAll('.theme-pic:empty').forEach(n=>{
    n.innerHTML=(n.dataset.of==='auto'?['light','dark']:[n.dataset.of]).map(t=>`<span class="theme-view" data-theme="${t}"><span class="scene">${sceneMarkup()}</span><svg viewBox="0 0 100 60" preserveAspectRatio="none"><path/><path/><path/></svg><i></i></span>`).join('');
    n.querySelectorAll('.theme-view').forEach(setupSceneParallax);
  });
  document.querySelectorAll('.theme-view').forEach(v=>{
    v.dataset.phase=document.documentElement.dataset.phase;
    const [land,line,dot]=v.querySelectorAll(':scope>svg path');
    land.setAttribute('d',`${d}L100 ${e[1]+2}V60H0Z`);line.setAttribute('d',d);dot.setAttribute('d',`M${e[0]} ${e[1]}h0`);
  });
}

// CURRENCY: what amounts are shown in, what they are stored in, and your own rates.
let currMode='display',rateEditCode=null;
const CURR_HINT={
  display:()=>'Every figure in the app is shown in this. What you saved does not change.',
  base:()=>'What you type is saved in this. Changing it converts everything you have entered, once.',
  rates:()=>'What one unit is worth in '+baseCode()+'. Tap a currency to set your own rate.'};
const rateNum=v=>v.toFixed(v<1?4:2);
function currName(code){return (CURRENCIES.find(c=>c.code===code)||{name:code}).name;}
function renderCurrGrid(){
  const v=el('currencyVal');if(!v)return;
  const c=currentCurrency,b=baseCode(),own=Object.keys(customRates()).filter(k=>k!==b&&hasCustomRate(k)).length;
  v.textContent=b===c.code?c.name:c.code+', stored in '+b;
  el('ratesVal').textContent=own?own+' of your own':'Live';
}
function openCurrencyPicker(mode){
  el('currSearch').value='';openModal('currencyModal');setCurrMode(mode||'display');
  const on=el('currList').querySelector('.on'),box=el('currList').parentElement;box.scrollTop=on?on.offsetTop-box.clientHeight/2:0;
}
function setCurrMode(m){
  currMode=CURR_HINT[m]?m:'display';
  [['currModeDisplay','display'],['currModeBase','base'],['currModeRates','rates']].forEach(([id,k])=>{const on=k===currMode;el(id).classList.toggle('on',on);el(id).setAttribute('aria-pressed',on);});
  el('currModeHint').textContent=CURR_HINT[currMode]();
  renderCurrList();
}
function renderCurrList(){
  const host=el('currList'),q=el('currSearch').value.trim().toLowerCase(),base=baseCode(),rates=currMode==='rates';
  const list=CURRENCIES.filter(c=>(c.code+' '+c.name).toLowerCase().includes(q)&&!(rates&&c.code===base));
  if(!list.length){host.innerHTML=`<p class="set-none">No currency matches "${esc(el('currSearch').value.trim())}"</p>`;return;}
  host.innerHTML=list.map(c=>{
    const on=!rates&&c.code===(currMode==='base'?base:state.settings.currency),own=c.code!==base&&hasCustomRate(c.code);
    const per=own?customRateFor(c.code):basePerUnit(c.code);
    const rate=c.code===base?'<small>Stored in this</small>':per?`${rateNum(per)} ${esc(base)}${own?'<small class="accent">Your rate</small>':''}`:'<small>No rate yet</small>';
    return `<button class="curr${on?' on':''}"${rates?'':` aria-pressed="${on}"`} onclick="${rates?'openRateEditor':'pickCurrency'}('${jsAttr(c.code)}')"><span class="curr-sym">${esc(c.sym)}</span>`
      +`<span class="curr-name">${esc(c.name)}<small>${esc(c.code)}</small></span><span class="curr-rate num">${rate}</span>`
      +`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="${rates?'m9 6 6 6-6 6':'m5 12.5 4.5 4.5L19 7.5'}"/></svg></button>`;}).join('');
}
function pickCurrency(code){
  if(currMode==='base'){setBaseCurrency(code);return;}
  setCurrency(code);renderCurrList();closeModal('currencyModal');
}
// Rates are typed the way they are quoted: base units for one unit.
function openRateEditor(code){
  rateEditCode=code;
  const live=basePerUnit(code),own=customRateFor(code);
  el('rateTitle').textContent=currName(code)+' rate';
  el('rateLbl').textContent='1 '+code+' is worth';el('rateUnit').textContent=baseCode();
  el('rateLive').innerHTML=`<span class="s-item-name">Live rate</span><span class="s-val num">${live?rateNum(live)+' '+esc(baseCode()):'Not available right now'}</span>`;
  el('rateLive').disabled=!live;el('rateClear').hidden=!own;
  el('rateInput').value=own?String(+own.toFixed(6)):live?rateNum(live):'';
  onRateInput();openModal('rateModal');
}
function useLiveRate(){el('rateInput').value=rateNum(basePerUnit(rateEditCode));haptic('tap');onRateInput();}
function onRateInput(){
  const inp=el('rateInput'),v=parseFloat(inp.value),live=basePerUnit(rateEditCode),h=el('rateHint');
  const diff=live&&v>0?(v-live)/live*100:0;
  h.textContent=!(v>0)?'Type what one '+rateEditCode+' is worth to you in '+baseCode()
    :!live?'':Math.abs(diff)<.05?'The same as the live rate':Math.abs(diff).toFixed(1)+'% '+(diff>0?'above':'below')+' the live rate';
  h.classList.toggle('red',Math.abs(diff)>15);
  // The number grows from the middle, with its unit beside it.
  inp.style.width=Math.max(inp.value.length,4)+'ch';
}
function setCustomRate(v,msg){
  const r={...customRates()};if(v)r[rateEditCode]=v;else delete r[rateEditCode];
  state.settings.customRates=r;saveState();invalidateCharts();toast(msg,'success');
  closeModal('rateModal');renderCurrGrid();renderCurrList();renderAll();
}
function saveCustomRate(){
  const v=parseFloat(el('rateInput').value);
  if(v>0)setCustomRate(v,'Using your rate for '+rateEditCode);
  else{toast('Enter a rate','error');el('rateInput').focus();}
}
function clearCustomRate(){setCustomRate(0,'Back to the live rate');}

// One choice in a list of choices: anything on the left, a tick on the right.
function optRow(on,act,body,style){
  return `<button class="set-opt" role="radio" aria-checked="${on}" onclick="${act}"${style?` style="${esc(style)}"`:''}>${body}<span class="opt-dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 12.5 4 4 8-8.5"/></svg></span></button>`;
}
// DATE FORMAT
function openDateFmt(){renderDateFmtOptions();openModal('dateFmtModal');}
function renderDateFmtOptions(){
  const [y,m,d]=todayStr().split('-'),v={y,m,d};
  el('dateFmtOptions').innerHTML=Object.entries(DATE_FMTS).map(([id,f])=>optRow(id===dateFmtId(),`setDateFmt('${jsAttr(id)}')`,
    `<span class="opt-text"><b class="num">${f.order.map(k=>v[k]).join('/')}</b><small>${esc(new Date().toLocaleDateString(f.loc,{day:'numeric',month:'long',year:'numeric'}))}, typed ${esc(f.label)}</small></span>`)).join('');
}
function setDateFmt(id){
  if(!DATE_FMTS[id])return;
  state.settings.dateFormat=id;saveState();haptic('tap');renderDateFmtOptions();syncDateFmt();renderAll();
}
// The value in Settings, and the text and hint of every date field.
function syncDateFmt(){const v=el('dateFmtSub');if(v)v.textContent=dateFmt().label;dfRefresh();}

// FONT: one for text, and another for numbers if you want.
const FONT_AMOUNT='12,34,567.80';
function openFontSettings(){setFontTab('text');openModal('fontModal');}
function setFontTab(w){
  [['Text','text'],['Num','num']].forEach(([n,k])=>{const on=k===w,t=el('fontTab'+n);t.classList.toggle('on',on);t.setAttribute('aria-selected',on);el('font'+n+'Options').hidden=!on;});
  renderFontOptions();
}
const ownFont=()=>state.settings.fontText||(typeof siteLook==='object'&&siteLook.font)||'anek';
function renderFontOptions(){
  const s=state.settings,row=(w,cur,f)=>optRow(cur===f.id,`setFontChoice('${w}','${jsAttr(f.id)}')`,
    `<span class="opt-text"><b>${esc(f.label)}</b><small>${esc(f.note)}</small></span><span class="opt-amt num">${FONT_AMOUNT}</span>`,'--f:'+f.stack);
  el('fontTextOptions').innerHTML=FONT_CHOICES.map(f=>row('text',ownFont(),f)).join('');
  el('fontNumOptions').innerHTML=[{id:'',label:'Same as text',note:'One font for everything',stack:'var(--font)'},...FONT_CHOICES].map(f=>row('num',s.fontNum||'',f)).join('');
  syncFontSettingsLabel();
}
function syncFontSettingsLabel(){
  const v=el('fontSettingsSub'),name=id=>(FONT_CHOICES.find(f=>f.id===id)||FONT_CHOICES[0]).label,s=state.settings;
  if(v)v.textContent=name(ownFont())+(s.fontNum&&s.fontNum!==ownFont()?' + '+name(s.fontNum):'');
}
