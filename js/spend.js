// SPENDING AND BUDGETS
// Spends are their own records, not asset transactions. One that names a cash account
// moves its balance through a linked leg. Category is what was bought, group is how it
// is budgeted.

// Icons only this area needs, added to the shared set.
const SPEND_ICONS={
  utensils:'<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7"/>',
  coffee:'<path d="M10 2v2M14 2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  basket:'<path d="m15 11-1 9M19 11l-4-7M2 11h20M3.5 11l1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4M4.5 15.5h15M5 11l4-7M9 11l1 9"/>',
  bag:'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4ZM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  bus:'<path d="M8 6v6M15 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2s-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3M9 18h5"/><circle cx="7" cy="18" r="2"/><circle cx="16" cy="18" r="2"/>',
  pulse:'<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7ZM3.2 12h6.3l.5-1 2 4.5 2-7 1.5 3.5h5.3"/>',
  ticket:'<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2"/>',
  plane:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2Z"/>',
  person:'<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  phone:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  wifi:'<path d="M12 20h.01M2 8.8a15 15 0 0 1 20 0M5 12.9a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0"/>',
  game:'<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7a4 4 0 0 0-4 3.6C2.6 9.4 2 14.5 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4a2 2 0 0 1 1.4-.6h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.4a4 4 0 0 0-4-3.6Z"/>',
  dots:'<circle cx="12" cy="12" r="9.5"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
};
Object.entries(SPEND_ICONS).forEach(([k,d])=>{if(ICONS[k])return;
  ICONS[k]=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">${d}</svg>`;ICON_KEYS.push(k);});

const SPEND_GROUPS=[
  {id:'needs',   label:'Needs'},
  {id:'wants',   label:'Wants'},
  {id:'giving',  label:'Giving'},
  {id:'personal',label:'Personal'},
  {id:'other',   label:'Other'},
];
// Built-in colours are spread around the wheel, so neighbours in a budget bar read apart.
const SPEND_CATS_BUILTIN=[
  {id:'food',      label:'Food & Dining',    group:'needs',   icon:'utensils',  color:'#e77140'},
  {id:'groceries', label:'Groceries',        group:'needs',   icon:'basket',    color:'#5a9f3e'},
  {id:'transport', label:'Transport',        group:'needs',   icon:'bus',       color:'#4098e3'},
  {id:'bills',     label:'Bills & Utilities',group:'needs',   icon:'zap',       color:'#c79d1c'},
  {id:'rent',      label:'Rent',             group:'needs',   icon:'home',      color:'#8a70dd'},
  {id:'health',    label:'Health',           group:'needs',   icon:'pulse',     color:'#e9597d'},
  {id:'education', label:'Education',        group:'needs',   icon:'graduation',color:'#26a3b8'},
  {id:'shopping',  label:'Shopping',         group:'wants',   icon:'bag',       color:'#d95eb1'},
  {id:'fun',       label:'Entertainment',    group:'wants',   icon:'ticket',    color:'#647beb'},
  {id:'travel',    label:'Travel',           group:'wants',   icon:'plane',     color:'#2ba797'},
  {id:'giving',    label:'Gifts & Giving',   group:'giving',  icon:'heart',     color:'#4f9f77'},
  {id:'personal',  label:'Personal',         group:'personal',icon:'person',    color:'#b6875e'},
  {id:'other',     label:'Other',            group:'other',   icon:'dots',      color:'#7e8796'},
];
const INCOME_CATS_BUILTIN=[
  {id:'salary',    label:'Salary',        icon:'banknote', color:'#4f9f77'},
  {id:'business',  label:'Business',      icon:'building', color:'#2ba797'},
  {id:'freelance', label:'Freelance',     icon:'laptop',   color:'#4098e3'},
  {id:'gifted',    label:'Gift Received', icon:'gift',     color:'#b27fd2'},
  {id:'other_in',  label:'Other Income',  icon:'wallet',   color:'#7e8796'},
];
const CAT_PALETTE=['#e9597d','#cd5b45','#e77140','#b6875e','#c79d1c','#909540','#5a9f3e','#4f9f77',
  '#2ba797','#26a3b8','#4098e3','#647beb','#8a70dd','#b27fd2','#d95eb1','#7e8796'];

// CATEGORIES
// Built-ins, then custom ones, then the catch-all ('other', 'other_in') last.
let SPEND_CATS=SPEND_CATS_BUILTIN.slice();
let INCOME_CATS=INCOME_CATS_BUILTIN.slice();
let _catSrc=[];
function customCats(){const c=state.settings.customCats;return Array.isArray(c)?c:(state.settings.customCats=[]);}
function rebuildCats(){
  const mine=customCats(),over=state.settings.catOverrides||{};
  const build=(base,income)=>[...base.slice(0,-1),...mine.filter(c=>(c.kind==='income')===income),base[base.length-1]]
    .map(c=>{const o=over[c.id]||{};return {...c,label:o.label||c.label,icon:o.icon||c.icon,color:o.color||c.color,group:o.group||c.group};});
  SPEND_CATS=build(SPEND_CATS_BUILTIN,false);INCOME_CATS=build(INCOME_CATS_BUILTIN,true);
  _catSrc=[state.settings.customCats,state.settings.catOverrides];
}
// A cloud pull or an import replaces the settings, so check they are still the ones we built from.
function freshCats(){if(_catSrc[0]!==state.settings.customCats||_catSrc[1]!==state.settings.catOverrides)rebuildCats();}
function catsOfKind(kind){freshCats();return kind==='income'?INCOME_CATS:SPEND_CATS;}
function catIn(kind,id){const l=catsOfKind(kind);return l.find(c=>c.id===id)||l[l.length-1];}
function spendCat(id){return catIn('expense',id);}
function incomeCat(id){return catIn('income',id);}
function catOf(s){return s&&s.kind==='income'?incomeCat(s.category):spendCat(s.category);}

// Names compare as sets of stemmed words (plurals, punctuation, order), so near-duplicates
// fold into one. Meaning is left to the model, which is told to prefer existing categories.
const CAT_STOPWORDS=new Set(['and','the','of','for','a','an','my','other','misc','general',
  'income','expense','expenses','payment','payments','money','spend','spending','cost','costs']);
function catStem(w){
  if(w.length>4&&w.endsWith('ies'))w=w.slice(0,-3)+'i';
  else if(w.length>3&&w.endsWith('es'))w=w.slice(0,-2);
  else if(w.length>3&&w.endsWith('s')&&!w.endsWith('ss'))w=w.slice(0,-1);
  return w.length>3&&w.endsWith('y')?w.slice(0,-1)+'i':w;
}
function catTokens(label){
  return String(label||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w&&!CAT_STOPWORDS.has(w)).map(catStem);
}
function findCatByLabel(label,kind){
  const words=catTokens(label),key=a=>a.slice().sort().join('|');
  if(!words.length)return null;
  const list=catsOfKind(kind).map(c=>({c,t:catTokens(c.label)}));
  const exact=list.find(x=>key(x.t)===key(words));
  if(exact)return exact.c;
  // One shared long word is enough for short names; longer names need two.
  const near=list.find(({t})=>{const shared=words.filter(w=>w.length>=4&&t.includes(w)).length;
    return shared&&(Math.min(words.length,t.length)<=2||shared>=2);});
  return near?near.c:null;
}
const CAT_ICON_HINTS=[
  [/game|topup|diamond|uc|steam|play/,'game'],[/net|internet|wifi|fiber/,'wifi'],[/phone|recharge|data|sim|ncell|ntc/,'phone'],
  [/rent|room|house|flat/,'home'],[/school|college|tuition|course|book/,'graduation'],
  [/doctor|medicine|clinic|hospital|health|gym/,'pulse'],[/bus|taxi|pathao|ride/,'bus'],[/fuel|petrol|bike|car/,'car'],
  [/chiya|tea|coffee|cafe/,'coffee'],[/food|khaja|snack|restaurant|momo/,'utensils'],
  [/grocer|vegetable|market|kirana/,'basket'],[/cloth|shoe|shop|wear/,'bag'],[/trip|travel|flight|hotel/,'plane'],
  [/salary|wage|pay/,'banknote'],[/gift/,'gift'],[/donat|charity|dan|pet|dog|cat/,'heart'],
  [/invest|share|stock|sip/,'trending'],[/work|office|business|client/,'briefcase'],
];
function pickCatIcon(label){
  const t=String(label||'').toLowerCase(),hit=CAT_ICON_HINTS.find(([re])=>re.test(t));
  return hit?hit[1]:'box';
}
function pickCatColor(label){
  let h=0;for(const ch of String(label||''))h=(h*31+ch.charCodeAt(0))>>>0;
  return CAT_PALETTE[h%CAT_PALETTE.length];
}
function slugCat(label){
  const base='c_'+(String(label||'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,24)||'cat');
  const taken=id=>SPEND_CATS.some(c=>c.id===id)||INCOME_CATS.some(c=>c.id===id);
  let id=base,n=2;while(taken(id))id=base+'_'+(n++);
  return id;
}
function tidyCatLabel(label){
  return String(label||'').replace(/[<>"'`{}\\]/g,'').trim().replace(/\s+/g,' ').slice(0,28).replace(/\b\w/g,m=>m.toUpperCase());
}
const CAT_LIMIT=24;
function addCat(c){
  const cat={id:slugCat(c.label),label:c.label,kind:c.kind==='income'?'income':'expense',group:c.kind==='income'?null:c.group,
    icon:c.icon,color:c.color,ai:!!c.ai,created:new Date().toISOString()};
  customCats().push(cat);rebuildCats();
  return cat;
}
// The model named a category: use the one we have under that name, or add it.
function adoptCategory(label,kind,group,icon){
  const tidy=tidyCatLabel(label),want=String(icon||'').trim().toLowerCase();
  if(!catTokens(tidy).length||tidy.length<2)return null;
  const hit=findCatByLabel(tidy,kind);
  if(hit||customCats().length>=CAT_LIMIT)return hit;
  return addCat({label:tidy,kind,group:SPEND_GROUPS.some(g=>g.id===group)?group:'other',
    icon:ICON_KEYS.includes(want)?want:pickCatIcon(tidy),color:pickCatColor(tidy),ai:true});
}
// Categories Folio named that nothing uses are dropped after a day.
function pruneCustomCats(){
  const used=new Set([...(state.spends||[]).map(s=>s&&s.category),...(state.recurs||[]).map(r=>r&&r.spendCat)]);
  const keep=customCats().filter(c=>!c.ai||used.has(c.id)||Date.now()-new Date(c.created||0)<864e5);
  if(keep.length!==customCats().length)state.settings.customCats=keep;
  rebuildCats();
}
function catIcon(c,size){return `<span class="ico" style="--c:${esc(c.color)}">${svgIcon(c.icon,size||20)}</span>`;}

// CATEGORY MANAGER
let catMgrKind='expense';
function isCustomCat(id){return customCats().some(c=>c&&c.id===id);}
function catUseCount(id,kind){return (state.spends||[]).filter(s=>s&&s.category===id&&(s.kind==='income')===(kind==='income')).length;}
function pressed(id,on){const b=el(id);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);}
function setCatMgrKind(k){catMgrKind=k==='income'?'income':'expense';haptic('tap');renderCatManager();}
function openCatManager(kind){catMgrKind=kind==='income'?'income':'expense';renderCatManager();openModal('catMgrModal');}
function renderCatManager(){
  const kind=catMgrKind,group=id=>(SPEND_GROUPS.find(g=>g.id===id)||{}).label;
  pressed('catMgrSegOut',kind==='expense');pressed('catMgrSegIn',kind==='income');
  el('catMgrList').innerHTML=catsOfKind(kind).map(c=>{
    const n=catUseCount(c.id,kind),own=customCats().find(x=>x.id===c.id);
    const sub=[n?plural(n,'entry','entries'):'Not used yet',kind==='income'?'':group(c.group),own?(own.ai?'named by Folio':'added by you'):''].filter(Boolean);
    return `<button class="s-item" onclick="openCatEdit('${jsAttr(c.id)}')">${catIcon(c)}<span class="s-item-info"><span class="s-item-name">${esc(c.label)}</span><span class="s-item-sub">${esc(sub.join(' · '))}</span></span><span class="s-item-right">${svgIcon('chevron',16)}</span></button>`;
  }).join('');
  el('catMgrHint').textContent='When a note fits nothing here, Folio can add a category for it.';
}

// ONE CATEGORY. Built-ins can be renamed and restyled, not deleted.
const CAT_UI_ICONS=['chevron','check','search','sun','clock','alert'];
let catEdit={id:null,icon:'box',color:CAT_PALETTE[0],group:'other'};
function openCatEdit(id){
  const kind=catMgrKind,cat=id?catsOfKind(kind).find(c=>c.id===id):null;
  catEdit=cat?{id:cat.id,icon:cat.icon||'box',color:cat.color||CAT_PALETTE[0],group:cat.group||'other'}
    :{id:null,icon:'box',color:pickCatColor(String(Date.now())),group:'other'};
  const custom=!!cat&&isCustomCat(cat.id),used=cat?catUseCount(cat.id,kind):0;
  el('catEditTitle').textContent=cat?'Edit category':'New category';
  el('catEditName').value=cat?cat.label:'';
  el('catEditGroupRow').hidden=kind==='income';
  el('catEditDelete').hidden=!custom;
  el('catEditHint').textContent=!cat?'':custom?(used?'Deleting it moves its '+plural(used,'entry','entries')+' to Other.':'')
    :'This one is built in, so it can be renamed and restyled but not deleted.';
  renderCatEdit();openModal('catEditModal');
}
function setCatEdit(key,v){catEdit[key]=v;haptic('tap');renderCatEdit();}
function renderCatEdit(){
  const colors=CAT_PALETTE.includes(catEdit.color)?CAT_PALETTE:[catEdit.color,...CAT_PALETTE];
  el('catEditColors').innerHTML=colors.map((c,i)=>`<button type="button" class="color-opt${c===catEdit.color?' sel':''}" style="background:${esc(c)}" aria-pressed="${c===catEdit.color}" aria-label="Colour ${i+1}" onclick="setCatEdit('color','${jsAttr(c)}')"></button>`).join('');
  el('catEditIcons').innerHTML=ICON_KEYS.filter(k=>!CAT_UI_ICONS.includes(k)).map(k=>`<button type="button" class="cat-icon" aria-pressed="${k===catEdit.icon}" aria-label="${esc(k)}" onclick="setCatEdit('icon','${jsAttr(k)}')">${svgIcon(k,20)}</button>`).join('');
  el('catEditGroups').innerHTML=SPEND_GROUPS.map(g=>`<button type="button" class="seg-3-btn${g.id===catEdit.group?' on':''}" aria-pressed="${g.id===catEdit.group}" onclick="setCatEdit('group','${g.id}')">${g.label}</button>`).join('');
  renderCatPreview();
}
// The row as the page will show it, with this month's real figures when there are any.
function renderCatPreview(){
  const income=catMgrKind==='income',c={...catEdit,label:tidyCatLabel(el('catEditName').value)||'Name'};
  const sum=monthSummary(currentSpendMonth()),v=num((income?sum.incomeByCat:sum.byCat)[catEdit.id]),all=income?sum.income:sum.spent;
  el('catEditPrev').classList.toggle('blank',!v);
  el('catEditPrev').innerHTML=whereRow(c,v,all||1,all||1);
}
function saveCatEdit(){
  const kind=catMgrKind,label=tidyCatLabel(el('catEditName').value),{id,icon,color,group}=catEdit;
  if(label.length<2){toast('Give it a name','error');el('catEditName').focus();return;}
  if(id){
    const own=customCats().find(c=>c.id===id),look={label,icon,color,group:kind==='income'?undefined:group};
    if(own)Object.assign(own,look,{ai:false,group:kind==='income'?null:group});
    else (state.settings.catOverrides=state.settings.catOverrides||{})[id]=look;
    rebuildCats();
  }else{
    const clash=findCatByLabel(label,kind);
    if(clash){toast('“'+clash.label+'” already covers that','error');return;}
    if(customCats().length>=CAT_LIMIT){toast('The list is full at '+CAT_LIMIT+' of your own','error');return;}
    addCat({label,kind,group,icon,color});
  }
  catsChanged('Category saved');
}
function catsChanged(msg){
  saveState();renderAll();haptic('success');
  closeModal('catEditModal');renderCatManager();buildSpendCatSelect();
  toast(msg,'success');
}
async function deleteCatEdit(){
  const {id}=catEdit,kind=catMgrKind;if(!isCustomCat(id))return;
  const used=catUseCount(id,kind),same=s=>s&&s.category===id&&(s.kind==='income')===(kind==='income');
  if(!await askConfirm({title:'Delete '+catIn(kind,id).label+'?',confirmText:'Delete',
    message:used?plural(used,'entry','entries')+' filed here will move to Other.':'Nothing is filed here, so nothing else changes.'}))return;
  (state.spends||[]).filter(same).forEach(s=>{s.category=kind==='income'?'other_in':'other';});
  // A rule that taught this category has nothing left to point at.
  state.settings.spendRules=userSpendRules().filter(r=>r&&r.cat!==id);
  state.settings.customCats=customCats().filter(c=>c&&c.id!==id);
  rebuildCats();
  catsChanged(used?'Deleted, '+plural(used,'entry','entries')+' moved to Other':'Category deleted');
}

// NOTE TO CATEGORY
// Keyword rules answer at once and offline. Rules the user taught are checked first and are
// final; the built-in ones are provisional and the model's reading replaces them.
const SPEND_WORDS={
  food:'khaja restaurant cafe coffee momo hotel',groceries:'bhatbhateni grocer tarkari',
  transport:'pathao indrive tootle taxi petrol fuel bus uber',
  bills:'ntc ncell worldlink vianet nea electric khanepani water_bill internet recharge',rent:'rent kotha',
  health:'pharmac hospital clinic doctor medicine',education:'college school tuition course book',
  shopping:'daraz shop clothes',fun:'movie cinema game netflix spotify youtube',travel:'ticket flight trek',
  giving:'donat temple dakshina',personal:'salon gym haircut',
};
const INCOME_WORDS={salary:'salary talab payroll',freelance:'invoice client fiverr upwork',business:'sale profit'};
function wordRules(m){return Object.entries(m).flatMap(([cat,w])=>w.split(' ').map(x=>({match:x.replace('_',' '),cat})));}
const DEFAULT_RULES={expense:wordRules(SPEND_WORDS),income:wordRules(INCOME_WORDS)};
function userSpendRules(){return Array.isArray(state.settings.spendRules)?state.settings.spendRules:[];}
// A note without its numbers and punctuation, so 'Daraz 12/3' and 'daraz' are one shop.
function noteKey(note){return String(note||'').toLowerCase().replace(/[\d_]+/g,' ').replace(/[^\p{L}\p{M}]+/gu,' ').trim();}
// Where the last entries with the same note went. Two thirds of them have to agree.
function pastCategory(note,kind){
  const key=noteKey(note);if(key.length<3)return null;
  const n={};let all=0;
  for(let i=(state.spends||[]).length-1;i>=0&&all<12;i--){
    const s=state.spends[i];if(!s||(s.kind==='income')!==(kind==='income')||s.id===editingSpendId||noteKey(s.note)!==key)continue;
    n[s.category]=(n[s.category]||0)+1;all++;
  }
  const [top]=Object.entries(n).sort((a,b)=>b[1]-a[1]);
  return top&&top[1]*3>=all*2&&catsOfKind(kind).some(c=>c.id===top[0])?top[0]:null;
}
function guessCategoryRule(note,kind){
  const t=String(note||'').toLowerCase().trim();if(!t)return null;
  const past=pastCategory(t,kind);if(past)return {cat:past,taught:true};
  // The longest match wins.
  const pick=rules=>{
    const best=rules.filter(r=>r&&r.match&&t.includes(String(r.match).toLowerCase())).sort((a,b)=>b.match.length-a.match.length)[0];
    return best&&catsOfKind(kind).some(c=>c.id===best.cat)?best.cat:null;
  };
  const mine=pick(userSpendRules().filter(r=>r&&(!r.kind||r.kind===kind)));
  if(mine)return {cat:mine,taught:true};
  const std=pick(DEFAULT_RULES[kind==='income'?'income':'expense']);
  return std?{cat:std,taught:false}:null;
}
// Remember where the first word of a note (usually the shop) belongs.
function learnCategory(note,cat,kind){
  const key=String(note||'').toLowerCase().trim().split(/[\s,\-–—]+/)[0];
  if(!cat||!key||key.length<3)return;
  const known=guessCategoryRule(key,kind);
  if(known&&known.cat===cat)return;
  const rules=userSpendRules().filter(r=>!(r.match===key&&r.kind===kind));
  state.settings.spendRules=[...rules,{match:key,cat,kind}].slice(-120);
}

// MONTHS
const _mkCache=new Map();
function monthKey(d){
  // Stored dates are strings and lists ask for the same ones again, so each is parsed once.
  if(typeof d==='string'){
    if(!_mkCache.has(d)){if(_mkCache.size>50000)_mkCache.clear();_mkCache.set(d,monthKey(new Date(d)));}
    return _mkCache.get(d);
  }
  const x=d instanceof Date?d:new Date(d);
  return isNaN(x)?null:x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0');
}
function monthStart(k){const [y,m]=String(k||'').split('-').map(Number);return y&&m?new Date(y,m-1,1):null;}
function monthLabel(k){const d=monthStart(k);return d?d.toLocaleDateString(undefined,{month:'long',year:'numeric'}):'';}
function monthName(k){return monthStart(k).toLocaleDateString(undefined,{month:'long'});}
function shiftMonth(k,by){const d=monthStart(k);return monthKey(new Date(d.getFullYear(),d.getMonth()+by,1));}
function daysInMonth(k){const d=monthStart(k);return new Date(d.getFullYear(),d.getMonth()+1,0).getDate();}
function isCurrentMonth(k){return k===monthKey(new Date());}
function spendsIn(k){return (state.spends||[]).filter(s=>s&&monthKey(s.date)===k);}
// One pass: totals by category, group and day.
function monthSummary(k){
  const rows=spendsIn(k),out={income:0,spent:0,byCat:{},byGroup:{},byDay:{},count:rows.length,incomeByCat:{}};
  const add=(m,key,v)=>{m[key]=(m[key]||0)+v;};
  rows.forEach(s=>{
    const v=num(s.amount);
    if(s.kind==='income'){out.income+=v;add(out.incomeByCat,s.category,v);return;}
    out.spent+=v;
    add(out.byCat,s.category,v);
    add(out.byGroup,spendCat(s.category).group,v);
    add(out.byDay,new Date(s.date).getDate(),v);
  });
  out.saved=out.income-out.spent;
  return out;
}

// BUDGETS are kept per group: a default for every month, and months with their own.
function budgetDefaults(){const b=state.settings.budgetDefaults;return b&&typeof b==='object'?b:{};}
function budgetOwn(k){return (state.settings.budgets&&state.settings.budgets[k])||null;}
function budgetFor(k){
  const own=budgetOwn(k)||{},base=budgetDefaults(),out={};
  SPEND_GROUPS.forEach(g=>{out[g.id]=num(own[g.id]!=null?own[g.id]:base[g.id]);});
  return out;
}
// Pace is a straight line; the forecast assumes the rest of the month looks like the days so far.
function budgetStatus(k){
  const budget=budgetFor(k),total=SPEND_GROUPS.reduce((s,g)=>s+budget[g.id],0);
  if(total<=0)return null;
  const {spent,byGroup}=monthSummary(k),dim=daysInMonth(k),dayNow=isCurrentMonth(k)?new Date().getDate():dim;
  const forecast=spent/dayNow*dim;
  const [statusId,statusLabel]=spent>total?['over','Over budget']:forecast>total*1.02?['risk','Trending over']:['on','On track'];
  return {total,spent,left:total-spent,forecast,dayNow,dim,statusId,statusLabel,byGroup,budget};
}

// THE PAGE: one month
let spendMonth=null,spendFilter='all',spendDay=0,spendMode='day',whereAll=false;
let drawnMonth=null,newSpendId=null;
function currentSpendMonth(){return spendMonth||(spendMonth=monthKey(new Date()));}
function goSpendMonth(by){
  const next=shiftMonth(currentSpendMonth(),by);
  if(next>monthKey(new Date()))return;
  spendMonth=next;spendDay=0;haptic('tap');renderSpend();
  if(!motionOff())el('spendMonthLbl').parentElement.animate([{opacity:0,transform:`translateX(${by>0?14:-14}px)`},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.22,1,.36,1)'});
}
function renderSpend(){
  const k=currentSpendMonth(),sum=monthSummary(k),st=budgetStatus(k);
  el('spendMonthLbl').textContent=monthName(k);el('spendYearLbl').textContent=k.slice(0,4);
  el('spendMonthNext').disabled=isCurrentMonth(k);
  // Bars draw in the first time and for another month, not on every redraw.
  document.querySelector('.sp').classList.toggle('draw',drawnMonth!==k);drawnMonth=k;
  renderSpendHero(k,sum,st);renderFlow(k,sum);
  renderBudgetCard(k,st);renderWhere(k,sum,st);renderPast();renderBills();renderSpendList();
}

// HERO: the total, a comparison, and a bar for each day.
const days={n:0,last:0,vals:[],part:null,ref:null,refName:'',max:1,at:0,head:null};
function runningTotal(a){let t=0;return a.map(v=>t+=v);}
function dayTotals(byDay,n){return Array.from({length:n},(_,i)=>num(byDay[i+1]));}
function renderSpendHero(k,sum,st){
  const now=isCurrentMonth(k),today=now?new Date().getDate():0,n=daysInMonth(k);
  const pk=shiftMonth(k,-1),prev=monthSummary(pk),pn=daysInMonth(pk),prevDays=runningTotal(dayTotals(prev.byDay,pn));
  const each=dayTotals(sum.byDay,n),cat=spendFilter==='all'?null:dayTotals(catByDay(k),n),adding=spendMode==='sum';
  // With a category chosen, the headline and its comparison are about that category.
  const before=cat?runningTotal(dayTotals(catByDay(pk),pn)):prevDays,v=cat?runningTotal(cat)[n-1]:sum.spent;
  days.head={label:(cat?spendCat(spendFilter).label:'Spent')+(now?' so far':''),v,
    line:compareLine(v,before[(now?Math.min(today,pn):pn)-1],pk,now,sum.count,prev.count)};
  const lastEntry=each.reduce((m,v,i)=>v>0?i+1:m,0);
  days.n=n;days.today=today;days.last=now?Math.max(today,lastEntry):n;
  const upTo=a=>runningTotal(a).map((v,i)=>i<days.last?v:0);
  days.vals=adding?upTo(each):each;
  days.part=cat&&(adding?upTo(cat):cat);
  // Adding up runs against an even pace to the budget, or against last month.
  days.ref=!adding?null:st?each.map((_,i)=>st.total*(i+1)/n):prev.spent>0?each.map((_,i)=>prevDays[Math.min(i,pn-1)]):null;
  days.refName=st?'Budget':monthName(pk);days.refBudget=!!st;
  days.max=Math.max(1,...days.vals,...(days.ref||[]));
  pressed('spendModeDay',!adding);pressed('spendModeSum',adding);
  drawDays();days.at=-1;readDay(spendDay,true);
}
function catByDay(k){
  const m={};
  spendsIn(k).forEach(s=>{if(inFilter(s)){const d=new Date(s.date).getDate();m[d]=(m[d]||0)+num(s.amount);}});
  return m;
}
function moreOrLess(diff,than){return `${fmt(Math.abs(diff))} ${diff>0?'more':'less'} ${than}`;}
function compareLine(v,before,pk,now,entries,entriesBefore){
  if(!entriesBefore)return esc(entries?'No entries in '+monthName(pk)+' to compare with':'Nothing recorded yet');
  const d=v-before,than=now?'than this time last month':'than in '+monthName(pk);
  if(Math.abs(d)<.5)return now?'The same as this time last month':'The same as '+esc(monthName(pk));
  const share=before>0?Math.abs(d/before*100):1e4,pct=share<1000&&spendFilter==='all'?` (${share.toFixed(1)}%)`:'';
  return `<svg class="${d>0?'red':'green'}" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" aria-hidden="true"><path d="${d>0?'M12 19V5M6 11l6-6 6 6':'M12 5v14M6 13l6 6 6-6'}"/></svg>${esc(fmt(Math.abs(d)))}${pct} ${d>0?'more':'less'} ${esc(than)}`;
}
function setSpendMode(m){spendMode=m;haptic('tap');const k=currentSpendMonth();renderSpendHero(k,monthSummary(k),budgetStatus(k));}

function drawDays(){
  const box=el('spendDays'),plot=box.firstElementChild,{n,today,vals,part,ref,max}=days,adding=spendMode==='sum';
  if(!plot.children.length)setupDays(box,plot);
  const up=(node,v)=>{node.style.transform=`translateY(${v>0?100-Math.max(2.5,v/max*100):100}%)`;};
  [...plot.children].forEach((s,i)=>{
    s.hidden=i>=n;if(i>=n)return;
    up(s.children[0],vals[i]);up(s.children[1],part?part[i]:0);
    s.className='day'+(i+1===today?' today':'')+(i+1>days.last?' ahead':'');
  });
  box.classList.toggle('split',!!part);
  if(part)box.style.setProperty('--c',spendCat(spendFilter).color);
  const line=box.querySelector('.days-ref');line.classList.toggle('show',!!ref);line.classList.toggle('pace',days.refBudget);
  if(ref)line.firstElementChild.setAttribute('d','M'+ref.map((v,i)=>`${((i+.5)/n*100).toFixed(2)} ${(100-v/max*100).toFixed(2)}`).join('L'));
  // One label: the highest day, or what the running total is measured against.
  const hi=vals.indexOf(Math.max(...vals)),note=box.querySelector('.days-note'),top=adding&&ref?ref[n-1]:vals[hi],w=box.clientWidth;
  note.hidden=top>0&&(state.settings.hideBalance||(adding&&!ref));
  note.textContent=!top?'Each day you spend gets a bar':(adding?days.refName+' ':'')+fmt(top);
  const x=(top?((adding?n-1:hi)+.5)/n:.5)*w-note.offsetWidth/2,y=(top?1-top/max:.5)*plot.clientHeight;
  note.style.transform=`translate(${Math.max(0,Math.min(w-note.offsetWidth,x)).toFixed(1)}px,${y.toFixed(1)}px)`;
  box.querySelector('.days-axis').innerHTML=[1,8,15,22,29].filter(d=>d<=n&&(!today||Math.abs(d-today)>2)).concat(today||[])
    .map(d=>`<span${d===today?' class="now"':''} style="left:${((d-.5)/n*100).toFixed(2)}%">${d===today?'Today':d}</span>`).join('');
  box.setAttribute('aria-valuemax',days.last);
}
function dayDate(d){const s=monthStart(currentSpendMonth());return new Date(s.getFullYear(),s.getMonth(),d,12);}
function dayName(d,short){return dayDate(d).toLocaleDateString(dfLocale(),short?{day:'numeric',month:'short'}:{weekday:'short',day:'numeric',month:'long'});}
// What a day was: its largest entry and how many more.
function dayWords(d){
  const rows=spendsIn(currentSpendMonth()).filter(s=>s.kind!=='income'&&new Date(s.date).getDate()===d).sort((a,b)=>num(b.amount)-num(a.amount));
  if(!rows.length)return 'Nothing spent';
  const first=rows[0].note||spendCat(rows[0].category).label;
  return clip(first,26)+(rows.length>1?' and '+(rows.length-1)+' more':'');
}
function dayReading(d){
  const v=(days.part||days.vals)[d-1],cat=days.part?spendCat(spendFilter).label:'';
  if(spendMode==='day')return {label:(cat?cat+', ':'')+dayName(d,!!cat),v,line:cat?'of '+fmt(days.vals[d-1])+' that day':dayWords(d)};
  const gap=days.ref?days.vals[d-1]-days.ref[d-1]:0;
  return {label:(cat?cat+', by ':'By ')+dayName(d,true),v,line:cat?'of '+fmt(days.vals[d-1])+' by then':!days.ref?'':days.refBudget
    ?`${fmt(Math.abs(gap))} ${gap>0?'over':'under'} an even pace`:moreOrLess(gap,'than by then in '+days.refName)};
}
// Show day d in the headline; 0 is the whole month.
function readDay(d,run){
  d=Math.min(d,days.last);
  if(d===days.at)return;days.at=d;
  const box=el('spendDays'),h=d?dayReading(d):days.head,amt=el('spendTotal'),text=fmt(h.v);
  box.classList.toggle('on',d>0);
  [...box.firstElementChild.children].forEach((s,i)=>s.classList.toggle('at',i+1===d));
  el('spendLbl').textContent=h.label;
  const back=!d&&spendFilter!=='all'?['filterSpendCat(spendFilter)','Show all']:d&&d===spendDay?['pinDay(0)','Whole month']:null;
  el('spendCompare').innerHTML=`<span>${d?esc(h.line):h.line}</span>`+(back?`<button class="link-btn" onclick="${back[0]}">${back[1]}</button>`:'');
  amt.style.setProperty('--n',text.length);
  if(run)animateNum('spendTotal',h.v);
  else{cancelAnimationFrame(_numRaf.spendTotal);lastNum.spendTotal=h.v;amt.textContent=text;}
  box.setAttribute('aria-valuenow',d||days.last);box.setAttribute('aria-valuetext',d?`${h.label}, ${text}, ${h.line}`:`${h.label}, ${text}`);
}
// A chosen day lists its entries under the chart, and narrows the activity to them.
function pinDay(d){spendDay=d&&d!==spendDay?d:0;haptic('tap');days.at=-1;readDay(spendDay);renderSpendList();}
const PICKED_MAX=6;
function renderPicked(rows){
  // The hint stays until a day has been tapped once on this device.
  if(spendDay)try{localStorage.setItem('paisafolio_day_tapped','1');}catch(e){}
  el('spendHint').hidden=!!spendDay||!days.vals.some(v=>v>0)||!!localStorage.getItem('paisafolio_day_tapped');
  const box=el('spendPicked'),was=box.dataset.day,day=spendDay?currentSpendMonth()+'-'+spendDay:'';
  box.hidden=!day||!rows.length;box.dataset.day=day;
  if(box.hidden){box.innerHTML='';return;}
  const list=rows.slice().sort((a,b)=>(a.kind==='income')-(b.kind==='income')||num(b.amount)-num(a.amount)),more=list.length-PICKED_MAX;
  box.innerHTML=`<div class="panel">${list.slice(0,PICKED_MAX).map(spendRow).join('')}</div>`
    +(more>0?`<button class="needs-more" onclick="toSpendList()">${more} more</button>`:'');
  if(day!==was&&!motionOff())box.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:200,easing:'cubic-bezier(.22,1,.36,1)'});
}
function toSpendList(){el('spendListCard').scrollIntoView({behavior:motionOff()?'auto':'smooth',block:'start'});}
function setupDays(box,plot){
  plot.innerHTML='<span class="day"><i></i><b></b></span>'.repeat(31);
  plot.offsetWidth;                       // so the first bars rise from the base line
  const dayAt=e=>{const r=plot.getBoundingClientRect();return Math.max(1,Math.min(days.last,1+Math.floor((e.clientX-r.left)/r.width*days.n)));};
  let from=null,moved=false;
  box.addEventListener('pointerdown',e=>{if(e.button)return;from=e.clientX;moved=false;try{box.setPointerCapture(e.pointerId);}catch(x){}readDay(dayAt(e));});
  box.addEventListener('pointermove',e=>{
    if(from===null&&e.pointerType!=='mouse')return;
    if(from!==null&&Math.abs(e.clientX-from)>8)moved=true;
    const was=days.at;readDay(dayAt(e));if(from!==null&&was!==days.at)haptic('tap');
  });
  box.addEventListener('pointerup',e=>{if(from===null)return;from=null;if(!moved)pinDay(dayAt(e));else if(e.pointerType!=='mouse')readDay(spendDay);});
  const off=()=>{from=null;readDay(spendDay);};
  ['pointercancel','pointerleave','blur'].forEach(n=>box.addEventListener(n,off));
  // A drag here reads days; it must not also turn the page.
  ['touchstart','touchend'].forEach(n=>box.addEventListener(n,e=>e.stopPropagation(),{passive:true}));
  box.addEventListener('keydown',e=>{
    const i=days.at>0?days.at:days.last+1,to={ArrowLeft:i-1,ArrowDown:i-1,ArrowRight:i+1,ArrowUp:i+1,Home:1,End:days.last}[e.key];
    if(to!==undefined)readDay(Math.max(1,Math.min(days.last,to)));
    else if((e.key==='Enter'||e.key===' ')&&days.at>0)pinDay(days.at);
    else if(e.key==='Escape'&&(spendDay||days.at))pinDay(0);
    else return;
    e.preventDefault();
  });
  new ResizeObserver(()=>{if(box.clientWidth&&days.n)drawDays();}).observe(box);
  // The right column stays in view beside a long list; it needs its own height to do that.
  const side=document.querySelector('.sp-b');new ResizeObserver(()=>side.style.setProperty('--h',side.offsetHeight+'px')).observe(side);
}

// IN, OUT AND KEPT: one bar.
function renderFlow(k,sum){
  const box=el('spendFlow'),{income,spent,saved}=sum;
  box.hidden=!income&&!spent;box.classList.toggle('boxed',!!income);
  if(!income){box.innerHTML=`<p class="spend-none">No income recorded in ${esc(monthName(k))}${isCurrentMonth(k)?' yet':''}</p>`;return;}
  const leg=(l,v,c)=>`<div><span>${l}</span><b class="num${c?' '+c:''}">${esc(fmt(v))}</b></div>`,part=(v,c,t,n)=>`<i class="${c}"${barPart(t,fmt(v),n)} style="flex-grow:${(v/Math.max(income,spent)*1000).toFixed(1)}"></i>`;
  box.innerHTML=`<div class="flow-in">${leg('In',income)}</div>`
    +`<div class="flow-bar" aria-hidden="true" data-bar>${spent?part(Math.min(spent,income),'out','Went out',sharePct(Math.min(spent,income),income)+' of what came in'):''}${saved?saved>0?part(saved,'kept','Kept',sharePct(saved,income)+' of what came in'):part(-saved,'over','More than came in','Paid from savings or borrowed'):''}</div>`
    +`<div class="flow-legs">${leg('Out',spent)}${saved>=0?leg('Kept, '+Math.round(saved/income*100)+'% of it',saved,'green'):leg('More out than in',-saved,'red')}</div>`;
}

// WHERE IT WENT: ranked categories. With a budget they sit under the group it is set for.
function catTotals(sum){
  const m=new Map();
  Object.entries(sum.byCat).forEach(([id,v])=>{if(v>0){const c=spendCat(id);m.set(c,(m.get(c)||0)+v);}});
  return [...m].map(([c,v])=>({c,v})).sort((a,b)=>b.v-a.v);
}
function whereRow(c,v,all,top,tap){
  const share=v/all*100,tag=tap?'button':'div';
  return `<${tag} class="where-row"${tap?` aria-pressed="${spendFilter===c.id}" onclick="filterSpendCat('${jsAttr(c.id)}')"`:''} style="--c:${esc(c.color)};--w:${(v/top).toFixed(4)}">`
    +`<span class="ico">${svgIcon(c.icon,20)}</span><span class="where-name">${esc(c.label)}</span><b class="num">${esc(fmt(v))}</b>`
    +`<span class="where-bar"><i></i></span><span class="where-pct num">${v&&share<.1?'<0.1':share.toFixed(1)}%</span></${tag}>`;
}
const WHERE_SHORT=6;
function renderWhere(k,sum,st){
  const host=el('whereList'),cats=catTotals(sum);
  host.classList.toggle('grouped',!!st);
  if(st){
    host.innerHTML=SPEND_GROUPS.filter(g=>st.budget[g.id]>0||st.byGroup[g.id]>0).map(g=>budgetGroup(g,cats.filter(x=>x.c.group===g.id),st,sum.spent,isCurrentMonth(k))).join('');
    return;
  }
  if(!cats.length){host.innerHTML=`<p class="spend-none">${sum.count?'Nothing spent this month':'Each category you spend on is ranked here'}</p>`;return;}
  const show=whereAll||cats.length<=WHERE_SHORT+1?cats:cats.slice(0,WHERE_SHORT),rest=cats.length-WHERE_SHORT;
  host.innerHTML=`<div class="where-rows">${show.map(x=>whereRow(x.c,x.v,sum.spent,cats[0].v,true)).join('')}</div>`
    +(rest>1?`<button class="needs-more" onclick="whereAll=!whereAll;renderSpend()">${whereAll?'Show fewer':rest+' more'}</button>`:'');
}
// What went past the budget is red; until then a tick marks where an even pace would be today.
function meter(parts,spent,plan,pace,name){
  const over=spent>plan,at=v=>(v*100).toFixed(2)+'%';
  return `<div class="meter" data-bar><span>${parts}${over?`<u${barPart('Over the budget',fmt(spent-plan),`${name} has ${fmt(plan)} a month`)} style="left:${at(plan/spent)}"></u>`:`<em${barPart('Still left',fmt(plan-spent),pace?'The line marks an even pace for today':`of ${fmt(plan)} for ${name}`)}></em>`}</span>${pace&&!over?`<s style="left:${at(pace)}"></s>`:''}</div>`;
}
function budgetGroup(g,cats,st,all,now){
  const plan=st.budget[g.id],spent=num(st.byGroup[g.id]),scale=Math.max(plan,spent),over=plan>0&&spent>plan;
  const word=over?esc(fmt(spent-plan))+' over':esc(fmt(plan-spent))+' left';
  return `<section class="bgrp"><div class="bgrp-top"><h3>${g.label}</h3><span class="num">${spent?`<b>${esc(fmt(spent))}</b>${plan?' of '+esc(fmt(plan)):', no budget'}`:word}</span></div>`
    +(plan?meter(cats.map(x=>`<i${barPart(x.c.label,fmt(x.v),sharePct(x.v,spent)+' of '+g.label)} style="--c:${esc(x.c.color)};width:${(x.v/scale*100).toFixed(2)}%"></i>`).join(''),spent,plan,now&&st.dayNow/st.dim,g.label):'')
    +(plan&&spent?`<div class="bgrp-word${over?' red':''}">${word}</div>`:'')
    +(cats.length?`<div class="where-rows">${cats.map(x=>whereRow(x.c,x.v,all||1,1,true)).join('')}</div>`:'')+'</section>';
}
function renderBudgetCard(k,st){
  const card=el('budgetCard');
  card.hidden=!st;el('budgetEmpty').hidden=!!st;
  if(!st)return;
  const now=isCurrentMonth(k),over=st.left<0,gap=st.forecast-st.total,name=esc(monthName(k));
  const side=`<span${gap>0?' class="red"':''}>${esc(fmt(Math.round(Math.abs(gap))))} ${gap>0?'over':'under'}</span>`;
  // On track allows a forecast up to 2% above the budget, so that is not called over.
  const line=now?`${st.statusLabel} on day ${st.dayNow} of ${st.dim}. At this pace ${name} ends at ${esc(fmt(Math.round(st.forecast)))}, ${gap>0&&st.statusId==='on'?'about level with the budget':side}.`
    :`${name} used ${Math.round(st.spent/st.total*100)}% of its budget.`;
  card.innerHTML=`<div class="bud-top"><div class="bud-left"><b class="num${over?' red':''}">${esc(fmt(Math.abs(st.left)))}</b> ${over?'over':'left of'} ${esc(fmt(st.total))}</div><button class="link-btn" onclick="openBudgetModal()">Edit budget</button></div>`
    +meter(`<i${barPart('Spent',fmt(st.spent),sharePct(st.spent,st.total)+' of the budget')} style="width:${Math.min(100,st.spent/st.total*100).toFixed(2)}%"></i>`,st.spent,st.total,now&&st.dayNow/st.dim,name)
    +`<p>${line}</p>`;
}
function inFilter(s){return spendFilter==='all'||(s.kind!=='income'&&spendCat(s.category).id===spendFilter);}
function filterSpendCat(id){
  spendFilter=spendFilter===id?'all':id;haptic('tap');renderSpend();
  // On a phone the list is further down, so go to it.
  const list=el('spendListCard');
  if(spendFilter!=='all'&&list.getBoundingClientRect().top>innerHeight*.7)toSpendList();
}

// MONTH BY MONTH: what each month went on, or one category through the months.
let pastAll=false;
const PAST_SHORT=6;
function renderPast(){
  const m=new Map(),k=currentSpendMonth(),one=spendFilter!=='all';
  (state.spends||[]).forEach(s=>{
    if(!s||s.kind==='income'||!inFilter(s))return;
    const key=monthKey(s.date),c=spendCat(s.category);if(!key)return;
    if(!m.has(key))m.set(key,{v:0,n:0,cats:new Map()});
    const x=m.get(key),v=num(s.amount);x.v+=v;x.n++;x.cats.set(c,(x.cats.get(c)||0)+v);
  });
  const list=[...m].filter(([,x])=>x.v>0).sort((a,b)=>b[0].localeCompare(a[0])),at=list.findIndex(([key])=>key===k);
  el('spendPast').hidden=list.length<2;if(list.length<2)return;
  const all=pastAll||at>=PAST_SHORT,show=all?list:list.slice(0,PAST_SHORT),top=Math.max(...show.map(([,x])=>x.v)),year=String(new Date().getFullYear());
  el('spendPastTtl').textContent=one?spendCat(spendFilter).label+' by month':'Month by month';
  el('barHint').hidden=one||!!localStorage.getItem('paisafolio_bar_tapped');
  const btn=el('spendPastAll');btn.hidden=list.length<=PAST_SHORT||at>=PAST_SHORT;btn.textContent=pastAll?'Show fewer':'Show all '+list.length;
  el('spendPastList').innerHTML='<div class="past-rows">'+show.map(([key,x])=>{
    const cats=[...x.cats].filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]),rest=cats.length-2;
    const words=one?plural(x.n,'entry','entries'):cats.slice(0,2).map(([c,v])=>`${c.label} ${fmt(v)}`).join(', ')+(rest>0?` and ${rest} more`:'');
    return `<button class="past-row" aria-pressed="${key===k}" onclick="openSpendMonth('${key}')"><span class="past-name">${esc(monthName(key))}${key.startsWith(year)?'':` <small>${key.slice(0,4)}</small>`}</span><b class="num">${esc(fmt(x.v))}</b>`
      +`<span class="past-bar" style="width:${(x.v/top*100).toFixed(2)}%" aria-hidden="true" data-bar>${cats.map(([c,v])=>`<i${barPart(c.label,fmt(v),sharePct(v,x.v)+' of '+monthName(key))} style="--c:${esc(c.color)};flex-grow:${(v/x.v*1000).toFixed(1)}"></i>`).join('')}</span><span class="past-words">${esc(words)}</span></button>`;
  }).join('')+'</div>';
}
function openSpendMonth(k){spendMonth=k;spendDay=0;haptic('tap');renderSpend();toTop();}

// UPCOMING BILLS; the rules themselves live on Plan.
function daysFromToday(iso){return Math.round((parseDay(iso)-parseDay(todayStr()))/864e5);}
function billDue(n,iso){return n<0?plural(-n,'day')+' late':n===0?'Due today':n===1?'Due tomorrow':n<=10?'Due in '+n+' days':'Due '+fmtDayShort(iso);}
function billRow(r){
  const c=spendCat(r.spendCat),off=r.active===false,due=r.nextDue||r.start,n=daysFromToday(due);
  const same=String(r.name||'').trim().toLowerCase()===c.label.toLowerCase();
  const sub=esc(off?'Paused':billDue(n,due))+(same?'':`<span class="wide"> · ${esc(c.label)}</span>`);
  return `<div class="tx-item${off?' off':''}" role="button" tabindex="0" onclick="openEditRecur('${jsAttr(r.id)}')">${catIcon(c)}`
    +`<div class="tx-info"><div class="tx-name">${esc(r.name)}</div><div class="tx-date${!off&&n<0?' red':''}">${sub}</div></div><div class="tx-amount">${esc(fmt(r.amount))}</div>`
    +(!off&&n<=7?`<button class="bill-run" aria-label="Record ${esc(r.name)} as paid" onclick="event.stopPropagation();runRecurNow('${jsAttr(r.id)}')">Pay</button>`:'')+'</div>';
}
function renderBills(){
  const bills=(state.recurs||[]).filter(r=>recurKind(r)==='bill'),live=bills.filter(r=>r.active!==false),list=el('recurBillList');
  el('recurBillCard').hidden=!bills.length&&!(state.spends||[]).length;
  if(!bills.length){list.innerHTML='<p class="spend-none">Rent, internet, a subscription: add it once and it is recorded on the day it is due</p>';return;}
  const month=live.reduce((t,r)=>t+num(r.amount)*30/freqDays(r.freq),0),when=r=>(r.active===false?'z':'')+(r.nextDue||r.start||'');
  list.innerHTML=`<div class="panel">${bills.slice().sort((a,b)=>when(a).localeCompare(when(b))).map(billRow).join('')}</div>`
    +(live.length?`<p class="sp-foot">About ${esc(fmt(month))} a month for ${esc(plural(live.length,'bill'))}</p>`:'');
}

// ACTIVITY, a block for each day
function dayTitle(key){
  const n=daysFromToday(key);
  return n===0?'Today':n===-1?'Yesterday':parseDay(key).toLocaleDateString(dfLocale(),{weekday:'short',day:'numeric',month:'long'});
}
function spendRow(s){
  const c=catOf(s),inn=s.kind==='income',wait=isPendingSync('spends',s.id),acct=s.account&&(state.assets||[]).find(a=>a.id===s.account);
  const sub=[s.note?c.label:'',acct?acct.name:''].filter(Boolean).join(' · ')||(inn?'Income':'Expense');
  return `<button class="tx-item${wait?' unsynced':''}${s.id===newSpendId?' new':''}" data-spend-id="${esc(s.id)}" onclick="openEditSpend('${jsAttr(s.id)}')">${wait?pendingBadge():''}${catIcon(c)}`
    +`<span class="tx-info"><span class="tx-name">${esc(s.note||c.label)}</span><span class="tx-date">${esc(sub)}</span></span>`
    +`<span class="tx-amount${inn?' green':''}">${inn?'+':''}${esc(fmt(num(s.amount)))}</span></button>`;
}
function renderSpendList(){
  const k=currentSpendMonth(),all=spendsIn(k),byDay=new Map();
  // Newest day first, and within a day the last one entered first.
  all.filter(s=>inFilter(s)&&(!spendDay||new Date(s.date).getDate()===spendDay)).reverse()
    .forEach(s=>{const d=dayKey(new Date(s.date));if(!byDay.has(d))byDay.set(d,[]);byDay.get(d).push(s);});
  renderPicked(spendDay?[...byDay.values()].flat():[]);
  const list=[...byDay].sort((a,b)=>b[0].localeCompare(a[0])),shown=list.reduce((n,[,r])=>n+r.length,0);
  const chip=(name,act)=>`<button class="sp-chip" onclick="${act}" aria-label="Clear ${esc(name)}">${esc(name)}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;
  el('spendFilters').innerHTML=(spendDay?chip(dayName(spendDay,true),'pinDay(0)'):'')+(spendFilter==='all'?'':chip(spendCat(spendFilter).label,"filterSpendCat(spendFilter)"));
  el('spendCount').textContent=shown?plural(shown,'entry','entries'):'';
  const total=(rows,kind)=>rows.filter(s=>(s.kind==='income')===(kind==='in')).reduce((t,s)=>t+num(s.amount),0);
  el('spendList').innerHTML=list.length?list.map(([d,rows])=>{
    const out=total(rows,'out'),inn=total(rows,'in');
    return `<div class="sp-day"><div class="sp-day-top"><h3>${esc(dayTitle(d))}</h3><span class="num">${inn?`<span class="green">+${esc(fmt(inn))}</span>`:''}${out?`<span>${esc(fmt(out))}</span>`:''}</span></div>${rows.map(spendRow).join('')}</div>`;
  }).join(''):`<div class="empty-state"><p>${spendDay&&spendFilter==='all'?'Nothing recorded on '+dayName(spendDay,true):all.length?'Nothing here for what you picked':'What you spend and earn is listed here by day. Name what it was for and the category is filled in for you.'}</p></div>`;
}

// THE ADD SHEET
let editingSpendId=null,spendKind='expense',spendCatChoice=null,spendAccountChoice=CASH_NONE,spendCatsAll=false;
// Set by a tap on a category; it protects that choice for this entry only.
let spendCatPicked=false;
// False means a reading of the note is still owed; saving hands it to the saved row.
let _catSettled=false;
function openSpendSheet(s,kind,pay){
  payOpen=pay||null;
  editingSpendId=s?s.id:null;spendKind=kind==='income'?'income':'expense';
  spendCatChoice=s?s.category:null;spendCatPicked=false;_catSettled=!!s;spendCatsAll=false;
  spendAccountChoice=s?s.account||CASH_NONE:defaultSpendAccount();
  dropCatRead();
  resetMoneyCcy(['spendAmount']);bindMoneyCcy('spendAmount','spendAmountCcyWrap',syncSpendForm);
  setMoneyField('spendAmount',s?num(s.amount):0);
  el('spendNote').value=s?s.note||'':'';
  el('spendDate').value=s?String(s.date||'').split('T')[0]:todayStr();
  el('spendDeleteBtn').hidden=!s;el('spendWays').hidden=!!s;hideSuggestions(el('spendNoteSuggest'));
  paintSpendKind();openModal('spendModal');
}
function openAddSpend(kind){
  openSpendSheet(null,kind);
  // With a real keyboard, start typing the amount straight away.
  if(matchMedia('(hover:hover) and (pointer:fine)').matches)setTimeout(()=>el('spendAmount').focus(),160);
}
function openEditSpend(id){
  const s=(state.spends||[]).find(x=>x.id===id);if(!s)return;
  openSpendSheet(s,s.kind);
  if(s.note)onSpendNoteInput();
}
// From search: go to the entry's own month first.
function openSpendFromSearch(id){
  const s=(state.spends||[]).find(x=>x.id===id);if(!s)return;
  spendMonth=monthKey(s.date);spendDay=0;spendFilter='all';
  goPage('spend');setTimeout(()=>openEditSpend(id),250);
}
function setSpendKind(k){
  if(k===spendKind)return;
  spendKind=k;spendCatChoice=null;spendCatPicked=false;haptic('tap');
  // The note now means something different, so a reading of the old one is void.
  dropCatRead();paintSpendKind();
  if(el('spendNote').value.trim())onSpendNoteInput();
}
function paintSpendKind(){
  const inn=spendKind==='income',edit=!!editingSpendId;
  pressed('spendKindExpense',!inn);pressed('spendKindIncome',inn);
  el('spendModalTitle').textContent=(edit?'Edit ':'Add ')+spendKind;
  el('spendSaveBtn').textContent=edit?'Save changes':'Add '+spendKind;
  syncSpendNoteCopy();buildSpendCatSelect();buildSpendAccountSelect();
}
function syncSpendNoteCopy(){
  const inn=spendKind==='income';
  el('spendNoteLbl').textContent=inn?'What from':'What for';
  el('spendNote').placeholder=inn?'Salary, freelance payment, gift':'Khaja at Bhatbhateni, Pathao ride';
}
// Categories used most in the last 90 days come first, so the likely ones are in reach.
function catsByUse(kind){
  const from=Date.now()-90*864e5,n={};
  (state.spends||[]).forEach(s=>{if(s&&(s.kind==='income')===(kind==='income')&&new Date(s.date)>from)n[s.category]=(n[s.category]||0)+1;});
  return catsOfKind(kind).slice().sort((a,b)=>(n[b.id]||0)-(n[a.id]||0));
}
const TILES_SHORT=7;
function buildSpendCatSelect(){
  const cats=catsByUse(spendKind);
  if(!cats.some(c=>c.id===spendCatChoice))spendCatChoice=cats[0].id;
  let show=spendCatsAll||cats.length<=TILES_SHORT+1?cats:cats.slice(0,TILES_SHORT);
  const now=cats.find(c=>c.id===spendCatChoice);
  if(!show.includes(now))show=[...show.slice(0,-1),now];
  el('spendCatWrap').classList.toggle('five',cats.length===5);
  el('spendCatWrap').innerHTML=show.map(c=>`<button type="button" class="sp-cat" data-cat="${esc(c.id)}" aria-pressed="${c===now}" onclick="pickSpendCat('${jsAttr(c.id)}')">${catIcon(c)}<span>${esc(c.label)}</span></button>`).join('')
    +(show.length<cats.length?`<button type="button" class="sp-cat" onclick="spendCatsAll=true;buildSpendCatSelect()"><span class="ico">${svgIcon('dots',20)}</span><span>${cats.length-show.length} more</span></button>`:'');
}
// Marks the tile in place when it is on screen, so the choice moves instead of jumping.
function showSpendCat(id){
  if(id===spendCatChoice)return;
  spendCatChoice=id;
  const tiles=[...el('spendCatWrap').children];
  if(tiles.some(t=>t.dataset.cat===id))tiles.forEach(t=>t.dataset.cat&&t.setAttribute('aria-pressed',t.dataset.cat===id));
  else buildSpendCatSelect();
}
function pickSpendCat(id){spendCatPicked=true;haptic('tap');dropCatRead();showSpendCat(id);}
// Back online with the sheet open and no choice made by hand: read the note now.
function syncSpendCatField(){
  if(!el('spendModal').classList.contains('open')||!navigator.onLine)return;
  if(!spendCatPicked&&el('spendNote').value.trim())onSpendNoteInput();
}
function defaultSpendAccount(){
  const saved=state.settings.lastSpendAccount,accts=cashAccounts();
  if(saved&&(saved===CASH_NONE||accts.some(a=>a.id===saved)))return saved;
  return accts.length?accts[0].id:CASH_NONE;
}
function buildSpendAccountSelect(){
  const inn=spendKind==='income',opts=cashAccounts().map(a=>({value:a.id,label:a.name,sub:fmt(a.value||0)}));
  opts.push({value:CASH_NONE,label:inn?'Not added to an account':'Not from a tracked account'});
  if(!opts.some(o=>o.value===spendAccountChoice))spendAccountChoice=opts[0].value;
  el('spendAccountLbl').textContent=inn?'Received into':'Paid from';
  buildCustomSelect('spendAccountWrap',opts,spendAccountChoice,v=>{
    spendAccountChoice=v;state.settings.lastSpendAccount=v;saveState();syncSpendForm();
  });
  syncSpendForm();
}
function setSpendDate(ago){el('spendDate').value=addDays(todayStr(),ago);haptic('tap');syncSpendForm();}
// What follows from the fields: the amount's size, the balance after, the date shortcut in use.
function syncSpendForm(){
  const inp=el('spendAmount'),day=el('spendDate').value,today=todayStr();
  inp.style.setProperty('--n',Math.max(6,inp.value.length));
  [['spendToday',today],['spendYesterday',addDays(today,-1)]].forEach(([id,d])=>el(id).setAttribute('aria-pressed',d===day));
  const hint=el('spendAccountHint'),a=(state.assets||[]).find(x=>x.id===spendAccountChoice);
  hint.hidden=!a;if(!a)return;
  const old=editingSpendId&&(state.spends||[]).find(x=>x.id===editingSpendId),amt=moneyBase('spendAmount')||0;
  const now=num(a.value),had=now-(old&&old.account===a.id&&old.linkId?signedCash(old):0),after=had+(spendKind==='income'?amt:-amt);
  const short=spendKind==='expense'&&after<-1e-9;
  hint.className='form-hint'+(short?' red':'');
  hint.textContent=short?`Only ${fmt(had)} there, not enough for this`:`${fmt(now)} there now`+(fmt(after)===fmt(now)?'':`, ${fmt(after)} after`);
}

// READING THE NOTE. A person has to stop typing for a moment; every change voids answers on their way.
const CAT_AI_WAIT=900,_catAiCache=new Map();
let _catAiTimer=null,_catAiSeq=0;
function setCatAiTag(on){const t=el('spendCatAi');t.hidden=!on;t.textContent=on?'Folio is reading the note':'';}
function dropCatRead(){clearTimeout(_catAiTimer);_catAiSeq++;setCatAiTag(false);}
function catReadKey(kind,note){return kind+'|'+note.toLowerCase();}
function onSpendNoteInput(){
  dropCatRead();
  if(spendCatPicked)return;
  const seq=_catAiSeq,kind=spendKind,note=el('spendNote').value.trim(),g=guessCategoryRule(note,kind);
  if(g)showSpendCat(g.cat);
  _catSettled=!!(g&&g.taught)||!canReadNote(note);
  if(_catSettled)return;
  const key=catReadKey(kind,note);
  if(_catAiCache.has(key)){
    const id=catFromReply(_catAiCache.get(key),kind);
    if(id){_catSettled=true;showSpendCat(id);}
    return;
  }
  _catAiTimer=setTimeout(async()=>{
    setCatAiTag(true);
    const id=await askCatAi(note,kind);
    if(seq!==_catAiSeq)return;
    setCatAiTag(false);
    if(!id)return;
    _catSettled=true;showSpendCat(id);learnCategory(note,id,kind);saveState();
  },CAT_AI_WAIT);
}
// Notes used before: picking one brings its category and account along.
function suggestNotes(){
  const q=noteKey(el('spendNote').value),seen=new Map();
  if(q.length>1)for(let i=(state.spends||[]).length-1;i>=0;i--){
    const s=state.spends[i],k=s&&s.note&&(s.kind==='income')===(spendKind==='income')?noteKey(s.note):'';
    if(!k||k===q||!(k.startsWith(q)||k.includes(' '+q)))continue;
    if(seen.has(k))seen.get(k).n++;else seen.set(k,{n:1,s});
  }
  const rows=[...seen.values()].sort((a,b)=>b.n-a.n).slice(0,3).map(({s})=>({name:s.note,sub:catOf(s).label,icon:catOf(s).icon,right:fmt(s.amount),s}));
  showSuggestions(el('spendNoteSuggest'),el('spendNote'),rows,({s})=>{
    el('spendNote').value=s.note;dropCatRead();_catSettled=true;showSpendCat(s.category);
    if(s.account&&cashAccounts().some(a=>a.id===s.account)){spendAccountChoice=s.account;buildSpendAccountSelect();}
  });
}
function canReadNote(note){return note.length>=3&&navigator.onLine!==false&&aiReady();}
// A reply is a known id, or a name for a new category.
function catFromReply(reply,kind){
  if(typeof reply==='string')return catsOfKind(kind).some(c=>c.id===reply)?reply:null;
  const p=reply&&reply.propose,made=p&&p.label?adoptCategory(p.label,kind,p.group,p.icon):null;
  if(made)saveState();
  return made?made.id:null;
}
async function askCatAi(note,kind){
  try{
    const byok=aiByok(),res=await fetch('/api/ai',{method:'POST',headers:byok?{'Content-Type':'application/json'}:await signedHeaders(),
      body:JSON.stringify({task:'categorise',note,kind,categories:catsOfKind(kind).map(c=>({id:c.id,label:c.label})),byok})});
    const data=await res.json();if(!res.ok)return null;
    const reply=data&&(data.category||(data.propose?{propose:data.propose}:null));
    _catAiCache.set(catReadKey(kind,note),reply);
    if(_catAiCache.size>200)_catAiCache.delete(_catAiCache.keys().next().value);
    return catFromReply(reply,kind);
  }catch(e){return null;}
}
// Saved before the answer came: finish the reading against the saved row, if its note is still the same.
async function finishCategorising(id,note,kind){
  const g=guessCategoryRule(note,kind);
  if(_catSettled||!canReadNote(note)||(g&&g.taught))return;
  const key=catReadKey(kind,note),cat=_catAiCache.has(key)?catFromReply(_catAiCache.get(key),kind):await askCatAi(note,kind);
  const row=(state.spends||[]).find(x=>x.id===id);
  if(!cat||!row||(row.note||'').trim()!==note||row.kind!==kind||row.category===cat)return;
  row.category=cat;learnCategory(note,cat,kind);saveState();
  if(currentPage==='spend'||currentPage==='dash')renderAll();
}

function saveSpend(){
  const amount=moneyBase('spendAmount'),raw=parseFloat(el('spendAmount').value),fail=(id,msg)=>{
    toast(msg,'error');haptic('error');const box=el(id);box.classList.add('input-error');setTimeout(()=>box.classList.remove('input-error'),900);};
  // Under one paisa rounds to nothing on screen but would still move a balance.
  if(!(Math.round(raw*100)>0)||!(amount>0)){fail('spendAmountBox','Enter an amount');el('spendAmount').focus();return;}
  const note=el('spendNote').value.trim(),date=el('spendDate').value?dayToISO(el('spendDate').value):new Date().toISOString();
  const acct=(state.assets||[]).find(a=>a.id===spendAccountChoice&&a.category==='liquidity')||null;
  const prev=editingSpendId?(state.spends||[]).find(x=>x.id===editingSpendId):null;
  // Take the old cash movement back before the new one goes in.
  if(prev)reverseSpendCash(prev);
  if(spendKind==='expense'&&acct&&num(acct.value)+1e-9<amount){
    const bal=num(acct.value);if(prev)applySpendCash(prev);
    fail('spendAccountWrap',acct.name+' only has '+fmt(bal));return;
  }
  const rec={id:prev?prev.id:uid(),kind:spendKind,amount,category:spendCatChoice,note:note||null,date,
    account:acct?acct.id:null,linkId:(prev&&prev.linkId)||(acct?uid():null)};
  state.spends=state.spends||[];
  if(prev)Object.assign(prev,rec);else state.spends.push(rec);
  applySpendCash(rec);
  dropCatRead();
  if(!spendCatPicked)finishCategorising(rec.id,note,spendKind);else if(note)learnCategory(note,spendCatChoice,spendKind);
  spendCatPicked=false;editingSpendId=null;newSpendId=rec.id;
  setTimeout(()=>{newSpendId=null;},1600);
  if(payOpen&&!prev){payGone(payOpen);payOpen=null;}
  saveState();closeModal('spendModal');renderAll();haptic('success');
  const k=monthKey(date),where=currentPage==='spend'&&k!==currentSpendMonth()?' to '+monthName(k):'';
  toast(prev?'Changes saved':(rec.kind==='income'?'Income added':'Expense added')+where,'success');
}
// THE CASH LEG of a spend, tagged transfer.
function signedCash(s){return s.kind==='income'?num(s.amount):-num(s.amount);}
function applySpendCash(s){
  const a=s&&s.account&&(state.assets||[]).find(x=>x.id===s.account);if(!a)return;
  const amt=num(s.amount),inn=s.kind==='income';
  creditInterest(a);a.value=num(a.value)+signedCash(s);
  (state.transactions=state.transactions||[]).push({id:uid(),assetId:a.id,name:a.name,category:'liquidity',icon:a.icon||'wallet',
    txType:inn?'buy':'sell',qty:1,enteredQty:1,perUnit:amt,amount:amt,transfer:true,linkId:s.linkId,
    notes:(inn?'Income':'Spent')+(s.note?', '+s.note:''),date:s.date});
}
function reverseSpendCash(s){
  if(!s||!s.account||!s.linkId)return;
  const a=(state.assets||[]).find(x=>x.id===s.account);
  if(a){creditInterest(a);a.value=num(a.value)-signedCash(s);}
  state.transactions=(state.transactions||[]).filter(t=>!(t.linkId===s.linkId&&t.transfer));
}
async function deleteSpend(){
  const s=(state.spends||[]).find(x=>x.id===editingSpendId);if(!s)return;
  const a=s.account&&(state.assets||[]).find(x=>x.id===s.account),after=a?num(a.value)-signedCash(s):0;
  if(!await askConfirm({title:'Delete this entry?',confirmText:'Delete',
    message:(s.note||catOf(s).label)+', '+fmt(s.amount)+'.'+(a?` ${a.name} goes ${after>=0?'back ':''}to ${fmt(after)}.`:'')}))return;
  withUndo((s.note?s.note+' ':'')+(s.kind==='income'?'income':'expense')+' deleted',['spends','assets','transactions'],()=>{
    reverseSpendCash(s);state.spends=state.spends.filter(x=>x.id!==s.id);saveState();
  });
  editingSpendId=null;closeModal('spendModal');renderAll();haptic('tap');
}

// BUDGET EDITOR
let budgetEditMonth=null,budgetEditScope='default';
const bgId=g=>'bg-'+g.id;
function openBudgetModal(){
  budgetEditMonth=currentSpendMonth();
  budgetEditScope=budgetOwn(budgetEditMonth)?'month':'default';
  resetMoneyCcy(SPEND_GROUPS.map(bgId));renderBudgetEditor();openModal('budgetModal');
}
function setBudgetScope(s){budgetEditScope=s;haptic('tap');renderBudgetEditor();}
function renderBudgetEditor(){
  const all=budgetEditScope==='default',name=monthName(budgetEditMonth),src=(!all&&budgetOwn(budgetEditMonth))||budgetDefaults();
  pressed('budgetScopeDefault',all);pressed('budgetScopeMonth',!all);
  el('budgetScopeMonth').textContent='Only '+name;
  el('budgetScopeHint').textContent=all?'For every month without a budget of its own':'Only for '+monthLabel(budgetEditMonth)+'; other months keep theirs';
  el('budgetFields').innerHTML=SPEND_GROUPS.map(g=>{
    const v=num(src[g.id]),cats=catsOfKind('expense').filter(c=>c.group===g.id).map(c=>c.label).join(', ');
    return `<div class="bud-field"><label for="${bgId(g)}"><b>${g.label}</b>${cats===g.label?'':`<span>${esc(cats||'No categories')}</span>`}</label>`
      +`<div class="input-ccy-group"><input class="form-input num" id="${bgId(g)}" type="number" inputmode="decimal" step="any" min="0" placeholder="0" value="${v>0?(v*moneyRate(bgId(g))).toFixed(0):''}" oninput="updateBudgetTotal()"/><div class="ccy-sel-wrap" id="bgccy-${g.id}"></div></div></div>`;
  }).join('');
  SPEND_GROUPS.forEach(g=>bindMoneyCcy(bgId(g),'bgccy-'+g.id,updateBudgetTotal));
  el('budgetFill').hidden=!(monthSummary(shiftMonth(budgetEditMonth,-1)).spent>0);
  updateBudgetTotal();
}
function updateBudgetTotal(){
  const t=SPEND_GROUPS.reduce((s,g)=>s+(moneyBase(bgId(g))||0),0),inc=monthSummary(budgetEditMonth).income,note=el('budgetVsIncome');
  el('budgetModalTotal').textContent=fmt(t);
  note.hidden=!(inc>0&&t>0);if(note.hidden)return;
  const pct=Math.round(t/inc*100),name=monthName(budgetEditMonth);
  note.className='form-hint'+(t>inc?' red':'');
  note.textContent=`${pct}% of what came in during ${name}, `+(t>inc?'more than you brought in':`which leaves ${fmt(inc-t)} to keep`);
}
function saveBudget(){
  const out={};SPEND_GROUPS.forEach(g=>{const v=moneyBase(bgId(g));if(v>0)out[g.id]=v;});
  const any=Object.keys(out).length>0;
  if(budgetEditScope==='default')state.settings.budgetDefaults=out;
  else{const m=state.settings.budgets=state.settings.budgets||{};if(any)m[budgetEditMonth]=out;else delete m[budgetEditMonth];}
  saveState();closeModal('budgetModal');renderSpend();haptic('success');
  toast(any?'Budget saved':'Budget cleared','success');
}
function seedBudgetFromLastMonth(){
  const last=monthSummary(shiftMonth(budgetEditMonth,-1));
  SPEND_GROUPS.forEach(g=>setMoneyField(bgId(g),num(last.byGroup[g.id]),0));
  updateBudgetTotal();haptic('tap');toast('Filled in from last month','success');
}
