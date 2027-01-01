// FORMS: money fields, pickers and suggestions used everywhere, then add and edit an asset,
// buy, sell, deposit and transfer, and edit an entry.
let editingAssetId=null,editingGoalId=null,goalLinkedAssetIds=[];
const strokeIcon=(d,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const byId=id=>(state.assets||[]).find(a=>a&&a.id===id)||null;
const shortName=a=>stripParens(a.name);

// DROPDOWNS INSIDE A FIELD: currency and unit
let _typeAhead={text:'',t:0};
function closeInlineSelects(except){document.querySelectorAll('.ccy-sel-trigger.open').forEach(t=>{if(t===except)return;t.classList.remove('open');t.setAttribute('aria-expanded','false');t.nextElementSibling.classList.remove('open');});}
// options: {value,label,sub}. Built once per list; later calls only move the mark.
function buildInlineSelect(cid,options,cur,onChange,name){
  const wrap=el(cid);if(!wrap)return;
  wrap._onChange=onChange;
  const key=options.map(o=>o.value).join('|');
  if(wrap._key!==key){
    wrap._key=key;
    wrap.innerHTML=`<button type="button" class="ccy-sel-trigger" id="cst-${cid}" aria-haspopup="listbox" aria-expanded="false" aria-controls="csd-${cid}"><span></span><svg class="caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="ccy-sel-dropdown" id="csd-${cid}" role="listbox">${options.map((o,i)=>`<div class="ccy-sel-opt" id="csd-${cid}-${i}" data-val="${esc(o.value)}" role="option">${esc(o.label)}${o.sub?`<span class="ccy-sel-name">${esc(o.sub)}</span>`:''}</div>`).join('')}</div>`;
    bindInlineSelect(wrap,name||'Currency');
  }
  wrap._mark(cur);
}
function bindInlineSelect(wrap,name){
  const trig=wrap.firstElementChild,dd=wrap.lastElementChild,opts=[...dd.children];let hi=0;
  const paint=i=>{hi=Math.max(0,Math.min(opts.length-1,i));opts.forEach((o,j)=>o.classList.toggle('hi',j===hi));trig.setAttribute('aria-activedescendant',opts[hi].id);opts[hi].scrollIntoView({block:'nearest'});};
  const isOpen=()=>trig.classList.contains('open');
  const setOpen=on=>{
    closeInlineSelects(on?trig:null);
    trig.classList.toggle('open',on);dd.classList.toggle('open',on);trig.setAttribute('aria-expanded',on);
    if(!on){trig.removeAttribute('aria-activedescendant');return;}
    // Open upwards when the sheet has no room below.
    const box=(wrap.closest('.modal-body')||document.documentElement).getBoundingClientRect(),r=trig.getBoundingClientRect(),h=dd.offsetHeight+8;
    dd.classList.toggle('drop-up',r.bottom+h>Math.min(box.bottom,innerHeight)&&r.top-h>Math.max(box.top,0));
    paint(opts.findIndex(o=>o.classList.contains('active')));
  };
  const pick=o=>{setOpen(false);if(o.classList.contains('active'))return;wrap._mark(o.dataset.val);if(wrap._onChange)wrap._onChange(o.dataset.val);};
  wrap._mark=v=>{opts.forEach(o=>{const on=o.dataset.val===v;o.classList.toggle('active',on);o.setAttribute('aria-selected',on);if(on){trig.firstChild.textContent=o.firstChild.textContent;trig.setAttribute('aria-label',name+', '+o.firstChild.textContent);}});};
  trig.addEventListener('click',e=>{e.stopPropagation();setOpen(!isOpen());});
  dd.addEventListener('click',e=>{const o=e.target.closest('.ccy-sel-opt');e.stopPropagation();if(o)pick(o);});
  dd.addEventListener('mousemove',e=>{const i=opts.indexOf(e.target.closest('.ccy-sel-opt'));if(i>=0&&i!==hi)paint(i);});
  trig.addEventListener('blur',()=>setTimeout(()=>{if(isOpen()&&!wrap.contains(document.activeElement))setOpen(false);},150));
  trig.addEventListener('keydown',e=>{
    const k=e.key,step={ArrowDown:1,ArrowUp:-1}[k];
    if(step){e.preventDefault();isOpen()?paint(hi+step):setOpen(true);}
    else if((k==='Enter'||k===' ')&&isOpen()){e.preventDefault();pick(opts[hi]);}
    else if(k==='Escape'&&isOpen()){e.stopPropagation();setOpen(false);}
    else if(k.length===1&&/\S/.test(k)&&!e.ctrlKey&&!e.metaKey){
      // Typing jumps to the code or the name.
      const now=Date.now();_typeAhead={text:(now-_typeAhead.t<900?_typeAhead.text:'')+k.toLowerCase(),t:now};
      const i=opts.findIndex(o=>o.dataset.val.toLowerCase().startsWith(_typeAhead.text)||(o.lastChild.textContent||'').toLowerCase().startsWith(_typeAhead.text));
      if(!isOpen())setOpen(true);if(i>=0)paint(i);
    }
  });
}
function buildCompactCcySelect(cid,activeCcy,onChange){buildInlineSelect(cid,CURRENCIES.map(c=>({value:c.code,label:c.code,sub:c.name})),activeCcy||currentCurrency.code,onChange);}

// MONEY FIELDS
// Per input id: the currency being typed in (null = the display currency).
const moneyCcy={};
// The exact amount behind a filled-in text, so opening and saving a form never rounds it.
const moneyExact={};
document.addEventListener('input',e=>{delete moneyExact[e.target.id];},true);
function moneyCode(id){return moneyCcy[id]||currentCurrency.code;}
function moneyRate(id){return getCurrRate(moneyCode(id));}
// Field value in the base currency; NaN when empty.
function moneyBase(id){
  const inp=el(id);if(!inp)return NaN;
  const r=moneyRate(id),was=moneyExact[id];
  if(was&&was.text===inp.value&&was.rate===r)return was.base;
  const v=parseFloat(inp.value);
  return isNaN(v)||!(r>0)?NaN:v/r;
}
// Two decimals; a price under 1 keeps four meaningful digits, so a cheap coin is not 0.00.
function moneyText(v,dp,isPrice){
  if(isPrice&&v<1)return v.toFixed(Math.min(12,3-Math.floor(Math.log10(v)))).replace(/0+$/,'');
  return v.toFixed(dp==null?2:dp).replace(/\.00$/,'');
}
// Write a base amount in the field's currency; 0 or less clears it.
function setMoneyField(id,base,dp){
  const inp=el(id);if(!inp)return;
  const rate=moneyRate(id),v=num(base);delete moneyExact[id];
  inp.value=v>0&&rate>0?moneyText(v*rate,dp,'price' in inp.dataset):'';
  if(inp.value&&dp==null)moneyExact[id]={text:inp.value,rate,base:v};
}
// What is typed keeps meaning the same amount in the new currency.
function setMoneyCcy(id,code){
  const base=moneyBase(id);
  moneyCcy[id]=code===currentCurrency.code?null:code;
  if(base>0)setMoneyField(id,base);
}
// `after` runs once the conversion is applied.
function bindMoneyCcy(id,wrapId,after){
  if(!(id in moneyCcy))moneyCcy[id]=null;
  buildCompactCcySelect(wrapId,moneyCcy[id],v=>{setMoneyCcy(id,v);haptic('tap');if(after)after();});
}
// Fresh forms start on the display currency.
function resetMoneyCcy(ids){ids.forEach(id=>{moneyCcy[id]=null;});}
// Every digit, for a figure someone checks against a receipt: Rs.5,64,000.
function fmtFull(v,code){
  const c=CURRENCIES.find(x=>x.code===code)||currentCurrency,a=Math.abs(v);
  if(state.settings.hideBalance)return c.sym+'\u2022\u2022\u2022\u2022';
  const dp=a>0&&a<1?Math.min(12,3-Math.floor(Math.log10(a))):2,whole=a>=1&&Math.round(a*100)%100===0;
  return (v<0?'-':'')+c.sym+a.toLocaleString(LAKH_CRORE_CCY.has(c.code)?'en-IN':'en-US',{minimumFractionDigits:whole||a<1?0:2,maximumFractionDigits:dp});
}

// ERRORS: under the field, in plain words, with the field focused. Typing clears it.
function fieldError(id,msg){
  const box=el(id),row=box&&box.closest('.form-row');if(!row){toast(msg,'error');return false;}
  clearFieldErrors(row.closest('form'));
  const f=box.matches('input,textarea')?(box._dfTxt||box):box.querySelector('button,[tabindex]')||box;
  const p=document.createElement('p');p.className='field-err';p.id=id+'Err';p.setAttribute('role','alert');p.textContent=msg;row.append(p);
  row.classList.add('bad');f.setAttribute('aria-invalid','true');f.setAttribute('aria-describedby',p.id);
  f.focus({preventScroll:true});row.scrollIntoView({block:'center',behavior:motionOff()?'auto':'smooth'});haptic('error');
  return false;
}
function clearFieldErrors(root){
  (root||document).querySelectorAll('.form-row.bad').forEach(row=>{
    row.classList.remove('bad');row.querySelectorAll('.field-err').forEach(x=>x.remove());
    row.querySelectorAll('[aria-invalid]').forEach(x=>{x.removeAttribute('aria-invalid');x.removeAttribute('aria-describedby');});
  });
}
['input','click'].forEach(type=>document.addEventListener(type,e=>{const row=e.target.closest&&e.target.closest('.form-row.bad');if(row)clearFieldErrors(row.parentElement);}));

// CHOICES: a row of chips with one on. opts: [value,label,icon]
function renderChoices(id,opts,cur,fn){
  const box=el(id),had=box.contains(document.activeElement);
  box.innerHTML=opts.map(([v,l,ico])=>`<button type="button" class="freq-btn${v===cur?' active':''}" aria-pressed="${v===cur}" onclick="${fn}('${jsAttr(v)}')">${ico?svgIcon(ico,16):''}${esc(l)}</button>`).join('');
  if(had){const on=box.querySelector('.active');if(on)on.focus();}
}

// SUGGESTIONS: a list under an input. Arrows move, Enter picks, Escape closes only the list.
// rows: {name,sub,img,icon,right}. `first`: Enter with nothing marked takes the top row.
function showSuggestions(box,input,rows,onPick,first){
  if(!box||!input)return;
  if(!rows.length){hideSuggestions(box);return;}
  Object.assign(box,{_rows:rows,_pick:onPick,_hi:-1,_first:!!first,_input:input});
  box.setAttribute('role','listbox');
  box.innerHTML=rows.map((r,i)=>`<div class="coin-sug-item" role="option" aria-selected="false" id="${box.id}-${i}" data-i="${i}">`
    +(r.img?`<img class="coin-sug-img" src="${esc(r.img)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;coin-sug-img&quot;>'+svgIcon('coins',16)+'</span>'"/>`:`<span class="coin-sug-img">${svgIcon(r.icon||'wallet',16)}</span>`)
    +`<span class="sug-txt"><span class="coin-sug-name">${esc(r.name)}</span>${r.sub?`<span class="coin-sug-sym">${esc(r.sub)}</span>`:''}</span>${r.right?`<span class="sug-right">${esc(r.right)}</span>`:''}</div>`).join('');
  box.style.display='block';box.scrollTop=0;
  input.setAttribute('role','combobox');input.setAttribute('aria-controls',box.id);input.setAttribute('aria-expanded','true');
  if(!box._bound){
    box._bound=true;
    // Keep the caret in the field while a row is pressed.
    box.addEventListener('mousedown',e=>e.preventDefault());
    box.addEventListener('click',e=>{const n=e.target.closest('.coin-sug-item');e.stopPropagation();if(n)pickSuggestion(box,+n.dataset.i);});
  }
  if(!input._sugBound){input._sugBound=true;input.addEventListener('keydown',e=>suggestionKey(e,box));input.addEventListener('blur',()=>hideSuggestions(box));}
}
function hideSuggestions(box){
  if(!box)return;box.style.display='none';
  if(box._input){box._input.setAttribute('aria-expanded','false');box._input.removeAttribute('aria-activedescendant');}
}
function pickSuggestion(box,i){const r=box._rows[i];if(!r)return;hideSuggestions(box);haptic('tap');box._pick(r);}
function suggestionKey(e,box){
  if(box.style.display!=='block')return;
  const step={ArrowDown:1,ArrowUp:-1}[e.key];
  if(step){
    e.preventDefault();const items=[...box.children];
    box._hi=(box._hi+step+items.length+(box._hi<0&&step<0?1:0))%items.length;
    items.forEach((n,i)=>{n.classList.toggle('hi',i===box._hi);n.setAttribute('aria-selected',i===box._hi);});
    items[box._hi].scrollIntoView({block:'nearest'});box._input.setAttribute('aria-activedescendant',items[box._hi].id);
  }else if(e.key==='Enter'){
    e.preventDefault();e.stopPropagation();
    if(box._hi>=0||box._first)pickSuggestion(box,Math.max(0,box._hi));else hideSuggestions(box);
  }else if(e.key==='Escape'){e.stopPropagation();hideSuggestions(box);}
}
// Exact name first, then the start of it, then anywhere in it.
function rankByName(items,q,max=6){
  const at=n=>n===q?0:n.startsWith(q)?1:n.includes(q)?2:-1;
  return items.map(it=>({it,r:at((it.name||'').toLowerCase())})).filter(x=>x.r>=0).sort((a,b)=>a.r-b.r).slice(0,max).map(x=>x.it);
}
function nameSuggestions(box,input,items,onPick){
  if(!box||!input)return;
  const q=(input.value||'').trim().toLowerCase();
  showSuggestions(box,input,q?rankByName(items,q):[],it=>{input.value=it.name;if(onPick)onPick(it);});
}
// Held assets of one kind; picking one makes the form that holding.
function heldRows(cat){
  return state.assets.filter(a=>a&&a.category===cat&&a.id!==editingAssetId).map(a=>({
    name:a.name,icon:a.icon,img:a.coinImage,asset:a,
    sub:cat==='liquidity'?a.liquidityType||'Account':assetNoQty(a)?catLabel(cat):'You hold '+qtyWithUnit(a),
    right:fmt(getAssetCurrentValue(a))}));
}

// QUANTITY AND PRICE: one pair of fields shared by add, buy and sell, and edit an entry.
// The price is each or in total, in any currency, with today's price one tap away.
const PAIRS={
  asset:{qty:'assetQty',price:'assetBuyPrice',ccy:'buyPriceCcyWrap',units:'commodityUnitWrap',live:()=>assetLive(),day:()=>el('assetDate').value,sum:()=>updateAssetSum()},
  tx:{qty:'txQty',price:'txPrice',ccy:'txPriceCcyWrap',units:'txUnitWrap',live:()=>tradeLive(),day:()=>el('txDate').value,sum:()=>updateTradeSum()},
  edit:{qty:'editTxQty',price:'editTxPrice',ccy:'editTxPriceCcyWrap',units:'editTxUnitWrap',live:()=>editLive(),sum:()=>updateEditSum()},
};
// shape: {hasQty,hasPrice,qtyLbl,priceLbl,unit,unitOptions,onUnit,note,locked}
function drawPair(k,box,shape){
  const p=Object.assign(PAIRS[k],{perUnit:true,hasQty:true,hasPrice:true,qtyLbl:'Quantity',priceLbl:'Price',unit:'',unitOptions:null,onUnit:null,note:'',locked:false,lastQ:0},shape);
  const ro=p.locked?' readonly aria-readonly="true"':'';
  moneyCcy[p.price]=null;delete moneyExact[p.price];
  box.innerHTML=`<div class="form-pair${p.unitOptions?' even':''}">
    <div class="form-row"${p.hasQty?'':' hidden'}><div class="lbl-row"><label class="form-lbl" for="${p.qty}" id="${p.qty}Lbl">${esc(p.qtyLbl)}</label></div><div class="input-ccy-group"><input class="form-input" id="${p.qty}" type="number" min="0" step="any" inputmode="decimal" placeholder="0" oninput="pairQty('${k}')"${ro}/>${p.unitOptions?`<div class="ccy-sel-wrap" id="${p.units}"></div>`:''}</div><p class="form-hint pair-hint" id="${p.qty}Hint"></p></div>
    <div class="form-row"${p.hasPrice?'':' hidden'}><div class="lbl-row"><label class="form-lbl" for="${p.price}" id="${p.price}Lbl">${esc(p.priceLbl)}</label>${p.hasQty&&!p.locked?`<div class="seg-control" role="group" aria-label="Price is"><button type="button" class="seg-btn" onclick="pairMode('${k}',true)">Each</button><button type="button" class="seg-btn" onclick="pairMode('${k}',false)">Total</button></div>`:''}</div><div class="input-ccy-group"><input class="form-input" id="${p.price}" data-price type="number" min="0" step="any" inputmode="decimal" placeholder="0" oninput="pairSync('${k}')"${ro}/><div class="ccy-sel-wrap" id="${p.ccy}"></div></div><p class="form-hint pair-hint" id="${p.price}Hint"></p></div>
  </div><div class="live-row" id="${p.price}Live" hidden></div>`;
  p.box=box;
  if(p.unitOptions)buildInlineSelect(p.units,p.unitOptions.map(u=>({value:u,label:u})),p.unit,v=>{p.unit=v;p.onUnit(v);autoPrice(p);pairSync(k);haptic('tap');},'Unit');
  buildCompactCcySelect(p.ccy,null,v=>pairCcy(k,v));
}
// q, price as typed and total, both in the base currency. NaN where nothing is typed.
function pairRead(p){
  const q=p.hasQty?parseFloat(el(p.qty).value):NaN,price=p.hasPrice?moneyBase(p.price):NaN;
  return {q,price,total:p.hasQty&&p.perUnit&&q>0?price*q:price};
}
// Today's price fills in by itself until the user types one of their own.
const isAuto=inp=>!inp.value||inp.value===inp._auto;
function autoPrice(p){
  const inp=el(p.price),L=p.live(),q=parseFloat(el(p.qty).value);
  if(!p.hasQty||!p.hasPrice||p.locked||!L||!(L.v>0)||!isAuto(inp))return;
  setMoneyField(p.price,q>0?(p.perUnit?L.v:L.v*q):0);inp._auto=inp.value;
}
function pairQty(k){
  const p=PAIRS[k],{q}=pairRead(p);
  if(k==='edit'){
    // In total mode the price each stays, so the total follows the quantity.
    const total=moneyBase(p.price);
    if(!p.perUnit&&total>0&&p.lastQ>0&&q>0)setMoneyField(p.price,total/p.lastQ*q);
    if(q>0)p.lastQ=q;
  }else autoPrice(p);
  pairSync(k);
}
function pairMode(k,perUnit){
  const p=PAIRS[k];if(perUnit===p.perUnit)return;
  const {q,price}=pairRead(p),inp=el(p.price),auto=isAuto(inp);
  p.perUnit=perUnit;
  if(q>0&&price>0){setMoneyField(p.price,perUnit?price/q:price*q);if(auto)inp._auto=inp.value;}
  haptic('tap');pairSync(k);
}
function pairCcy(k,code){
  const p=PAIRS[k],inp=el(p.price);if(!inp)return;const auto=isAuto(inp);
  setMoneyCcy(p.price,code);if(auto)inp._auto=inp.value;
  haptic('tap');pairSync(k);
}
function pairUseLive(k){
  const p=PAIRS[k],L=p.live(),{q}=pairRead(p),inp=el(p.price);if(!L||!(L.v>0))return;
  if(p.hasQty&&!(q>0))p.perUnit=true;
  setMoneyField(p.price,p.perUnit||!p.hasQty?L.v:L.v*q);inp._auto=inp.value;
  haptic('tap');pairSync(k);
}
const perUnitWord=p=>p.unit?' per '+p.unit:' each';
function pairSync(k){
  const p=PAIRS[k],inp=el(p.price);if(!inp)return;
  const {q,price}=pairRead(p),code=moneyCode(p.price),rate=moneyRate(p.price);
  p.box.querySelectorAll('.seg-btn').forEach((b,i)=>{const on=(i===0)===p.perUnit;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
  el(p.price+'Hint').textContent=!p.hasQty||!(q>0&&price>0)?'':p.perUnit?'Total '+fmtFull(price*q*rate,code):fmtFull(price/q*rate,code)+perUnitWord(p);
  el(p.qty+'Hint').textContent=p.note;
  drawLiveRow(k,p,q,price);
  p.sum();
}
function drawLiveRow(k,p,q,price){
  const row=el(p.price+'Live'),L=p.hasPrice&&!p.locked?p.live():null;
  row.hidden=!L;if(!L)return;
  if(!(L.v>0)){row.innerHTML=`<span>${esc(L.msg)}</span>`;return;}
  const each=p.hasQty&&!p.perUnit&&q>0?price/q:price,on=Math.abs(each-L.v)<=L.v*1e-6,past=on&&p.day&&p.day()&&p.day()<todayStr();
  const txt=past?'This is today\u2019s price. Type the one from that day.':(L.live?'Live ':'Last price ')+fmtFull(L.v*moneyRate(p.price),moneyCode(p.price))+(p.hasQty?perUnitWord(p):'');
  row.innerHTML=`<span${L.live&&!past?' class="is-live"':''}>${esc(txt)}</span>`+(on?past?'':`<span class="live-on">${strokeIcon('m5 12.5 4.5 4.5L19 7',14)}In use</span>`:`<button type="button" class="live-use" onclick="pairUseLive('${k}')">Use</button>`);
}
// A holding's price per `unit` in the base currency: the live one, or the last one typed.
function holdingPrice(a,unit){
  const q=nepseQuote(a);if(q&&q.price>0)return {v:nprToBase(q.price),live:true};
  const v=getLivePricePerUnitNPR(a,unit);
  return v>0?{v,live:!!(a.coinId&&livePrices[a.coinId])}:null;
}

// THE LINE ABOVE A SAVE BUTTON: what is recorded, what it comes to, and what it changes.
// facts: [label,value,tone,key]. A narrow add form shows only the key ones.
function drawSum(id,{ico='',name='',what='',total='',tone='',facts=[]}){
  const box=el(id);if(!box)return;
  box.innerHTML=(name?`<div class="fs-id">${ico}<b>${esc(name)}</b></div>`:'')
    +`<div class="fs-line"><span class="fs-what">${esc(what)}</span><b class="fs-total${tone?' '+tone:''}">${esc(total)}</b></div>`
    +(facts.length?`<dl class="fs-facts">${facts.map(([l,v,t,key])=>`<div${key?' class="key"':''}><dt>${esc(l)}</dt><dd${t?` class="${t}"`:''}>${esc(v)}</dd></div>`).join('')}</dl>`:'');
}

// ADD AND EDIT AN ASSET
const TYPE_SUB={crypto:'Coins',stock:'Shares',commodity:'Gold, silver',liquidity:'Bank, cash',property:'House, land',other:'Anything else'};
// `label` is what is stored on the account.
const LIQ_TYPES=[
  {id:'savings',label:'Savings Account',name:'Savings'},{id:'current',label:'Current Account',name:'Current'},
  {id:'fd',label:'Fixed Deposit (FD)',name:'Fixed deposit'},{id:'cash',label:'Cash in Hand',name:'Cash'},
  {id:'digital',label:'Digital Wallet',name:'Wallet'},{id:'other',label:'Other',name:'Other'}];
function liqTypeOf(label){
  const s=String(label||'').toLowerCase();
  return s?/fixed|\bfd\b/.test(s)?'fd':/saving/.test(s)?'savings':/current/.test(s)?'current':/cash/.test(s)?'cash':/wallet|digital/.test(s)?'digital':'other':'savings';
}
let assetPayChoice=null,selectedCoinSym=null,assetFixed=null;
const commodityNow=()=>COMMODITIES.find(c=>c.id===selectedCommodityId)||COMMODITIES[0];
const isEditing=()=>editingAssetId?byId(editingAssetId):null;
// With entries behind it, quantity and cost are read-only: the replay owns them.
// Without any, what is typed becomes the opening entry.
function ledgerOwnsNumbers(a){return !!(a&&a.category!=='liquidity'&&txsForAsset(a).some(t=>!t.transfer));}

function renderAssetTypeRow(open){
  const editing=!!editingAssetId,now=el('assetTypeNow'),row=el('assetTypeRow'),had=row.contains(document.activeElement);
  // Editing rarely changes the type, so the tiles wait behind one button.
  row.hidden=editing&&!open;now.hidden=!row.hidden;
  const t=ASSET_TYPES.find(x=>x.id===selectedAssetType);
  if(editing)now.innerHTML=`<span class="ico" style="--c:var(--c-${t.id})">${t.svg}</span><span>${esc(t.label)}</span><button type="button" class="link-btn" onclick="renderAssetTypeRow(true)">Change type</button>`;
  row.innerHTML=ASSET_TYPES.map(x=>`<button type="button" class="type-tile" style="--c:var(--c-${x.id})" aria-pressed="${x.id===selectedAssetType}" onclick="setAssetType('${jsAttr(x.id)}')">${x.svg}<b>${esc(x.label)}</b><span>${esc(TYPE_SUB[x.id])}</span></button>`).join('');
  if(had)row.querySelector('[aria-pressed=true]').focus();
}
function setAssetType(t){
  if(t===selectedAssetType)return;
  selectedAssetType=t;state.settings.lastAssetType=t;saveState();haptic('tap');
  clearAssetPick();syncAssetForm(true);
}
function clearAssetPick(){
  selectedCoinId=selectedCoinName=selectedCoinImage=selectedCoinSym=selectedStockSym=selectedStockName=null;selectedStockUs=null;assetFixed=null;
  ['cryptoSearch','stockSearch','assetName','assetNotes','liquidityName','liquidityValue','liquidityInterest','liquidityMaturity','liquidityNotes'].forEach(id=>{el(id).value='';});
  ['cryptoSuggestions','stockSuggestions','assetNameSuggest','liquidityNameSuggest'].forEach(id=>hideSuggestions(el(id)));
  clearFieldErrors(el('addAssetModal'));clearTimeout(searchTimeout);el('cryptoSpinner').classList.remove('visible');
}
// Show the fields this type needs. `fresh` also redraws the quantity and price pair.
function syncAssetForm(fresh){
  const t=selectedAssetType,a=isEditing(),show=(id,on)=>{el(id).hidden=!on;};
  renderAssetTypeRow();
  show('cryptoSearchRow',t==='crypto');show('stockRow',t==='stock');show('commodityRow',t==='commodity');show('propertyIconRow',t==='property');
  show('assetNameRow',t==='property'||t==='other');show('liquidityFields',t==='liquidity');show('assetMoneyFields',t!=='liquidity');
  el('assetName').placeholder=t==='property'?'Land in Lalitpur':'Car, watch, furniture';
  if(t==='stock')ensureNepsePrices();
  if(t==='commodity')renderChoices('commodityChoices',COMMODITIES.map(c=>[c.id,titleWord(c.label)]),selectedCommodityId||'gold','setCommodity');
  if(t==='property')renderPropertyTypeRow();
  if(t==='liquidity')syncLiquidityFields();
  if(fresh&&t!=='liquidity')drawAssetPair(a);
  if(fresh&&t==='liquidity')bindMoneyCcy('liquidityValue','liqValueCcyWrap',updateAssetSum);
  drawCoinMark();syncAssetPay();
  if(t==='liquidity')updateAssetSum();else pairSync('asset');
}
function drawAssetPair(a){
  const t=selectedAssetType,comm=commodityNow(),lock=ledgerOwnsNumbers(a)&&a.category===t;
  if(t==='commodity'&&!comm.unitOptions.includes(selectedCommodityUnit))selectedCommodityUnit=comm.defaultUnit;
  el('assetLedgerLock').hidden=!lock;
  drawPair('asset',el('assetPair'),{
    hasQty:t!=='property',locked:lock,
    qtyLbl:t==='stock'?'Shares':'Quantity',priceLbl:lock?'Total cost':t==='property'?'Price paid':'Price',
    unit:t==='commodity'?selectedCommodityUnit:'',unitOptions:t==='commodity'?comm.unitOptions:null,onUnit:setCommodityUnit});
}
function setCommodity(id){
  const {q,price}=pairRead(PAIRS.asset),keep=q>0&&!isAuto(el('assetBuyPrice'))?price:0;
  selectedCommodityId=id;state.settings.lastCommodityId=id;saveState();haptic('tap');
  syncAssetForm(true);
  if(q>0)el('assetQty').value=q;
  if(keep)setMoneyField('assetBuyPrice',keep);else autoPrice(PAIRS.asset);
  pairSync('asset');
}
function setCommodityUnit(u){
  const was=selectedCommodityUnit,f=convertUnit(1,was,u);
  selectedCommodityUnit=u;state.settings.lastCommodityUnit=u;saveState();
  // While editing, the same amount of metal is shown in the new unit.
  if(editingAssetId&&f!==1){
    const p=PAIRS.asset,{q,price}=pairRead(p);
    if(q>0)el('assetQty').value=+(q*f).toFixed(10);
    if(price>0&&p.perUnit)setMoneyField('assetBuyPrice',price/f);
  }
}
function renderPropertyTypeRow(){renderChoices('propertyTypeRow',PROPERTY_TYPES.map(t=>[t.id,t.label,t.icon]),selectedPropertyType,'setPropertyType');}
function setPropertyType(id){selectedPropertyType=id;haptic('tap');renderPropertyTypeRow();updateAssetSum();}
function setLiquidityType(id){selectedLiquidityType=id;state.settings.lastLiquidityType=id;saveState();haptic('tap');syncLiquidityFields();updateAssetSum();}
// Cash and wallets earn nothing; only a fixed deposit matures.
function syncLiquidityFields(){
  const t=selectedLiquidityType||'savings',earns=t!=='cash'&&t!=='digital',matures=t==='fd';
  renderChoices('liquidityTypeRow',LIQ_TYPES.map(x=>[x.id,x.name]),t,'setLiquidityType');
  el('liquidityInterestRow').hidden=!earns;el('liquidityMaturityRow').hidden=!matures;
  if(!earns)el('liquidityInterest').value='';
  if(!matures)el('liquidityMaturity').value='';
}
// Adding a holding can be paid from a cash account or a held stablecoin.
function syncAssetPay(){
  const forAsset={id:null,category:selectedAssetType},opts=editingAssetId||selectedAssetType==='liquidity'?[]:cashOptions('buy',forAsset);
  el('assetPayRow').hidden=opts.length<2;
  if(opts.length<2){assetPayChoice=CASH_NONE;return;}
  const has=v=>opts.some(o=>o.value===v);
  if(!has(assetPayChoice))assetPayChoice=defaultCashChoice('buy',forAsset);
  if(!has(assetPayChoice))assetPayChoice=CASH_NONE;
  buildCustomSelect('assetPayWrap',opts,assetPayChoice,v=>{assetPayChoice=v;state.settings.lastBuySrc=v;saveState();clearFieldErrors(el('addAssetModal'));updateAssetSum();});
}
// Today's price of what is picked, per chosen unit, in the base currency.
function assetLive(){
  const t=selectedAssetType;let v=null;
  if(t==='crypto'){if(!selectedCoinId)return null;const lp=livePrices[selectedCoinId];v=lp?usdToBase(lp.usd):null;}
  else if(t==='commodity'){
    const c=commodityNow();if(!c.coinGeckoId)return {msg:'No live price for this one. Type what you paid.'};
    if(livePrices[c.coinGeckoId])v=getLivePricePerUnitNPR({category:t,coinId:c.coinGeckoId},selectedCommodityUnit);
  }else if(t==='stock'&&selectedStockUs){
    const lp=livePrices['us.'+selectedStockUs];v=lp?usdToBase(lp.usd):null;
  }else if(t==='stock'){
    const q=nepsePrices[String(selectedStockSym||'').toUpperCase()];
    if(q)v=q.price>0?nprToBase(q.price):null;
    else return selectedStockSym&&Object.keys(nepsePrices).length?{msg:'Pick it from the list for a live price, or set the price yourself.'}:null;
  }
  return v>0?{v,live:true}:null;
}

// WHAT IS IT: coin, share or name
let searchTimeout=null,_nepseAsked=false;
function drawCoinMark(){
  el('cryptoMark').innerHTML=!selectedCoinId?svgIcon('search',18):selectedCoinImage?`<img src="${esc(selectedCoinImage)}" alt="" onerror="this.outerHTML=svgIcon('coins',18)"/>`:svgIcon('coins',18);
}
function onCryptoSearch(){
  clearTimeout(searchTimeout);
  const inp=el('cryptoSearch'),box=el('cryptoSuggestions'),spin=el('cryptoSpinner'),q=inp.value.trim(),lq=q.toLowerCase();
  // Text that no longer names the picked coin unpicks it.
  if(selectedCoinId&&q!==selectedCoinName){selectedCoinId=selectedCoinName=selectedCoinImage=selectedCoinSym=null;drawCoinMark();pairSync('asset');}
  spin.classList.toggle('visible',!!q);
  if(!q){hideSuggestions(box);return;}
  const held=heldRows('crypto').filter(r=>[r.name,r.asset.ticker].some(x=>String(x||'').toLowerCase().includes(lq)));
  const pick=r=>r.asset?adoptAsset(r.asset):selectCoin(r.coin.id,r.name,r.sub,r.img);
  showSuggestions(box,inp,held,pick,true);
  searchTimeout=setTimeout(async()=>{
    const res=await searchCryptoWithImages(q);if(inp.value.trim()!==q)return;
    spin.classList.remove('visible');
    const mine=new Set(held.map(r=>r.asset.coinId));
    const rows=held.concat(res.filter(c=>!mine.has(c.id)).map(c=>({name:c.name||'',sub:(c.symbol||'').toUpperCase(),img:c.image,icon:'coins',coin:c})));
    if(rows.length)showSuggestions(box,inp,rows,pick,true);
    else hideSuggestions(box);
  },350);
}
async function selectCoin(id,name,sym,img){
  selectedCoinId=id;selectedCoinName=name;selectedCoinSym=sym||null;selectedCoinImage=proxyImg(img);
  el('cryptoSearch').value=name;hideSuggestions(el('cryptoSuggestions'));clearFieldErrors(el('addAssetModal'));
  drawCoinMark();pairSync('asset');
  if(!livePrices[id])await fetchCoinPrice(id);
  if(selectedCoinId===id){autoPrice(PAIRS.asset);pairSync('asset');}
}
// The NEPSE list loads the first time the share form is used.
function ensureNepsePrices(){
  if(_nepseAsked||_nepseOff||Object.keys(nepsePrices).length)return;
  _nepseAsked=true;
  fetchNepse(true).then(()=>{if(el('stockSearch').value.trim()&&Object.keys(nepsePrices).length)onStockSearch();});
}
function nepseKnows(sym){const k=String(sym||'').trim().toUpperCase();return !!(k&&nepsePrices[k]);}
function onStockSearch(){
  ensureNepsePrices();
  const inp=el('stockSearch'),box=el('stockSuggestions'),raw=inp.value.trim(),q=raw.toLowerCase(),a=isEditing(),known=nepseKnows(raw);
  // Text that no longer names the picked US share unpicks it.
  if(raw!==selectedStockName)selectedStockUs=null;
  selectedStockName=raw||null;
  // A symbol the exchange quotes counts as picked. Retyping the name of a holding keeps its symbol.
  selectedStockSym=selectedStockUs||(known?raw.toUpperCase():a&&a.ticker&&a.ticker!==a.name&&!usSym(a.coinId)?a.ticker:raw||null);
  autoPrice(PAIRS.asset);pairSync('asset');
  // Symbol first: people type NABIL, not Nabil Bank Limited.
  const rank=(sy,nm)=>sy===q?0:nm===q?1:sy.startsWith(q)?2:nm.startsWith(q)?3:sy.includes(q)||nm.includes(q)?4:-1;
  const listed=q?Object.keys(nepsePrices).map(sym=>({sym,x:nepsePrices[sym]})).map(o=>({...o,r:rank(o.sym.toLowerCase(),(o.x.name||'').toLowerCase())})).filter(o=>o.r>=0).sort((m,n)=>m.r-n.r).slice(0,6):[];
  const rows=listed.length?listed.map(o=>({name:o.x.name||o.sym,sub:o.sym+(byTicker(o.sym)?', you hold '+qtyWithUnit(byTicker(o.sym)):''),icon:'chartline',right:fmt(nprToBase(o.x.price)),sym:o.sym})):q?rankByName(heldRows('stock'),q):[];
  const pick=r=>r.asset?(inp.value=r.name,adoptAsset(r.asset)):r.us?pickUsStock(r.us,r.name):pickNepseStock(r.sym,r.name);
  showSuggestions(box,inp,rows,pick,!!listed.length);
  // Shares listed in the US, below.
  clearTimeout(searchTimeout);
  if(!q||selectedStockUs)return;
  searchTimeout=setTimeout(async()=>{
    const found=await searchUsShares(raw),on=document.activeElement;
    if(inp.value.trim()!==raw||on!==inp&&on.tagName==='INPUT')return;
    const held=new Set(rows.filter(r=>r.asset).map(r=>usSym(r.asset.coinId)));
    const us=found.filter(s=>!held.has(s.symbol)).map(s=>{
      keepUsQuote(s.symbol,s);const mine=byTicker(s.symbol);
      return {name:s.name,sub:s.symbol+(s.fund?', US fund':', US')+(mine?', you hold '+qtyWithUnit(mine):''),icon:'chartline',right:s.usd>0?fmt(usdToBase(s.usd)):'',us:s.symbol};
    });
    if(us.length)showSuggestions(box,inp,rows.slice(0,4).concat(us),pick,rows.length>0&&!!listed.length);
  },300);
}
const byTicker=sym=>state.assets.find(a=>a.category==='stock'&&a.id!==editingAssetId&&String(a.ticker||a.name).toUpperCase()===sym);
function pickNepseStock(sym,name){
  selectedStockSym=sym;selectedStockName=name;selectedStockUs=null;
  el('stockSearch').value=name;hideSuggestions(el('stockSuggestions'));clearFieldErrors(el('addAssetModal'));
  autoPrice(PAIRS.asset);pairSync('asset');
}
function pickUsStock(sym,name){
  selectedStockSym=selectedStockUs=sym;selectedStockName=name;
  el('stockSearch').value=name;hideSuggestions(el('stockSuggestions'));clearFieldErrors(el('addAssetModal'));
  autoPrice(PAIRS.asset);pairSync('asset');
  fetchCoinPrice('us.'+sym).then(()=>{if(selectedStockUs===sym){autoPrice(PAIRS.asset);pairSync('asset');}});
}
// Property and 'other' share one name field.
function onAssetNameInput(){nameSuggestions(el('assetNameSuggest'),el('assetName'),heldRows(selectedAssetType),r=>adoptAsset(r.asset));updateAssetSum();}
function onLiquidityNameInput(){nameSuggestions(el('liquidityNameSuggest'),el('liquidityName'),heldRows('liquidity'),r=>adoptAsset(r.asset));updateAssetSum();}
// Picking a holding fills the form as that holding, so saving adds to it.
function adoptAsset(a){
  if(!a)return;
  const t=a.category;
  if(selectedAssetType!==t)setAssetType(t);
  if(t==='crypto'){selectedCoinId=a.coinId||null;selectedCoinName=a.name;selectedCoinSym=a.ticker||null;selectedCoinImage=a.coinImage||null;el('cryptoSearch').value=a.name;}
  else if(t==='stock'){selectedStockSym=a.ticker||a.name;selectedStockName=a.name;selectedStockUs=usSym(a.coinId);el('stockSearch').value=a.name;}
  else if(t==='liquidity'){
    selectedLiquidityType=state.settings.lastLiquidityType=liqTypeOf(a.liquidityType);
    el('liquidityName').value=a.name;el('liquidityInterest').value=a.interest||'';el('liquidityMaturity').value=a.maturity||'';
  }else{if(t==='property')selectedPropertyType=a.propertyType||'house';el('assetName').value=a.name;}
  saveState();clearFieldErrors(el('addAssetModal'));syncAssetForm();
  if(t!=='liquidity'){autoPrice(PAIRS.asset);pairSync('asset');}
  announce('Adding to '+shortName(a));
}

// OPEN
function openAssetForm(a){
  editingAssetId=a?a.id:null;assetPayChoice=null;
  const st=state.settings;
  selectedAssetType=a?a.category:st.lastAssetType||'crypto';
  selectedCommodityId=(a?a.commodityId:st.lastCommodityId)||'gold';
  selectedCommodityUnit=(a?a.unit:st.lastCommodityUnit)||commodityNow().defaultUnit;
  selectedLiquidityType=a?liqTypeOf(a.liquidityType):st.lastLiquidityType||'savings';
  selectedPropertyType=a&&a.propertyType||'house';
  clearAssetPick();resetMoneyCcy(['liquidityValue']);
  el('addAssetTitle').textContent=a?'Edit asset':'Add asset';
  el('saveAssetBtn').textContent=a?'Save changes':'Add asset';
  el('deleteAssetBtn').hidden=!a;
  el('assetDate').value=a?a.date||'':todayStr();
}
function showAssetForm(){el('addAssetModal').querySelector('.modal-body').scrollTop=0;if(!el('addAssetModal').classList.contains('open'))openModal('addAssetModal');}
function openAddAsset(){
  openAssetForm(null);syncAssetForm(true);showAssetForm();
  // Folio fills the fields right after this call.
  setTimeout(updateAssetSum,0);
}
function openEditAsset(id){
  const a=byId(id);if(!a)return;
  openAssetForm(a);
  if(a.category==='crypto'){selectedCoinId=a.coinId||null;selectedCoinName=a.name;selectedCoinSym=a.ticker||null;selectedCoinImage=a.coinImage||null;el('cryptoSearch').value=a.name;}
  if(a.category==='stock'){selectedStockSym=a.ticker||null;selectedStockName=a.name;selectedStockUs=usSym(a.coinId);el('stockSearch').value=a.name;}
  el('assetName').value=a.name;el('assetNotes').value=a.notes||'';
  syncAssetForm(true);
  if(a.category==='liquidity'){
    // The balance people see includes the interest so far; saving works out what changed.
    assetShown=num(a.value)+calcLiquidityAccrued(a);
    el('liquidityName').value=a.name;setMoneyField('liquidityValue',assetShown);if(!(assetShown>0))el('liquidityValue').value='0';el('liquidityInterest').value=a.interest||'';el('liquidityMaturity').value=a.maturity||'';el('liquidityNotes').value=a.notes||'';
  }else{
    // Locked figures and one-off things read as a total; the rest as a price each.
    const p=PAIRS.asset,total=p.locked||!p.hasQty||a.category==='crypto'||a.category==='commodity';
    el('assetQty').value=a.qty||'';p.perUnit=!total;
    setMoneyField('assetBuyPrice',num(a.buyPrice)*(total?a.qty||1:1));
  }
  assetFixed=a.currentPrice||null;
  if(a.category==='liquidity')updateAssetSum();else pairSync('asset');
  showAssetForm();
}

// READ, SUM UP, SAVE
let assetShown=0;
// The form as an asset, with the first thing wrong in `err`. The summary and the save both use it.
function readAssetForm(){
  const t=selectedAssetType,txt=id=>el(id).value.trim(),prev=isEditing();
  const f={type:t,name:'',ticker:null,coinId:null,coinImage:null,commodityId:null,unit:null,isNepse:false,propertyType:null,liquidityType:null,value:null,qty:null,buyPrice:null,cost:0,err:null};
  const bad=(id,msg)=>{f.err=f.err||{id,msg};},neg=id=>parseFloat(el(id).value)<0;
  if(t==='liquidity'){
    f.name=txt('liquidityName');f.value=moneyBase('liquidityValue')||(prev?0:null);
    f.liquidityType=prev&&prev.category===t&&liqTypeOf(prev.liquidityType)===selectedLiquidityType&&prev.liquidityType||(LIQ_TYPES.find(x=>x.id===selectedLiquidityType)||LIQ_TYPES[0]).label;
    if(!f.name)bad('liquidityName','Give the account a name');
    const typed=Math.round(parseFloat(el('liquidityValue').value)*100);
    if(!(typed>0||prev&&typed===0))bad('liquidityValue',neg('liquidityValue')?'The balance cannot be below zero':'Enter the balance');
    if(neg('liquidityInterest'))bad('liquidityInterest','Interest cannot be below zero');
    return f;
  }
  const p=PAIRS.asset,{q,price,total}=pairRead(p),needPrice=t==='crypto';
  if(t==='crypto'){
    f.name=selectedCoinName||'';f.coinId=selectedCoinId;f.coinImage=selectedCoinImage;f.ticker=selectedCoinSym;
    if(!f.coinId)bad('cryptoSearch','Pick a coin from the list');
  }else if(t==='commodity'){const c=commodityNow();f.name=prev&&prev.category===t&&prev.commodityId===c.id?prev.name:c.label;f.commodityId=c.id;f.unit=selectedCommodityUnit;f.coinId=c.coinGeckoId||null;}
  else if(t==='stock'){
    f.name=selectedStockName||txt('stockSearch');f.ticker=selectedStockSym||f.name;
    // With the feed down, trust what the holding said before.
    if(selectedStockUs)f.coinId='us.'+selectedStockUs;
    else f.isNepse=nepseKnows(f.ticker)||nepseKnows(f.name)||(!Object.keys(nepsePrices).length&&!!(prev&&prev.isNepse));
    if(!f.name)bad('stockSearch','Type a company or its symbol');
  }else{
    f.name=txt('assetName');if(t==='property')f.propertyType=selectedPropertyType;
    if(!f.name)bad('assetName',t==='property'?'Give the property a name':'Give it a name');
  }
  if(prev&&prev.category===t&&(p.locked||t==='property')){
    // The entries own these figures; a sold holding stays sold.
    const k=f.unit&&prev.unit&&f.unit!==prev.unit?convertUnit(1,prev.unit,f.unit):1;
    f.qty=prev.qty==null?null:prev.qty*k;
    if(p.locked){f.buyPrice=num(prev.buyPrice)/k;f.cost=f.buyPrice*assetUnits(f);return f;}
  }else if(p.hasQty){
    f.qty=q||(t==='other'&&!neg('assetQty')?1:null);
    if(neg('assetQty'))bad('assetQty','Use a number above zero');
    else if(!f.qty)bad('assetQty',t==='stock'?'How many shares?':'How many?');
  }
  if(neg('assetBuyPrice'))bad('assetBuyPrice','Use a number above zero');
  else if(!price&&needPrice)bad('assetBuyPrice','Enter the price you paid');
  if(price>0){f.cost=total;f.buyPrice=total/(f.qty||1);}
  return f;
}
// Adding something already held adds to it instead of making a second one.
function findHolding(f){
  const same=(x,y)=>String(x||'').trim().toLowerCase()===String(y||'').trim().toLowerCase();
  return state.assets.find(a=>a.category===f.type&&(f.type==='crypto'?!!f.coinId&&a.coinId===f.coinId:f.type==='commodity'?a.commodityId===f.commodityId
    :f.type==='stock'?same(a.ticker||a.name,f.ticker||f.name)&&!(f.coinId?a.isNepse:f.isNepse&&a.coinId):!!f.name&&same(a.name,f.name)))||null;
}
function qtyWords(q,unit){return +(+q).toPrecision(12)+(unit?' '+unit:'');}
function assetUnitWord(f){return f.type==='crypto'?f.ticker||'':f.type==='stock'?(f.ticker&&f.ticker.length<=8?f.ticker:'shares'):f.unit||'';}
function updateAssetSum(){
  const f=readAssetForm(),a=isEditing(),t=ASSET_TYPES.find(x=>x.id===f.type),facts=[];
  const ico=a?assetIcon({...a,category:f.type}):f.coinImage?`<span class="ico"><img src="${esc(f.coinImage)}" alt=""/></span>`:`<span class="ico" style="--c:var(--c-${f.type})">${t.svg}</span>`;
  const out={ico,name:f.name||(f.type==='liquidity'?'New account':t.label),facts};
  if(f.type==='liquidity')sumAccount(f,a,out);
  else if(a&&PAIRS.asset.locked)Object.assign(out,{what:'Worth today',total:fmt(getAssetCurrentValue(a))},{facts:[['Holding',qtyWithUnit(a)||'One',''],['Cost',fmt(assetCost(a)),'']]});
  else sumPurchase(f,out);
  drawSum('assetSum',out);
}
function sumAccount(f,a,out){
  const v=f.value||0,old=a?assetShown:0,held=a?null:findHolding(f),diff=v-old;
  out.what=a?'Balance':'Going in';out.total=fmt(v);
  if(a&&v>0&&Math.abs(diff)>=.005)out.facts.push([diff>0?'Goes up by':'Goes down by',fmt(Math.abs(diff)),'','key'],['Saved as','A balance correction','']);
  if(held)out.facts.push([shortName(held)+' will have',fmt((held.value||0)+calcLiquidityAccrued(held)+v),'','key']);
  const rate=parseFloat(el('liquidityInterest').value);
  if(rate>0&&v>0)out.facts.push(['Earns in a year, about',fmt(v*(Math.pow(1+rate/36500,365)-1)),'',held||(a&&Math.abs(diff)>=.005)?'':'key']);
  const ends=el('liquidityMaturity').value;if(ends)out.facts.push(['Matures on',formatDate(parseDay(ends)),'']);
}
function sumPurchase(f,out){
  const unit=assetUnitWord(f),held=editingAssetId?null:findHolding(f),pay=byId(assetPayChoice);
  out.what=f.qty>0?qtyWords(f.qty,unit)+(f.cost>0?' at '+fmt(f.buyPrice):''):f.cost>0?'Price paid':'Total';
  out.total=f.cost>0?fmt(f.cost):f.qty>0?'No price':fmt(0);
  if(f.cost>0||f.qty>0){
    if(held&&!assetNoQty(held)&&f.qty>0){
      const u=held.unit||f.unit,q=f.unit&&u!==f.unit?convertUnit(f.qty,f.unit,u):f.qty,n=num(held.qty)+q;
      out.facts.push(['You will hold',qtyWithUnit(held,n),'','key'],['Average cost',fmt((num(held.buyPrice)*num(held.qty)+f.cost)/n),'']);
    }else if(held)out.facts.push(['Adds to',shortName(held),'','key'],['Cost so far',fmt(assetCost(held)+f.cost),'']);
    if(pay)out.facts.push(accountAfter(pay,-f.cost,'key'));
  }
  const day=el('assetDate').value;if(day&&day!==todayStr())out.facts.push(['Bought on',formatDate(parseDay(day)),'']);
  el('assetPayHint').textContent=cashHint('buy',assetPayChoice,f.cost);
}
function saveAsset(){
  const f=readAssetForm();if(f.err)return fieldError(f.err.id,f.err.msg);
  const prev=isEditing(),liq=f.type==='liquidity',rate=liq&&el('liquidityInterest').value||null;
  const icons={stock:'chartline',liquidity:'banknote',other:'box',property:(PROPERTY_TYPES.find(p=>p.id===f.propertyType)||{}).icon||'home'};
  const sameType=prev&&prev.category===f.type,sameKind=sameType&&(prev.propertyType||null)===f.propertyType;
  const asset={id:editingAssetId||uid(),category:f.type,name:f.name,ticker:f.ticker,coinId:f.coinId,coinImage:f.coinImage,commodityId:f.commodityId,unit:f.unit,isNepse:f.isNepse,
    propertyType:f.propertyType,liquidityType:f.liquidityType,icon:sameKind&&prev.icon||icons[f.type]||'coins',qty:f.qty,buyPrice:f.buyPrice,
    // Nothing to fetch: today's price starts at the price paid.
    currentPrice:liq?null:sameType&&assetFixed||quotedNow(f)||(!f.coinId&&f.buyPrice>0?f.buyPrice:null),
    value:f.value,interest:rate,interestSince:rate?prev&&prev.interestSince||todayStr():null,maturity:liq&&el('liquidityMaturity').value||null,
    date:liq?null:el('assetDate').value||null,notes:el(liq?'liquidityNotes':'assetNotes').value.trim()||null};
  if(prev)return saveEditedAsset(prev,asset);
  // The account paying must cover it; checked before anything is written.
  const pay=!liq&&assetPayChoice!==CASH_NONE?byId(assetPayChoice):null,no=pay&&cashRefusal(pay,f.cost);
  if(no)return fieldError('assetPayWrap',no);
  const held=findHolding(f),tx=held?addToHolding(held,asset,f):addNewAsset(asset,f);
  // A share typed by hand before gets its live price now.
  if(held&&f.type==='stock'&&f.coinId&&!held.coinId)held.coinId=f.coinId;
  state.transactions.push(tx);
  if(pay&&f.cost>0){tx.linkId=uid();applyCashLegBalance(pay,f.cost,'out');pushCashLeg(pay,f.cost,'out',tx.date,tx.linkId,'Paid for '+tx.name);}
  trackPnLHistory();saveState();closeModal('addAssetModal');renderAll();haptic('success');
  toast(held?'Added to '+shortName(held):shortName(asset)+' added','success');
}
function quotedNow(f){const q=f.type==='stock'&&f.isNepse&&nepsePrices[String(f.ticker).toUpperCase()];return q&&q.price>0?nprToBase(q.price):null;}
function addNewAsset(asset,f){
  state.assets.push(asset);
  return {id:uid(),assetId:asset.id,name:asset.name,category:asset.category,icon:asset.icon,coinImage:asset.coinImage,amount:f.type==='liquidity'?f.value:f.cost,
    qty:assetNoQty(asset)?null:f.qty,txType:'buy',notes:asset.notes,date:asset.date||new Date().toISOString()};
}
function addToHolding(held,asset,f){
  const base={id:uid(),assetId:held.id,name:held.name,category:held.category,icon:held.icon,coinImage:held.coinImage,txType:'buy',notes:asset.notes};
  if(f.type==='liquidity'){
    creditInterest(held);held.value=(held.value||0)+(f.value||0);
    if(asset.interest){held.interest=asset.interest;if(!held.interestSince)held.interestSince=todayStr();}
    if(asset.maturity)held.maturity=asset.maturity;
    if(asset.notes)held.notes=asset.notes;
    return {...base,amount:f.value||0,qty:null,date:new Date().toISOString()};
  }
  if(assetNoQty(held)){addToWhole(held,f.cost);if(asset.notes)held.notes=asset.notes;return {...base,amount:f.cost,qty:null,perUnit:null,date:asset.date||new Date().toISOString()};}
  oneUnit(held);
  // Weighted average, in the unit the holding already uses.
  const other=f.unit&&held.unit&&f.unit!==held.unit,q=(other?convertUnit(f.qty||0,f.unit,held.unit):f.qty)||0;
  const price=other&&q?f.cost/q:f.buyPrice,addCost=(price||0)*q,oldQty=held.qty||0,n=oldQty+q;
  held.buyPrice=n>0?(oldQty*(held.buyPrice||0)+addCost)/n:held.buyPrice;held.qty=n;
  if(asset.currentPrice!=null)held.currentPrice=asset.currentPrice;
  if(asset.ticker&&!held.ticker&&f.type==='crypto')held.ticker=asset.ticker;
  if(f.type==='other'&&asset.notes)held.notes=asset.notes;
  return {...base,amount:addCost,qty:q,enteredQty:other?f.qty:undefined,enteredUnit:other?f.unit:undefined,perUnit:q?addCost/q:null,date:asset.date||new Date().toISOString()};
}
// More money into a one-off thing raises its cost. Its value follows, unless someone valued it: then it rises by as much.
function addToWhole(a,total){
  const cost=num(a.buyPrice)*assetUnits(a),valued=a.qty!==0&&a.currentPrice!=null&&Math.abs(a.currentPrice-cost)>=.01;
  a.buyPrice=cost+total;a.currentPrice=valued?a.currentPrice+total:null;if(a.qty!=null)a.qty=1;
}
// An older "Other" holding saved without a quantity is one of it.
function oneUnit(a){
  if(a.category!=='other'||a.qty!=null)return;
  a.qty=1;const t=ledgerTxs(a).find(x=>x.txType==='buy'&&x.qty==null);
  if(t){t.qty=1;t.perUnit=t.amount;}
}
function saveEditedAsset(prev,asset){
  const liq=asset.category==='liquidity';let note='Changes saved';
  // Keep interest earned; a new balance or rate starts accruing afresh.
  const kept=liq&&Math.abs(num(asset.value)-assetShown)<.005,had=liq?num(prev.value)+calcLiquidityAccrued(prev):0;
  if(liq){
    if(prev.interestEarned)asset.interestEarned=prev.interestEarned;
    if(kept&&String(prev.interest||'')===String(asset.interest||''))asset.value=num(prev.value);
    else{
      const acc=calcLiquidityAccrued(prev);if(acc>0)asset.interestEarned=(prev.interestEarned||0)+acc;
      if(kept)asset.value=had;if(asset.interest)asset.interestSince=new Date().toISOString();
    }
  }
  // Entries carry a copy of the name; match them by the old identity before it changes.
  const mine=txsForAsset(prev);
  state.assets[state.assets.findIndex(a=>a.id===prev.id)]=asset;
  mine.forEach(t=>{t.assetId=asset.id;t.name=asset.name;t.category=asset.category;if(asset.icon)t.icon=asset.icon;t.coinImage=asset.coinImage||null;});
  if(liq){
    // A corrected balance is an entry of its own, so the history still adds up.
    const delta=kept?0:+(num(asset.value)-had).toFixed(2);
    if(Math.abs(delta)>=0.005){
      state.transactions.push({id:uid(),assetId:asset.id,name:asset.name,category:'liquidity',icon:asset.icon||'banknote',coinImage:null,txType:delta>0?'buy':'sell',
        qty:null,enteredQty:null,enteredUnit:null,perUnit:null,amount:Math.abs(delta),notes:'Balance correction',date:new Date().toISOString()});
      note=(delta>0?'Balance raised by ':'Balance reduced by ')+fmt(Math.abs(delta))+', recorded';
    }
  }else{
    // Entries that carry their own unit are read through it; the others follow the holding's.
    if(asset.category==='commodity'&&prev.unit&&prev.unit!==asset.unit){
      const f=convertUnit(1,prev.unit,asset.unit);
      if(f)txsForAsset(asset).forEach(t=>{
        if(t.enteredUnit&&t.enteredQty!=null)return;
        if(t.qty!=null)t.qty=+(t.qty*f).toFixed(10);
        if(t.perUnit!=null)t.perUnit=t.perUnit/f;
      });
    }
    // What the entries do not explain becomes the opening one; then they have the last word.
    reconcileLedger(asset);recalcAssetFromTransactions(asset);
  }
  trackPnLHistory();saveState();closeModal('addAssetModal');renderAll();
  if(el('assetDetailModal').classList.contains('open'))openAssetDetail(asset.id);
  haptic('success');toast(note,'success');
}
async function deleteAsset(){
  const a=isEditing();if(!a)return;
  const goals=state.goals.filter(g=>g.linkedAssetId===a.id||(g.linkedAssetIds||[]).includes(a.id));
  const msg='Its entries go with it.'+(goals.length?' It is also unlinked from '+plural(goals.length,'goal')+': '+goals.map(g=>g.name).join(', ')+'.':'');
  if(!await askConfirm({title:'Delete '+shortName(a)+'?',message:msg,confirmText:'Delete'}))return;
  withUndo(shortName(a)+' deleted',['assets','transactions','goals'],()=>{
    const gone=new Set(txsForAsset(a).map(t=>t.id));
    state.assets=state.assets.filter(x=>x.id!==a.id);
    state.transactions=state.transactions.filter(t=>!gone.has(t.id));
    goals.forEach(g=>{if(g.linkedAssetId===a.id)g.linkedAssetId=null;g.linkedAssetIds=(g.linkedAssetIds||[]).filter(x=>x!==a.id);});
    trackPnLHistory();saveState();
  });
  closeModal('addAssetModal');closeModal('assetDetailModal');renderAll();haptic('tap');
}

// ICON PICKER: any form opens it with what is chosen now and what to do with the next one.
const ICON_WORDS={
  home:'House home rent room',building:'Building bank office flat apartment',land:'Land plot roof',car:'Car bike vehicle drive transport',laptop:'Laptop computer phone work',
  piggy:'Savings piggy bank',banknote:'Cash money salary note',wallet:'Wallet purse pay',coins:'Coins change crypto',bitcoin:'Bitcoin crypto',gold:'Star gold favourite',diamond:'Diamond jewellery ring',
  trending:'Growth up shares',chartline:'Pulse shares market health',briefcase:'Briefcase business job work',shield:'Shield insurance safe',target:'Target goal aim',trophy:'Trophy win award',
  graduation:'School study college education fees',heart:'Heart health love family wedding',gift:'Gift present festival dashain',leaf:'Leaf plant food garden',rocket:'Rocket travel trip start',sun:'Sun holiday summer solar',
  zap:'Bolt electricity power bill',box:'Box parcel shopping other',clock:'Clock time later',alert:'Alert warning',search:'Search find',check:'Check done',chevron:'Arrow next'};
const iconName=k=>(ICON_WORDS[k]||titleWord(k)).split(' ')[0];
let _iconPickerPick=null,_iconPickerCur=null;
function openIconPicker(current,onPick,title){
  _iconPickerCur=current||null;_iconPickerPick=typeof onPick==='function'?onPick:null;
  el('iconPickerTitle').textContent=title||'Choose an icon';el('iconPickerSearch').value='';
  renderIconPicker();openModal('iconPickerModal');
}
function renderIconPicker(){
  const q=el('iconPickerSearch').value.trim().toLowerCase(),order=Object.keys(ICON_WORDS);
  const keys=ICON_KEYS.slice().sort((a,b)=>(order.indexOf(a)+1||99)-(order.indexOf(b)+1||99)).filter(k=>!q||(k+' '+(ICON_WORDS[k]||'')).toLowerCase().split(' ').some(w=>w.startsWith(q)));
  el('iconPickerGrid').innerHTML=keys.map(k=>`<button type="button" class="icon-opt" aria-pressed="${k===_iconPickerCur}" onclick="pickIcon('${jsAttr(k)}')">${svgIcon(k,22)}<span>${esc(iconName(k))}</span></button>`).join('');
  el('iconPickerEmpty').hidden=!!keys.length;
}
function pickIcon(k){const fn=_iconPickerPick;_iconPickerCur=k;closeModal('iconPickerModal');haptic('tap');if(fn)fn(k);}
function iconSearchKey(e){
  const first=el('iconPickerGrid').firstElementChild;if(!first)return;
  if(e.key==='Enter'){e.preventDefault();first.click();}
  else if(e.key==='ArrowDown'){e.preventDefault();first.focus();}
}
function iconGridKey(e){
  const all=[...el('iconPickerGrid').children],i=all.indexOf(document.activeElement);if(i<0)return;
  const cols=all.filter(b=>b.offsetTop===all[0].offsetTop).length,step={ArrowRight:1,ArrowLeft:-1,ArrowDown:cols,ArrowUp:-cols}[e.key];
  if(!step)return;
  e.preventDefault();if(i+step<0)el('iconPickerSearch').focus();else if(all[i+step])all[i+step].focus();
}

// CASH ACCOUNTS: where the money of a trade comes from or goes to
const CASH_NONE='__none__';   // money from, or left to, outside the app
const CASH_NEW='__new__';     // make a Cash in Hand account on the spot
function cashAccounts(){return (state.assets||[]).filter(a=>a&&a.category==='liquidity').sort((a,b)=>(b.value||0)-(a.value||0));}
// Crypto trades settle in stablecoins held on the exchange. Matched by id or ticker.
const STABLE_IDS=new Set(['tether','usd-coin','dai','binance-usd','true-usd','first-digital-usd','paypal-usd','usdd','frax','gemini-dollar','ethena-usde']);
const STABLE_SYMS=new Set(['USDT','USDC','DAI','BUSD','TUSD','FDUSD','PYUSD','USDD','FRAX','GUSD','USDE']);
function isStablecoin(a){
  if(!a||a.category!=='crypto')return false;
  return !!a.coinId&&STABLE_IDS.has(String(a.coinId).toLowerCase())||STABLE_SYMS.has(String(a.ticker||a.name||'').trim().toUpperCase());
}
// For crypto trades only, never the coin being traded.
function stableAccounts(forAsset){
  if(!forAsset||forAsset.category!=='crypto')return [];
  return (state.assets||[]).filter(a=>a&&a.id!==forAsset.id&&isStablecoin(a)&&(a.qty||0)>0).sort((a,b)=>(b.qty||0)-(a.qty||0));
}
const coinName=a=>a.ticker||a.name;
function cashOptions(mode,forAsset){
  const opts=cashAccounts().map(a=>({value:a.id,label:a.name+' \u00b7 '+fmt(a.value||0)}));
  stableAccounts(forAsset).forEach(a=>opts.push({value:a.id,label:coinName(a)+' \u00b7 '+(+(a.qty||0).toFixed(4))+' held',sub:fmt(getAssetCurrentValue(a))}));
  if(!opts.length&&mode!=='buy')opts.push({value:CASH_NEW,label:'Cash in Hand (new account)'});
  opts.push({value:CASH_NONE,label:mode==='buy'?'Outside money':mode==='income'?'Not tracked':'Not tracked, I took the money out'});
  return opts;
}
function defaultCashChoice(mode,forAsset){
  const accts=cashAccounts(),stables=stableAccounts(forAsset),saved=mode==='buy'?state.settings.lastBuySrc:state.settings.lastSellDest;
  if(saved&&(saved===CASH_NONE||accts.concat(stables).some(a=>a.id===saved)))return saved;
  if(stables.length)return stables[0].id;
  // Sales land somewhere by default; buys default to outside money.
  return mode==='buy'?CASH_NONE:accts.length?accts[0].id:CASH_NEW;
}
function resolveCashAccount(choice){
  if(choice!==CASH_NEW)return (state.assets||[]).find(x=>x.id===choice&&(x.category==='liquidity'||isStablecoin(x)))||null;
  const a={id:uid(),category:'liquidity',name:'Cash in Hand',ticker:null,coinId:null,coinImage:null,commodityId:null,unit:null,isNepse:false,propertyType:null,
    liquidityType:'Cash in Hand',icon:'wallet',qty:null,buyPrice:null,currentPrice:null,value:0,interest:null,maturity:null,date:null,notes:'Created to hold sale proceeds'};
  state.assets.push(a);return a;
}
// A trade's cash leg, marked `transfer` so trade totals do not count it twice.
function pushCashLeg(acct,amount,dir,date,linkId,note){
  const leg={id:uid(),assetId:acct.id,name:acct.name,txType:dir==='in'?'buy':'sell',amount,transfer:true,linkId,notes:note,date};
  if(!isStablecoin(acct)){state.transactions.push({...leg,category:'liquidity',icon:acct.icon||'wallet',qty:1,enteredQty:1,perUnit:amount});return 0;}
  // A stablecoin leg is a quantity; the replay derives the holding from it.
  const per=getAssetCurrentPrice(acct)||0,units=per>0?+(amount/per).toFixed(8):0;if(!units)return 0;
  reconcileLedger(acct);
  state.transactions.push({...leg,category:'crypto',icon:acct.icon||'coins',coinImage:acct.coinImage||null,qty:units,enteredQty:units,perUnit:per});
  recalcAssetFromTransactions(acct);
  return units;
}
// Bank balances live in `value`; stablecoins in the quantity pushCashLeg wrote.
function applyCashLegBalance(acct,amount,dir){
  if(!acct||isStablecoin(acct))return;
  creditInterest(acct);acct.value=(acct.value||0)+(dir==='in'?1:-1)*amount;
}
function cashLegBlocked(acct){return acct&&isStablecoin(acct)&&!((getAssetCurrentPrice(acct)||0)>0)?'No price for '+coinName(acct)+' right now, so it cannot hold this yet':null;}
const cashHeld=a=>isStablecoin(a)?getAssetCurrentValue(a):a.value||0;
// Why this account cannot pay `cost`, or null.
function cashRefusal(acct,cost){return cashHeld(acct)+1e-9<cost?coinName(acct)+' only has '+fmt(cashHeld(acct)):cashLegBlocked(acct);}
// A summary fact: the account once this has gone through.
function accountAfter(acct,change,key){
  const after=cashHeld(acct)+change,who=isStablecoin(acct)?coinName(acct):shortName(acct);
  return after<-1e-9?[who+' is short by',fmt(-after),'red','key']:[who+' will have',fmt(after),'',key];
}
function cashHint(mode,choice,amount){
  if(choice===CASH_NEW)return 'A Cash in Hand account is made to hold this.';
  if(choice===CASH_NONE)return mode==='sell'?'The money leaves your portfolio, so net worth drops by the sale.':mode==='income'?'Kept as income. No account changes.':'Money from outside the app. Nothing is deducted here.';
  const acct=byId(choice);if(!acct||!isStablecoin(acct))return '';
  const per=getAssetCurrentPrice(acct)||0;
  return per>0&&amount>0?'About '+(+(amount/per).toFixed(4))+' '+coinName(acct)+(mode==='buy'?' out':' in')+', at '+fmt(per)+' each.':'Moves '+coinName(acct)+', not cash. You hold '+(+(acct.qty||0).toFixed(4))+'.';
}

// RECORD A BUY, SALE OR INCOME, inside the asset sheet
let detailAssetId=null,txIncomeKind='dividend';
const INCOME_KINDS_BY_CAT={
  // Rights shares are bought, so they go through Buy.
  stock:[{value:'dividend',label:'Dividend'},{value:'bonus_share',label:'Bonus shares'},{value:'other',label:'Other'}],
  property:[{value:'rent',label:'Rent'},{value:'lease',label:'Lease payment'},{value:'other',label:'Other'}],
  liquidity:[{value:'interest',label:'Interest'},{value:'cashback',label:'Cashback'},{value:'other',label:'Other'}],
  crypto:[{value:'staking',label:'Staking reward'},{value:'airdrop',label:'Airdrop'},{value:'other',label:'Other'}],
  other:[{value:'payout',label:'Payout'},{value:'other',label:'Other'}],
};
// Paid in shares or coins, not cash: adds units at no cost.
const UNIT_INCOME=new Set(['bonus_share','staking','airdrop']);
function incomeKindsFor(cat){return INCOME_KINDS_BY_CAT[cat]||INCOME_KINDS_BY_CAT.other;}
function incomeKindLabel(k){
  const hit=Object.values(INCOME_KINDS_BY_CAT).flat().find(x=>x.value===k);
  return hit?hit.label:k==='rights'?'Rights shares':titleWord(String(k||'income').replace(/_/g,' '));
}
function convertUnit(qty,from,to){const t=UNIT_CONVERSIONS[from];return qty&&from!==to&&t&&t[to]!=null?qty*t[to]:qty;}

const SHEET_ICONS={buy:'M12 4v12M6 11l6 6 6-6M5 21h14',sell:'M12 17V5M6 10l6-6 6 6M5 21h14',add:'M12 5v14M5 12h14',withdraw:'M5 12h14',price:'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01',transfer:'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4'};
// The action buttons and the empty place their form opens in. Any sheet can use this.
const hasQuote=a=>!!(a.coinId&&livePrices[a.coinId])||(nepseQuote(a)||{}).price>0;
function assetActionsHtml(a){
  const cash=a.category==='liquidity',fn=cash?'setLiqMode':'toggleTxForm',box=cash?'liqForm':'txForm';
  const acts=cash?[['add','Deposit'],['withdraw','Withdraw']]:[['buy','Buy'],['sell','Sell']];
  if(cash&&cashAccounts().length>1)acts.push(['transfer','Transfer']);
  if(a.category==='stock'||a.category==='property')acts.push(['income','Income']);
  // Nobody quotes this one, so today's price is typed in.
  if(!cash&&!hasQuote(a))acts.push(['price',assetNoQty(a)?'Value':'Price']);
  return `<div class="mini-actions" role="group" aria-label="Record">${acts.map(([m,l])=>`<button type="button" class="act-pill" aria-expanded="false" aria-controls="${box}" onclick="${fn}('${m}')">${m==='income'?svgIcon('leaf',18):strokeIcon(SHEET_ICONS[m])}${l}</button>`).join('')}</div><div class="mini-form" id="${box}"></div>`;
}
function syncTxTabs(){
  document.querySelectorAll('#assetDetailModal button[onclick^="toggleTxForm("],#assetDetailModal button[onclick^="setLiqMode("]').forEach(b=>{
    const on=(b.getAttribute('onclick').match(/'(\w+)'/)||[])[1]===(txMode||liqMode);
    b.classList.toggle('active',on);b.setAttribute('aria-expanded',on);
  });
}
// Open or close the form under the buttons, and bring it into view.
function showMiniForm(box,html,focusId){
  box.classList.toggle('open',!!html);box.innerHTML=html||'';syncTxTabs();haptic('tap');
  if(!html)return;
  (box.previousElementSibling||box).scrollIntoView({block:'start',behavior:motionOff()?'auto':'smooth'});
}
const dateNoteHtml=(d,n)=>`<div class="form-pair even"><div class="form-row"><label class="form-lbl" for="${d}">Date</label><input class="form-input" id="${d}" type="date"/></div><div class="form-row"><label class="form-lbl" for="${n}">Note</label><input class="form-input" id="${n}" maxlength="500" placeholder="Optional"/></div></div>`;
const miniFootHtml=(sum,btn,label)=>`<div class="mini-foot"><div class="form-sum" id="${sum}"></div><button type="submit" class="submit-btn" id="${btn}" aria-describedby="${sum}">${label}</button></div>`;

function toggleTxForm(mode){
  const a=byId(detailAssetId),box=el('txForm');if(!a||!box)return;
  // Switching between buy and sell keeps what is already typed.
  const was=txMode&&txMode!==mode&&el('txDate')?{q:el('txQty').value,date:el('txDate').value,note:el('txNotes').value}:null;
  txMode=txMode===mode?null:mode;
  if(!txMode){showMiniForm(box,'');return;}
  if(mode==='price'){isQuickCurPerUnit=true;showMiniForm(box,quickPriceHtml(a));fillQuickPrice(a);el('quickCurPrice').focus({preventScroll:true});return;}
  const inc=mode==='income',comm=a.category==='commodity'?COMMODITIES.find(c=>c.id===a.commodityId)||COMMODITIES[0]:null;
  showMiniForm(box,`<form novalidate onsubmit="saveTx();return false" aria-label="${{buy:'Buy',sell:'Sell',income:'Income from'}[mode]} ${esc(a.name)}">
    ${inc?'<div class="form-row"><span class="form-lbl" id="txIncomeLbl">What came in</span><div class="choice-row" id="txIncomeWrap" role="group" aria-labelledby="txIncomeLbl"></div></div>':''}
    <div id="txPair"></div>
    <div class="form-row" id="txCashRow"><span class="form-lbl">${{buy:'Paid from',sell:'Money goes to',income:'Received into'}[mode]}</span><div id="txCashWrap" class="custom-select-wrap"></div><p class="form-hint" id="txCashHint"></p></div>
    ${dateNoteHtml('txDate','txNotes')}${miniFootHtml('txSum','txSaveBtn',{buy:'Save buy',sell:'Save sale',income:'Save income'}[mode])}</form>`);
  el('txDate').value=was?was.date:todayStr();el('txNotes').value=was?was.note:'';
  if(comm){
    const seen=state.settings.lastTxUnit&&state.settings.lastTxUnit[a.commodityId];
    txUnit=comm.unitOptions.includes(seen)?seen:a.unit||comm.defaultUnit;
  }else txUnit=null;
  oneUnit(a);
  if(inc){const kinds=incomeKindsFor(a.category),seen=(state.settings.lastIncomeKind||{})[a.category];txIncomeKind=kinds.some(k=>k.value===seen)?seen:kinds[0].value;}
  drawTradePair(a);buildTxCashSelect(mode);
  if(was&&was.q&&PAIRS.tx.hasQty){el('txQty').value=was.q;autoPrice(PAIRS.tx);}
  pairSync('tx');
  el(PAIRS.tx.hasQty?'txQty':'txPrice').focus({preventScroll:true});
}
function drawTradePair(a){
  const inc=txMode==='income',units=inc&&UNIT_INCOME.has(txIncomeKind),whole=assetNoQty(a),comm=a.category==='commodity'?COMMODITIES.find(c=>c.id===a.commodityId)||COMMODITIES[0]:null;
  if(inc)renderChoices('txIncomeWrap',incomeKindsFor(a.category).map(k=>[k.value,k.label]),txIncomeKind,'setIncomeKind');
  el('txCashRow').hidden=units;
  drawPair('tx',el('txPair'),{
    hasQty:inc?units:!whole,hasPrice:!units,
    qtyLbl:units?(a.category==='stock'?'Shares received':'Coins received'):a.category==='stock'?'Shares':'Quantity',
    priceLbl:inc?'Amount':txMode==='sell'?whole?'Sold for':'Price':whole?'Paid':'Price',
    unit:txUnit||a.unit||'',unitOptions:comm&&!inc?comm.unitOptions:null,
    onUnit:u=>{txUnit=u;state.settings.lastTxUnit={...state.settings.lastTxUnit,[a.commodityId]:u};saveState();},
    note:!whole&&!inc?(txMode==='sell'?'Of '+qtyWithUnit(a):'You hold '+qtyWithUnit(a)):''});
  if(txMode==='sell'&&!whole&&a.qty>0)el('txQtyLbl').insertAdjacentHTML('afterend','<button type="button" class="text-btn all-btn" onclick="sellAll()">Sell all</button>');
}
function setIncomeKind(k){
  const a=byId(detailAssetId),amt=el('txPrice').value,ccy=moneyCode('txPrice');txIncomeKind=k;haptic('tap');
  state.settings.lastIncomeKind={...state.settings.lastIncomeKind,[a.category]:k};saveState();
  drawTradePair(a);
  if(PAIRS.tx.hasPrice){setMoneyCcy('txPrice',ccy);buildCompactCcySelect('txPriceCcyWrap',ccy,onTxPriceCcyChange);el('txPrice').value=amt;}
  pairSync('tx');
}
function sellAll(){
  const a=byId(detailAssetId);el('txQty').value=+convertUnit(a.qty,a.unit,txUnit||a.unit).toFixed(10);
  haptic('tap');pairQty('tx');
}
function tradeLive(){const a=byId(detailAssetId);return a&&txMode!=='income'&&!assetNoQty(a)?holdingPrice(a,txUnit):null;}
// Money goes to, or comes from.
function buildTxCashSelect(mode){
  const a=byId(detailAssetId);txCashChoice=defaultCashChoice(mode,a);
  buildCustomSelect('txCashWrap',cashOptions(mode,a),txCashChoice,v=>{
    txCashChoice=v;clearFieldErrors(el('txForm'));
    if(v!==CASH_NEW){state.settings[mode==='buy'?'lastBuySrc':'lastSellDest']=v;saveState();}
    updateTradeSum();
  });
}
// The form as numbers in the base currency, with the first thing wrong in `err`.
function readTrade(){
  const a=byId(detailAssetId),p=PAIRS.tx,{q,price,total}=pairRead(p),whole=assetNoQty(a),inc=txMode==='income';
  const f={a,whole,entered:p.hasQty?q||0:1,total:total>0?total:0,typed:price,err:null},bad=(id,msg)=>{f.err=f.err||{id,msg};};
  // Stored in the holding's own unit, whatever unit was typed.
  f.unit=whole?null:txUnit||a.unit||null;
  f.qty=whole?1:a.category==='commodity'&&a.unit&&f.unit?convertUnit(f.entered,f.unit,a.unit):f.entered;
  if(p.hasQty&&!(q>0))bad('txQty',inc?'Enter how many you received':txMode==='sell'?'How many are you selling?':'How many did you buy?');
  if(p.hasPrice&&!(Math.round(f.total*moneyRate('txPrice')*100)>0))bad('txPrice',inc?'Enter the amount':'Enter the price');
  if(txMode==='sell'&&!f.err){
    if(whole){if(a.qty!=null&&a.qty<=0)bad('txPrice',shortName(a)+' is already sold');}
    else if(f.qty>(a.qty||0)+1e-9)bad('txQty','You only hold '+qtyWithUnit(a));
  }
  return f;
}
const saleGain=f=>f.total-(f.whole?(f.a.buyPrice||0)*assetUnits(f.a):f.qty*(f.a.buyPrice||0));
function updateTradeSum(){
  if(!txMode||!el('txSum'))return;
  const f=readTrade(),{a,whole}=f,facts=[],unit=f.unit||(a.category==='stock'?(a.ticker&&a.ticker.length<=8?a.ticker:'shares'):a.ticker||''),acct=byId(txCashChoice),inc=txMode==='income',units=inc&&UNIT_INCOME.has(txIncomeKind);
  const ready=units?f.qty>0:f.total>0&&(whole||f.qty>0||inc);
  if(ready&&txMode==='buy'){
    const n=(a.qty||0)+f.qty;
    if(!whole)facts.push(['You will hold',qtyWithUnit(a,n)],['Average cost',fmt(((a.qty||0)*(a.buyPrice||0)+f.total)/n)]);
    else facts.push(['Cost so far',fmt(assetCost(a)+f.total)]);
  }
  if(ready&&txMode==='sell'){
    const g=saleGain(f),left=(a.qty||0)-f.qty;
    if(!f.err)facts.push([g>0?'Profit':g<0?'Loss':'Breaks even',fmt(Math.abs(g)),g>0?'green':g<0?'red':''],[whole?'It cost':'Average cost',fmt(whole?assetCost(a):a.buyPrice||0)]);
    if(!whole)facts.push(left<-1e-9?['More than you hold, by',qtyWithUnit(a,-left),'red']:['You keep',left<=1e-9?'Nothing, it is all sold':qtyWithUnit(a,left)]);
  }
  if(units&&ready)facts.push(['You will hold',qtyWithUnit(a,(a.qty||0)+f.qty)],['Average cost',fmt((a.qty||0)*(a.buyPrice||0)/((a.qty||0)+f.qty))]);
  if(ready&&!units&&acct&&!f.err)facts.push(accountAfter(acct,txMode==='buy'?-f.total:f.total));
  el('txCashHint').textContent=cashHint(txMode,txCashChoice,f.total);
  drawSum('txSum',units?{what:f.qty>0?'Received at no cost':'Received',total:f.qty>0?qtyWords(f.qty,unit):'0',facts}
    :{what:inc?incomeKindLabel(txIncomeKind):whole||!(f.entered>0)?'Total':qtyWords(f.entered,unit)+(f.total>0?' at '+fmt(f.total/f.entered):''),total:fmt(f.total),facts});
}
async function saveTx(){
  const mode=txMode;if(!byId(detailAssetId)||!mode)return;
  const f=readTrade(),{a}=f;if(f.err)return fieldError(f.err.id,f.err.msg);
  const chosen=txCashChoice&&txCashChoice!==CASH_NONE,units=mode==='income'&&UNIT_INCOME.has(txIncomeKind);
  // Checked before anything is written, so a refusal loses nothing.
  if(chosen&&!units&&txCashChoice!==CASH_NEW){const acct=byId(txCashChoice),no=acct&&(mode==='buy'?cashRefusal(acct,f.total):cashLegBlocked(acct));if(no)return fieldError('txCashWrap',no);}
  const day=el('txDate').value,acct=chosen&&!units?resolveCashAccount(txCashChoice):null;
  f.date=day?dayToISO(day):new Date().toISOString();
  f.base={id:uid(),assetId:a.id,name:a.name,category:a.category,icon:a.icon,coinImage:a.coinImage,notes:el('txNotes').value||null,date:f.date};
  f.cash=acct?{linkId:uid(),[mode==='buy'?'paidFrom':'proceedsTo']:acct.id}:{linkId:null};
  const said=units?recordUnits(f):mode==='income'?recordIncome(f,acct):mode==='buy'?recordBuy(f,acct):recordSale(f,acct);
  if(acct){
    const dir=mode==='buy'?'out':'in',note=mode==='buy'?'Paid for '+a.name:mode==='sell'?'Sold '+a.name:incomeKindLabel(txIncomeKind)+' from '+a.name;
    applyCashLegBalance(acct,f.total,dir);pushCashLeg(acct,f.total,dir,f.date,f.cash.linkId,note);
  }
  txMode=txUnit=txCashChoice=null;trackPnLHistory();saveState();renderAll();openAssetDetail(a.id);
  haptic('success');toast(said,'success');
}
function recordUnits({a,qty,base}){
  reconcileLedger(a);
  const old=a.qty||0,n=old+qty;
  a.buyPrice=n>0?old*(a.buyPrice||0)/n:a.buyPrice;a.qty=n;
  state.transactions.push({...base,amount:0,qty,enteredQty:qty,enteredUnit:a.unit||null,perUnit:0,txType:'buy',incomeKind:txIncomeKind});
  return qtyWithUnit(a,qty)+' added as '+incomeKindLabel(txIncomeKind).toLowerCase();
}
function recordIncome({total,base,cash},acct){
  state.transactions.push({...base,...cash,proceedsTo:acct?acct.id:null,amount:total,qty:null,txType:'income',incomeKind:txIncomeKind});
  return fmt(total)+' '+incomeKindLabel(txIncomeKind).toLowerCase()+(acct?' into '+acct.name:' recorded');
}
const tradeQty=(f,per)=>f.whole?{qty:null,enteredQty:null,enteredUnit:null,perUnit:null}:{qty:f.qty,enteredQty:f.entered,enteredUnit:f.unit,perUnit:per};
function recordBuy(f,acct){
  const {a,qty,total,whole}=f,old=a.qty||0;
  // One-off holdings add to the cost instead of averaging.
  if(whole)addToWhole(a,total);
  else{a.buyPrice=(old*(a.buyPrice||0)+total)/(old+qty);a.qty=old+qty;}
  state.transactions.push({...f.base,paidFrom:null,...f.cash,amount:total,...tradeQty(f,total/qty),txType:'buy'});
  return 'Buy saved'+(acct?', paid from '+acct.name:'');
}
function recordSale(f,acct){
  const {a,qty,total,whole}=f,realized=saleGain(f);
  a.qty=whole?0:Math.max(0,(a.qty||0)-qty);if(a.qty<1e-9)a.qty=0;
  state.transactions.push({...f.base,proceedsTo:null,...f.cash,amount:total,...tradeQty(f,total/qty),txType:'sell',realized});
  const made=(realized>=0?'Profit ':'Loss ')+fmt(Math.abs(realized));
  return (acct?fmt(total)+' into '+acct.name+'. ':'')+made+(a.qty<=0?'. All sold, the history stays':'');
}

// DEPOSIT, WITHDRAW, TRANSFER. An account has no quantity; each movement is still an entry.
let liqMode=null,liqXferTo=null;
function setLiqMode(mode){
  const a=byId(detailAssetId),box=el('liqForm');if(!a||!box)return;
  const was=liqMode&&liqMode!==mode&&el('liqAmt')?{amt:el('liqAmt').value,ccy:moneyCode('liqAmt'),date:el('liqDate').value,note:el('liqNote').value}:null;
  liqMode=liqMode===mode?null:mode;
  if(!liqMode){showMiniForm(box,'');return;}
  const out=mode!=='add',others=cashAccounts().filter(x=>x.id!==a.id);
  showMiniForm(box,`<form novalidate onsubmit="saveLiqTx('${jsAttr(a.id)}');return false" aria-label="${{add:'Deposit into',withdraw:'Withdraw from',transfer:'Transfer from'}[mode]} ${esc(a.name)}">
    <div class="form-row"><div class="lbl-row"><label class="form-lbl" for="liqAmt">Amount</label>${out&&a.value>0?`<button type="button" class="text-btn all-btn" onclick="liqAll()">${mode==='transfer'?'Move all':'Take all'}</button>`:''}</div><div class="input-ccy-group"><input class="form-input big" id="liqAmt" type="number" min="0" step="any" inputmode="decimal" placeholder="0" oninput="updateLiqPreview()"/><div class="ccy-sel-wrap" id="liqAmtCcyWrap"></div></div></div>
    ${mode==='transfer'?'<div class="form-row"><span class="form-lbl">Into</span><div class="custom-select-wrap" id="liqXferWrap"></div></div>':''}
    ${dateNoteHtml('liqDate','liqNote')}${miniFootHtml('liqSum','liqSaveBtn',{add:'Save deposit',withdraw:'Save withdrawal',transfer:'Move money'}[mode])}</form>`);
  resetMoneyCcy(['liqAmt']);if(was&&was.ccy!==currentCurrency.code)moneyCcy.liqAmt=was.ccy;
  bindMoneyCcy('liqAmt','liqAmtCcyWrap',updateLiqPreview);
  el('liqDate').value=was?was.date:todayStr();if(was){el('liqAmt').value=was.amt;el('liqNote').value=was.note;}
  if(mode==='transfer'){
    if(!others.some(x=>x.id===liqXferTo))liqXferTo=others.length?others[0].id:null;
    buildCustomSelect('liqXferWrap',others.length?others.map(x=>({value:x.id,label:x.name+' \u00b7 '+fmt(getAssetCurrentValue(x))})):[{value:'',label:'No other account yet'}],liqXferTo||'',v=>{liqXferTo=v;updateLiqPreview();});
  }
  updateLiqPreview();el('liqAmt').focus({preventScroll:true});
}
// Interest earned so far is credited before money moves, so it can move too.
function liqAll(){setMoneyField('liqAmt',getAssetCurrentValue(byId(detailAssetId)));haptic('tap');clearFieldErrors(el('liqForm'));updateLiqPreview();}
function updateLiqPreview(){
  const a=byId(detailAssetId);if(!a||!liqMode||!el('liqSum'))return;
  const v=moneyBase('liqAmt')>0?moneyBase('liqAmt'):0,have=getAssetCurrentValue(a),to=liqMode==='transfer'?byId(liqXferTo):null,after=have+(liqMode==='add'?v:-v),facts=[];
  facts.push(after<-1e-9?[shortName(a)+' is short by',fmt(-after),'red']:[shortName(a)+(v?' will have':' has'),fmt(after)]);
  if(to)facts.push([shortName(to)+(v?' will have':' has'),fmt(getAssetCurrentValue(to)+v)]);
  drawSum('liqSum',{what:{add:'Going in',withdraw:'Coming out',transfer:'Moving'}[liqMode],total:fmt(v),facts});
}
function saveLiqTx(id){
  const a=byId(id);if(!a)return;
  const amt=moneyBase('liqAmt'),out=liqMode!=='add';
  if(!(Math.round(parseFloat(el('liqAmt').value)*100)>0))return fieldError('liqAmt','Enter an amount');
  if(out&&amt>getAssetCurrentValue(a)+1e-9)return fieldError('liqAmt',shortName(a)+' only has '+fmt(getAssetCurrentValue(a)));
  const date=el('liqDate').value?dayToISO(el('liqDate').value):new Date().toISOString(),note=el('liqNote').value.trim()||null;
  if(liqMode==='transfer')return saveLiqTransfer(a,amt,date,note);
  creditInterest(a);
  a.value=(a.value||0)+(out?-amt:amt);if(Math.abs(a.value)<1e-9)a.value=0;
  state.transactions.push({id:uid(),assetId:a.id,name:a.name,category:'liquidity',txType:out?'sell':'buy',qty:null,enteredQty:null,perUnit:null,amount:amt,date,notes:note});
  liqMode=null;trackPnLHistory();saveState();renderAll();openAssetDetail(id);
  haptic('success');toast(out?'Withdrawal saved':'Deposit saved','success');
}
// One event as two linked legs, like a trade's cash side, so undo, edit and daily profit follow it.
function saveLiqTransfer(from,amt,date,note){
  const to=byId(liqXferTo);if(!to||to.id===from.id)return fieldError('liqXferWrap','Pick another account');
  const linkId=uid();
  withUndo('Transfer to '+shortName(to),['assets','transactions'],()=>{
    applyCashLegBalance(from,amt,'out');pushCashLeg(from,amt,'out',date,linkId,note||'To '+shortName(to));
    applyCashLegBalance(to,amt,'in');pushCashLeg(to,amt,'in',date,linkId,note||'From '+shortName(from));
    trackPnLHistory();saveState();
  });
  liqMode=liqXferTo=null;renderAll();openAssetDetail(from.id);
  haptic('success');toast(fmt(amt)+' moved to '+shortName(to),'success');
}

// TODAY'S PRICE, for a holding no feed covers. Typed each or as the whole value.
let isQuickCurPerUnit=true;
function quickPriceHtml(a){
  const whole=assetNoQty(a),each=!whole&&isQuickCurPerUnit;
  return `<form class="quick-price" novalidate onsubmit="quickUpdateCurrentPrice('${jsAttr(a.id)}');return false"><div class="form-row"><div class="lbl-row"><label class="form-lbl" for="quickCurPrice" id="quickCurLbl">${whole?'What it is worth today':'Price today'}</label>${whole?'':`<div class="seg-control" role="group" aria-label="Price is"><button type="button" class="seg-btn${each?' active':''}" aria-pressed="${each}" onclick="setQuickCurMode(true,'${jsAttr(a.id)}')">${a.unit?'Per '+esc(a.unit):'Each'}</button><button type="button" class="seg-btn${each?'':' active'}" aria-pressed="${!each}" onclick="setQuickCurMode(false,'${jsAttr(a.id)}')">Total</button></div>`}</div>
    <div class="quick-line"><input class="form-input" id="quickCurPrice" data-price type="number" min="0" step="any" inputmode="decimal" placeholder="0"/><span class="field-unit">${esc(currentCurrency.code)}</span><button type="submit" class="ghost-btn">Update</button></div></div></form>`;
}
function fillQuickPrice(a){
  if(!el('quickCurPrice'))return;
  delete moneyCcy.quickCurPrice;setMoneyField('quickCurPrice',num(a.currentPrice)*(assetNoQty(a)||isQuickCurPerUnit?1:a.qty||1));
}
function setQuickCurMode(perUnit,id){
  const a=byId(id);if(!a||perUnit===isQuickCurPerUnit)return;
  const v=moneyBase('quickCurPrice'),q=a.qty||1;isQuickCurPerUnit=perUnit;
  if(v>0)setMoneyField('quickCurPrice',perUnit?v/q:v*q);
  el('quickCurPrice').closest('form').querySelectorAll('.seg-btn').forEach((b,i)=>{const on=(i===0)===perUnit;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
  haptic('tap');
}
function quickUpdateCurrentPrice(id){
  const a=byId(id);if(!a)return;
  const v=moneyBase('quickCurPrice');if(!(v>=0))return fieldError('quickCurPrice','Enter today\u2019s price');
  a.currentPrice=assetNoQty(a)||isQuickCurPerUnit?v:v/(a.qty||1);
  trackPnLHistory();saveState();renderAll();openAssetDetail(id);haptic('success');toast('Price updated','success');
}

// EDIT AN ENTRY. Its kind is fixed; quantity, price, unit, date and note can change.
const txEdit={t:null,a:null,amountOnly:false,free:false,day:''};
// Income paid in cash is an amount, like a movement on an account.
function txAmountOnly(t,a){return assetNoQty(a)||(!!t&&t.txType==='income'&&!UNIT_INCOME.has(t.incomeKind));}
const entryAsset=t=>byId(t.assetId)||state.assets.find(x=>x.name===t.name&&x.category===t.category)||null;
const entryDay=t=>t.date?dayKey(parseDay(t.date)):'';
// The trade whose cash side this is, if it is one.
const tradeBehind=t=>t.transfer&&t.linkId?state.transactions.find(x=>x.linkId===t.linkId&&!x.transfer)||null:null;
function openEditTx(txId){
  const t=state.transactions.find(x=>x.id===txId);if(!t)return;
  const a=entryAsset(t),sell=t.txType==='sell',amountOnly=txAmountOnly(t,a),free=UNIT_INCOME.has(t.incomeKind),main=tradeBehind(t);
  const comm=a&&a.category==='commodity'?COMMODITIES.find(c=>c.id===a.commodityId)||COMMODITIES[0]:null,unit=t.enteredUnit||(a&&a.unit)||(comm?comm.defaultUnit:'');
  editingTxId=txId;Object.assign(txEdit,{t,a,amountOnly,free,day:entryDay(t)});
  clearFieldErrors(el('editTxModal'));
  el('editTxTitle').textContent='Edit '+txTypeNoun(t);el('editTxSub').textContent=txDisplayName(t);el('editTxIco').innerHTML=assetIcon(a||t);
  drawPair('edit',el('editTxPair'),{
    hasQty:!amountOnly,hasPrice:!free,unit,unitOptions:comm&&!amountOnly?(comm.unitOptions.includes(unit)?comm.unitOptions:[unit,...comm.unitOptions]):null,onUnit:()=>{},
    qtyLbl:a&&a.category==='stock'?'Shares':'Quantity',priceLbl:amountOnly?assetIsCash(a)||t.txType==='income'?'Amount':sell?'Sold for':'Paid':'Price'});
  const q=num(t.enteredQty!=null?t.enteredQty:t.qty),p=PAIRS.edit;
  el('editTxQty').value=q||'';p.lastQ=q;
  // An entry without a total borrows today's price for its unit.
  const total=num(t.amount),L=!total&&a&&q>0?holdingPrice(a,unit)||{v:a.buyPrice}:null;
  if(!free)setMoneyField('editTxPrice',amountOnly?total:q>0?total?total/q:L&&L.v:0);
  el('editTxDate').value=txEdit.day;el('editTxNotes').value=t.notes||'';
  el('editTxFields').hidden=el('editTxFoot').hidden=!!main;el('editTxLeg').hidden=!main;
  if(main)el('editTxLeg').innerHTML=`<span>This is the money side of a ${esc(txTypeNoun(main))}: ${esc(txDisplayName(main))}, ${esc(fmt(main.amount))}. Change that entry and this one follows. <button type="button" class="text-btn" onclick="openEditTx('${jsAttr(main.id)}')">Open it</button></span>`;
  el('editTxHint').textContent=t.txType==='income'&&!free?'The account it went into follows.':amountOnly?assetIsCash(a)?'The balance follows.':'The total cost follows.':'What you hold and your average cost are worked out again.';
  pairSync('edit');
  closeModal('assetEditPickerModal',true);closeModal('ledgerModal',true);
  if(!el('editTxModal').classList.contains('open'))openModal('editTxModal');
}
function editLive(){const {t,a}=txEdit;return a&&t.txType!=='income'&&a.category!=='liquidity'?holdingPrice(a,PAIRS.edit.unit||null):null;}
function updateEditSum(){
  const {t,a,free,amountOnly}=txEdit;if(!t)return;
  const {q,total}=pairRead(PAIRS.edit),v=total>0?total:0,was=num(t.amount),unit=PAIRS.edit.unit||(a&&a.ticker)||'',facts=[];
  if(!free&&v>0&&Math.abs(v-was)>=.005)facts.push(['It was',fmt(was),'','key']);
  drawSum('editTxSum',{name:txDisplayName(t),ico:assetIcon(a||t),facts,what:free?'Received at no cost':amountOnly?txTypeWord(t):q>0?qtyWords(q,unit)+(v>0?' at '+fmt(v/q):''):'Total',total:free?qtyWords(q||0,unit):fmt(v)});
}
function saveEditTx(){
  const {t,a,free,amountOnly}=txEdit;if(!t)return;
  if(tradeBehind(t))return;
  const {q,total}=pairRead(PAIRS.edit),cash=assetIsCash(a),type=t.txType||'buy';
  if(!amountOnly&&!(q>0))return fieldError('editTxQty','Enter a quantity');
  if(!free&&!(total>0))return fieldError('editTxPrice',cash||type==='income'?'Enter an amount':'Enter a price');
  const unit=a&&a.category==='commodity'?PAIRS.edit.unit||a.unit||null:t.enteredUnit||(a&&a.unit)||null;
  const base=a&&a.category==='commodity'&&a.unit&&unit&&unit!==a.unit?convertUnit(q,unit,a.unit):q;
  // The day only moves when it was changed, so the time of the entry survives.
  const day=el('editTxDate').value,date=day&&day!==txEdit.day?dayToISO(day):t.date,oldDate=t.date;
  if(a)reconcileLedger(a);
  if(!free){
    // A plain deposit or withdrawal moves the balance by the difference.
    const diff=cash&&!t.linkId?cashEffect({txType:type,amount:total})-cashEffect(t):0;
    if(diff&&(a.value||0)+diff<-1e-9)return fieldError('editTxPrice',shortName(a)+' only has '+fmt(a.value||0));
    t.date=date;
    const no=resyncCashLegs(t,total);if(no){t.date=oldDate;return fieldError('editTxPrice',no);}
    if(diff){creditInterest(a);a.value=(a.value||0)+diff;}
  }
  t.txType=type;t.date=date;t.notes=el('editTxNotes').value||null;
  if(a&&!t.assetId)t.assetId=a.id;
  if(amountOnly)Object.assign(t,{amount:total,qty:null,enteredQty:null,enteredUnit:null,perUnit:null});
  else if(free)Object.assign(t,{qty:base,enteredQty:q,amount:0,perUnit:0});
  else{Object.assign(t,{qty:base,enteredQty:q,amount:total,perUnit:total/base});if(unit)t.enteredUnit=unit;}
  if(a)recalcAssetFromTransactions(a);
  trackPnLHistory();saveState();closeModal('editTxModal');renderAll();if(a)openAssetDetail(a.id);
  haptic('success');toast('Entry updated','success');
}
// The pencil on a holding: its details, or one of its entries.
function openAssetEditPicker(id){
  const a=byId(id);if(!a)return;ctxAssetId=id;
  const txs=a.category==='liquidity'?[]:txsForAsset(a).slice().sort((x,y)=>new Date(y.date)-new Date(x.date)),arrow='<span class="s-item-right">'+svgIcon('chevron',16)+'</span>';
  el('assetEditPickerTitle').textContent='Edit '+shortName(a);
  el('assetEditPickerBody').innerHTML=`<div class="panel list-panel"><button type="button" class="s-item" onclick="closeModal('assetEditPickerModal',true);openEditAsset('${jsAttr(a.id)}')">${assetIcon(a)}<span class="s-item-info"><span class="s-item-name">Name, date and note</span><span class="s-item-sub">${esc(a.notes||catLabel(a.category)+(a.date?', since '+formatDate(a.date):''))}</span></span>${arrow}</button></div>`
    +(txs.length?`<h3 class="sheet-section-lbl">${plural(txs.length,'entry','entries')}</h3><div class="panel list-panel">${txs.map(t=>{
      const q=t.enteredQty!=null?t.enteredQty:t.qty,sell=t.txType==='sell';
      return `<button type="button" class="s-item entry-row" onclick="openEditTx('${jsAttr(t.id)}')"><span class="s-item-ico">${t.txType==='income'?svgIcon('leaf',18):strokeIcon(SHEET_ICONS[sell?'sell':'buy'])}</span><span class="s-item-info"><span class="s-item-name">${esc(txTypeWord(t)+(q&&!assetNoQty(a)?' '+fmtQty(q,a)+(t.enteredUnit||a.unit?' '+(t.enteredUnit||a.unit):''):''))}</span><span class="s-item-sub">${esc(formatDate(t.date)+(t.notes?', '+t.notes:''))}</span></span><span class="entry-amt">${esc(fmt(t.amount))}</span>${arrow}</button>`;}).join('')}</div>
      <button type="button" class="quiet-danger" id="deleteAllTxBtn" onclick="deleteAllPickerTx()">Delete all ${plural(txs.length,'entry','entries')}</button>`:'<div class="empty-state"><p>No entries yet. Record a buy and it shows up here.</p></div>');
  openModal('assetEditPickerModal');
}
function openEntriesFromEdit(){const id=editingAssetId;closeModal('addAssetModal',true);openAssetEditPicker(id);}

// NAMES FOLIO CALLS when it fills these forms in
function onBuyPriceCcyChange(code){pairCcy('asset',code);}
function onTxPriceCcyChange(code){pairCcy('tx',code);}
function setTxPriceEntryMode(perUnit){pairMode('tx',perUnit);}
function updateTxSellPreview(){pairSync('tx');}
function updateTxCashHint(){updateTradeSum();}

// PARTS OF THE GOAL FORM (js/plan.js calls them)
function presetContribute(amt){
  const f=el('goalSaved'),cur=moneyBase('goalSaved');if(!f)return;
  setMoneyField('goalSaved',(isNaN(cur)?0:cur)+num(amt));renderGoalProjection();haptic('tap');f.focus();
}
function renderGoalIconGrid(){
  const prev=el('goalIconPreview'),name=el('goalIconName');
  if(prev)prev.innerHTML=svgIcon(selectedGoalIcon||'target',18);
  if(name)name.textContent=selectedGoalIcon?iconName(selectedGoalIcon):'Choose one';
}
function openGoalIconPicker(){openIconPicker(selectedGoalIcon,setGoalIcon,'Goal icon');}
function setGoalIcon(k){selectedGoalIcon=k;renderGoalIconGrid();}
function renderGoalColors(){el('goalColorGrid').innerHTML=GOAL_COLORS.map(c=>`<button type="button" class="color-opt ${c.name===selGoalColor?'sel':''}" style="background:${c.hex}" onclick="selGoalColor='${jsAttr(c.name)}';renderGoalColors()" aria-label="${c.name} color" aria-pressed="${c.name===selGoalColor}"></button>`).join('');}
// Clamped to the end of the month: 31 Jan and one month is 28 Feb.
function monthsAheadISO(n){const now=new Date(),d=new Date(now.getFullYear(),now.getMonth()+n,1),last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(now.getDate(),last));return dayKey(d);}

// iOS does not shrink the page for the keyboard, so lift the save button above it.
if(window.visualViewport)visualViewport.addEventListener('resize',()=>{
  const v=visualViewport,kb=v.scale>1.05?0:Math.round(innerHeight-v.height);
  document.documentElement.style.setProperty('--kb',(kb>80?kb:0)+'px');
});
