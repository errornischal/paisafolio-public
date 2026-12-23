// ASSETS
// What is held, by type, and how each holding is doing. The sheet for one holding is in
// js/candles.js, the entries behind it in js/ledger.js.
const SORTS=['value','name','pnl','recent'],SORT_LBL={value:'Value',name:'Name',pnl:'Gain %',recent:'Recent'};
const SORT_FN={
  value:(a,b)=>getAssetCurrentValue(b)-getAssetCurrentValue(a),
  name:(a,b)=>(a.name||'').localeCompare(b.name||''),
  pnl:(a,b)=>(getAssetPnLPct(b)??-1e9)-(getAssetPnLPct(a)??-1e9),
  recent:(a,b)=>new Date(b.date||0)-new Date(a.date||0),
};
// Two columns of groups, and the whole table, from here up.
const assetsWide=matchMedia('(min-width:740px)'),assetsFull=matchMedia('(min-width:1240px)');
[assetsWide,assetsFull].forEach(m=>m.addEventListener('change',()=>{if(currentPage==='assets')renderAssets();}));

// Leaves the page alone when nothing changed, so focus and a running transition survive a price refresh.
function setHtml(node,html){if(node._html===html)return;node._html=html;node.innerHTML=html;}
function arrowIcon(up){return `<svg class="${up?'up':'dn'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="${up?'M12 19V5M6 11l6-6 6 6':'M12 5v14M6 13l6 6 6-6'}"/></svg>`;}
// '+Rs.1.54L (+42.8%)', or nothing for a gain of zero.
function gainText(v,pct){return signed(v)+(pct==null?'':' ('+signedPct(pct)+')');}
function gainHtml(v,pct,cls){return v===null||Math.abs(v)<.005?'':`<span class="gain ${v>0?'up':'dn'}${cls?' '+cls:''}">${esc(gainText(v,pct))}</span>`;}
function assetSums(list){
  const s={value:0,cost:0,gain:0,hasGain:false};
  list.forEach(a=>{const g=getAssetPnL(a);s.value+=getAssetCurrentValue(a);s.cost+=assetCost(a);if(g!==null){s.gain+=g;s.hasGain=true;}});
  s.pct=s.cost>0?s.gain/s.cost*100:null;
  return s;
}
// Move over the last day for coins and listed shares.
function dayChange(a){const live=a.coinId&&livePrices[a.coinId],q=nepseQuote(a);return live?live.change24h:q?q.change:null;}

// READINGS
// Values recorded for this holding, oldest first, ending with today's.
function holdReadings(a){
  const today=todayStr(),now=getAssetCurrentValue(a);
  const pts=(state.pnlHistory||[]).filter(p=>p&&p.assets&&p.assets[a.id]!=null&&nwDayKey(p.date)&&p.date<today).map(p=>({date:p.date,v:num(p.assets[a.id])})).sort((x,y)=>x.date<y.date?-1:1);
  if(now>0||pts.length)pts.push({date:today,v:now});
  return pts;
}
// The same readings as a price per unit, so buying more does not look like a gain.
function holdSeries(a){
  const pts=holdReadings(a);
  if(pts.length&&!assetNoQty(a)&&a.qty!=null){
    const moves=txsForAsset(a).filter(t=>t.txType!=='income').map(t=>{const d=nwDayKey(t.date)||'',c=txEntryDay(t)||'';return {d:c>d?c:d,q:(t.txType==='sell'?-1:1)*txQtyInBase(t,a)};});
    pts.forEach(p=>{const q=num(a.qty)-moves.reduce((s,m)=>m.d>p.date?s+m.q:s,0);p.v=q>1e-9?p.v/q:NaN;});
  }
  return pts.filter(p=>isFinite(p.v)).map(p=>({t:p.date===todayStr()?Date.now():+parseDay(p.date),v:p.v}));
}
// The last 30 days of it, when there is a line to draw.
function holdTrend(a){
  const from=Date.now()-31*864e5,v=holdSeries(a).filter(p=>p.t>=from).map(p=>p.v);
  return v.length>4&&Math.max(...v)>Math.min(...v)?v:null;
}
function sparkSvg(a){
  const v=holdTrend(a);if(!v)return '<span class="spark"></span>';
  const lo=Math.min(...v),hi=Math.max(...v),pt=(x,i)=>(i/(v.length-1)*94+2).toFixed(1)+' '+(27-(x-lo)/(hi-lo)*22).toFixed(1);
  return `<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d="M${v.map(pt).join('L')}"/><path class="end" d="M${pt(v[v.length-1],v.length-1)}h.01"/></svg>`;
}

// GROUPS
// Open groups by type; a type nobody touched starts open when the list is short enough.
let assetGroups=null;
function assetGroupOpen(cat,total){
  if(assetGroups&&Object.prototype.hasOwnProperty.call(assetGroups,cat))return !!assetGroups[cat];
  return total<(assetsWide.matches?40:16);
}
function setGroupsOpen(groups,open){
  assetGroups=assetGroups||{};
  groups.forEach(g=>{
    g.classList.toggle('open',open);
    g.querySelector('.grp-head').setAttribute('aria-expanded',open);
    assetGroups[g.dataset.cat]=open;
  });
  // The markup on the page no longer matches the string it was drawn from.
  el('assetsList')._html=null;
  state.settings.assetGroups=assetGroups;saveState();haptic('tap');syncGroupsBtn();
}
function toggleAssetGroup(cat){
  const g=document.querySelector(`.grp[data-cat="${cat}"]`);
  if(g)setGroupsOpen([g],!g.classList.contains('open'));
}
function toggleAllGroups(){
  const all=[...document.querySelectorAll('.grp')];
  setGroupsOpen(all,all.some(g=>!g.classList.contains('open')));
}
function syncGroupsBtn(){
  const b=el('groupsBtn');
  if(b)b.textContent=document.querySelector('.grp:not(.open)')?'Open all':'Close all';
}
function groupHtml(g,open,total){
  const id=esc(g.id),color=g.id==='rest'?'other':g.id,share=total>0?g.value/total*100:0;
  return `<section class="panel grp${open?' open':''}" data-cat="${id}" style="--c:var(--c-${color});--share:${Math.max(share/100,.004).toFixed(4)}">`
    +`<button type="button" class="grp-head" aria-expanded="${open}" aria-controls="grp-${id}" onclick="toggleAssetGroup('${jsAttr(g.id)}')">`
    +`<span class="grp-name">${esc(g.id==='rest'?'Other':catLabel(g.id))}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span>`
    +`<b class="grp-val num">${esc(fmt(g.value))}</b>`
    +`<span class="grp-meta">${plural(g.items.length,'holding')} · ${share>=99.95?'100':share<.1?'<0.1':share.toFixed(1)}%</span>`
    +(gainHtml(g.hasGain?g.gain:null,g.pct)||'<span></span>')
    +`<i class="grp-bar"></i></button>`
    +`<div class="grp-body" id="grp-${id}"><div class="holds">${g.items.map(holdRow).join('')}</div></div></section>`;
}
// Quantity, price and the day's move, or what kind of account it is. What does not fit drops off whole.
function holdMeta(a){
  const parts=[],day=dayChange(a),cp=getAssetCurrentPrice(a),kind=PROPERTY_TYPES.find(p=>p.id===a.propertyType);
  if(a.category==='liquidity'){parts.push(a.liquidityType||'Cash');if(a.interest)parts.push(a.interest+'%');}
  else if(a.qty&&!assetNoQty(a)&&!(a.qty===1&&!a.unit&&!a.ticker)){parts.push(qtyWithUnit(a));if(cp!==null)parts.push(fmt(cp));}
  else if(day==null)parts.push(a.qty===0?'Sold':kind?kind.label:catLabel(a.category));
  return parts.map(p=>`<span>${esc(p)}</span>`).join('')+(day==null?'':`<span class="${day>=0?'green':'red'}">${signedPct(day,1)}</span>`);
}
function holdRow(a){
  const g=getAssetPnL(a),cost=assetCost(a);
  const under=a.category==='liquidity'?(g?`<span class="gain up">${esc(signed(g))} interest</span>`:'')
    :g===null?(cost?`<span class="gain">${esc(fmt(cost))} cost</span>`:''):gainHtml(g,getAssetPnLPct(a));
  const wait=isPendingSync('assets',a.id);
  return `<button type="button" class="hold${wait?' unsynced':''}" data-asset-id="${esc(a.id)}" onclick="openAssetDetail('${jsAttr(a.id)}')">${wait?pendingBadge():''}${assetIcon(a)}`
    +`<span class="hold-top"><span class="hold-name">${esc(a.name)}</span>${sparkSvg(a)}<span class="hold-val num">${esc(fmt(getAssetCurrentValue(a)))}</span></span>`
    +`<span class="hold-sub"><span class="hold-meta">${holdMeta(a)}</span>${under||'<span class="gain"></span>'}</span></button>`;
}

// THE PAGE
function shownAssets(){
  const q=assetQuery,has=s=>(s||'').toLowerCase().includes(q);
  return state.assets.filter(a=>(activeCat==='all'||a.category===activeCat)&&(!q||has(a.name)||has(a.ticker)||has(catLabel(a.category))||has(a.notes))).sort(SORT_FN[assetSort]||SORT_FN.value);
}
function renderAssets(){
  const list=el('assetsList'),table=el('assetsTableBox'),isTable=assetView==='table',any=state.assets.length>0;
  const assets=shownAssets(),cats=[...new Set(state.assets.map(a=>a.category))];
  // Types not held are not offered, unless one is still picked.
  document.querySelectorAll('#catBar .cat-pill').forEach(p=>{
    const c=p.dataset.cat,on=c===activeCat;
    p.hidden=c!=='all'&&!on&&!cats.includes(c);p.classList.toggle('active',on);p.setAttribute('aria-pressed',on);
  });
  el('assetsTop').hidden=!any;document.querySelector('#page-assets .add-btn').hidden=!any;el('catBar').hidden=!any||(cats.length<2&&activeCat==='all');
  el('viewCardsBtn').setAttribute('aria-pressed',!isTable);el('viewTableBtn').setAttribute('aria-pressed',isTable);
  if(any)renderAssetsSum(assets);
  const show=isTable&&assets.length>0;
  table.hidden=!show;list.hidden=show;el('groupsBtn').hidden=true;
  if(!assets.length)setHtml(list,assetsEmpty(any));
  else if(isTable)renderAssetsTable(assets);
  else renderAssetsList(list,assets);
  attachContextMenu(list,'.hold',openAssetContextMenu);
  attachContextMenu(table,'tr[data-asset-id]',openAssetContextMenu);
  if(modalStack.includes('assetDetailModal'))syncHoldFigures();
}
function renderAssetsSum(assets){
  const s=assetSums(assets),sold=assets.reduce((t,a)=>t+txsForAsset(a).reduce((r,x)=>r+(x.txType==='sell'?num(x.realized):0),0),0);
  el('assetsLbl').textContent=assetQuery?'Matching holdings':activeCat==='all'?'Total value':catLabel(activeCat);
  animateNum('assetsTotal',s.value);
  el('assetsGain').innerHTML=s.hasGain?`${arrowIcon(s.gain>=0)}<span>${esc(signed(s.gain))}${s.pct===null?'':' ('+signedPct(s.pct)+')'}</span><span>on what you hold</span>`:'';
  el('assetsFacts').textContent=[plural(assets.length,'holding'),fmt(s.cost)+' invested'].concat(Math.abs(sold)>=.005?signed(sold)+' from sales':[]).join(' · ');
}
function assetsEmpty(any){
  if(any)return `<div class="panel empty-state"><h3>No match</h3><p>${assetQuery?'Nothing you hold goes by that name, symbol or note.':'You hold nothing of this type.'}</p><button class="ghost-btn" onclick="clearAssetFilters()">Show everything</button></div>`;
  return `<div class="assets-empty"><svg class="peak" viewBox="0 0 48 24" aria-hidden="true"><path d="M0 24 18 4l8 9 6-6 16 17Z"/></svg><h2>Add the first thing you own</h2><p>Bank balances, shares, crypto, gold and land. Each one shows its value here, and what you have gained on it.</p><button class="empty-cta" onclick="openAddAsset()">Add an asset</button></div>`;
}
function renderAssetsList(list,assets){
  const total=assetsTotal(),ids=CAT_ORDER.filter(c=>assets.some(a=>a.category===c));
  if(assets.some(a=>!CAT_ORDER.includes(a.category)))ids.push('rest');
  if(activeCat!=='all'||ids.length<2){list.className='groups';setHtml(list,`<div class="panel holds-panel"><div class="holds">${assets.map(holdRow).join('')}</div></div>`);return;}
  const groups=ids.map(id=>{const items=assets.filter(a=>id==='rest'?!CAT_ORDER.includes(a.category):a.category===id);return {id,items,...assetSums(items)};}).sort((a,b)=>b.value-a.value);
  // A search opens every group it matches, without changing what is stored.
  const html=groups.map(g=>groupHtml(g,!!assetQuery||assetGroupOpen(g.id,assets.length),total));
  const cols=[[],[]],tall=[0,0];
  if(assetsWide.matches)groups.forEach((g,i)=>{const c=tall[0]<=tall[1]?0:1;cols[c].push(html[i]);tall[c]+=g.items.length+1.5;});
  list.className='groups'+(assetsWide.matches?' two':'');
  setHtml(list,assetsWide.matches?cols.map(c=>`<div>${c.join('')}</div>`).join(''):html.join(''));
  el('groupsBtn').hidden=false;syncGroupsBtn();
}
// Columns of the table: header, cell, total. Unless all of them fit, value and gain come first.
const NONE='<span class="muted">-</span>';
const ASSET_COLS={
  name:{th:'Holding',sort:'name',td:a=>`<button type="button" class="at-name">${assetIcon(a)}<span><b>${esc(a.name)}</b><small>${esc(catLabel(a.category)+(isNepseListed(a)?', NEPSE':''))}</small></span></button>`,sum:(s,n)=>'Total of '+n},
  trend:{th:'30 days',td:sparkSvg},
  qty:{th:'Quantity',td:a=>assetNoQty(a)||!a.qty?NONE:esc(qtyWithUnit(a))},
  avg:{th:'Average cost',td:a=>assetNoQty(a)||!a.buyPrice?NONE:esc(fmt(a.buyPrice))},
  price:{th:'Price now',td:a=>{const p=getAssetCurrentPrice(a),d=dayChange(a);return p===null?NONE:esc(fmt(p))+(d==null?'':`<small class="${d>=0?'green':'red'}">${signedPct(d,1)} today</small>`);}},
  cost:{th:'Invested',td:a=>esc(fmt(assetCost(a))),sum:s=>esc(fmt(s.cost))},
  value:{th:'Value',sort:'value',td:a=>`<b>${esc(fmt(getAssetCurrentValue(a)))}</b>`,sum:s=>esc(fmt(s.value))},
  gain:{th:'Gain',sort:'pnl',td:a=>gainCell(getAssetPnL(a),getAssetPnLPct(a)),sum:s=>gainCell(s.hasGain?s.gain:null,s.pct)},
};
function gainCell(v,pct){return v===null?NONE:`<span class="${v>=0?'pos':'neg'}">${esc(signed(v))}</span>${pct===null?'':`<small>${signedPct(pct)}</small>`}`;}
function renderAssetsTable(assets){
  const cols=(assetsFull.matches?'name trend qty avg price cost value gain':'name value gain price trend qty avg cost').split(' ').map(k=>ASSET_COLS[k]),s=assetSums(assets);
  const th=c=>c.sort?`<th scope="col"${assetSort===c.sort?` aria-sort="${c.sort==='name'?'ascending':'descending'}"`:''}><button type="button" onclick="setAssetSort('${c.sort}')">${c.th}</button></th>`:`<th scope="col">${c.th}</th>`;
  const row=a=>`<tr data-asset-id="${esc(a.id)}"${isPendingSync('assets',a.id)?' class="unsynced"':''} onclick="openAssetDetail('${jsAttr(a.id)}')">${cols.map(c=>`<td>${c.td(a)}</td>`).join('')}</tr>`;
  setHtml(el('assetsTableWrap'),`<table class="atable assets-table"><thead><tr>${cols.map(th).join('')}</tr></thead><tbody>${assets.map(row).join('')}</tbody><tfoot><tr>${cols.map(c=>`<td>${c.sum?c.sum(s,assets.length):''}</td>`).join('')}</tr></tfoot></table>`);
  requestAnimationFrame(()=>initTableScrollFade('assetsTableWrap','assetsTableFade'));
}
function onAssetSearch(){assetQuery=el('assetSearch').value.trim().toLowerCase();renderAssets();}
function setAssetSort(s){assetSort=s;state.settings.assetSort=s;saveState();el('assetSortLbl').textContent=SORT_LBL[s];haptic('tap');renderAssets();}
function cycleAssetSort(){setAssetSort(SORTS[(SORTS.indexOf(assetSort)+1)%SORTS.length]);announce('Sorted by '+SORT_LBL[assetSort].toLowerCase());}
function clearAssetFilters(){assetQuery='';activeCat='all';state.settings.activeCat='all';saveState();el('assetSearch').value='';renderAssets();}
function setAssetView(v){
  assetView=v;state.settings.assetView=v;saveState();
  el('viewCardsBtn').classList.toggle('on',v==='cards');el('viewTableBtn').classList.toggle('on',v==='table');
  haptic('tap');renderAssets();
}

// LONG PRESS OR RIGHT CLICK ON A HOLDING
let ctxAssetId=null;
const CTX_ICO={
  view:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  in:'<path d="M17 7 7 17M7 8v9h9"/>',out:'<path d="M7 17 17 7M8 7h9v9"/>',
  move:'<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/>',
  del:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  coin:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M9.5 10.2c0-1.2 1-1.9 2.5-1.9s2.5.7 2.5 1.8c0 2.6-5 1.2-5 3.8 0 1.1 1 1.8 2.5 1.8s2.5-.7 2.5-1.9"/>',
  tag:'<path d="M3.5 12.5v-8a1 1 0 0 1 1-1h8L21 12l-8.5 8.5z"/><path d="M8 8h.01"/>',
};
function lineIcon(name,size){return `<svg viewBox="0 0 24 24" width="${size||20}" height="${size||20}" fill="none" stroke="currentColor" aria-hidden="true">${CTX_ICO[name]}</svg>`;}
// Lifting the finger that opened the menu must not count as a tap outside it.
function swallowRelease(){
  const stop=e=>{if(e.type==='touchend'&&e.cancelable)e.preventDefault();['touchstart','touchend'].forEach(t=>document.removeEventListener(t,stop,true));};
  ['touchstart','touchend'].forEach(t=>document.addEventListener(t,stop,{capture:true,passive:false}));
}
function openAssetContextMenu(item){
  const id=item.dataset.assetId,a=state.assets.find(x=>x.id===id);if(!a)return;
  ctxAssetId=id;swallowRelease();
  el('ctxHeader').innerHTML=`${assetIcon(a)}<div class="ctx-header-text"><div class="ctx-header-name">${esc(a.name)}</div><div class="ctx-header-sub">${esc(catLabel(a.category)+(a.qty&&!assetNoQty(a)?' · '+qtyWithUnit(a):''))}</div></div>`;
  const cash=a.category==='liquidity',form=fn=>()=>{openAssetDetail(id);setTimeout(fn,260);};
  const rows=[['view','View details',()=>openAssetDetail(id)]].concat(cash
    ?[['in','Deposit',form(()=>setLiqMode('add'))],['out','Withdraw',form(()=>setLiqMode('withdraw'))],['edit','Edit',()=>openEditAsset(id)]]
    :[['in','Record a buy',form(()=>toggleTxForm('buy'))],['out','Record a sale',form(()=>toggleTxForm('sell'))],['edit','Edit entries',()=>openAssetEditPicker(id)]],
  [['del','Delete',()=>quickDeleteAsset(id)]]);
  const list=el('ctxList');
  list.innerHTML=rows.map(([ico,label])=>`<button class="ctx-item${ico==='del'?' danger':''}">${lineIcon(ico)}<span>${label}</span></button>`).join('');
  [...list.children].forEach((b,i)=>b.addEventListener('click',()=>{const del=rows[i][0]==='del';closeModal('assetCtxModal',!del);setTimeout(rows[i][2],del?200:0);}));
  openModal('assetCtxModal');
}
async function quickDeleteAsset(id){
  const a=state.assets.find(x=>x.id===id);if(!a)return;
  const goals=state.goals.filter(g=>g.linkedAssetId===id);
  const message=a.name+' and its entries will be removed.'+(goals.length?' '+plural(goals.length,'goal')+' will be unlinked ('+goals.map(g=>g.name).join(', ')+').':'');
  if(!await askConfirm({title:'Delete this asset?',message,confirmText:'Delete'}))return;
  const gone=new Set(txsForAsset(a).map(t=>t.id));
  withUndo(a.name+' deleted',['assets','transactions','goals'],()=>{
    state.assets=state.assets.filter(x=>x.id!==id);
    state.transactions=(state.transactions||[]).filter(t=>!gone.has(t.id));
    goals.forEach(g=>{g.linkedAssetId=null;g.linkedAssetIds=(g.linkedAssetIds||[]).filter(x=>x!==id);});
    trackPnLHistory();saveState();renderAll();haptic('tap');
  });
}

// SHARED STATE used by other files, kept here because this file loads before them.
let goalQuery='',goalSort='progress';
const GOAL_SORTS=['progress','target','saved','deadline','name'];
const GOAL_SORT_LBL={progress:'Progress',target:'Target',saved:'Saved',deadline:'Deadline',name:'Name'};
const GOAL_COLORS=[{name:'acc',hex:'#f5a623'},{name:'grn',hex:'#16d6a4'},{name:'blu',hex:'#5aa6ff'},{name:'pur',hex:'#b39bff'},{name:'red',hex:'#ff5b75'},{name:'org',hex:'#ff7b3a'}];
const PRICE_KEY='paisafolio_prices_v1';
let deferredPrompt=null,csCache={},completedGoals=new Set();
let lastPriceTs=null,priceFailCount=0,fxFailCount=0,txMode=null,txUnit=null,txCashChoice=null;
async function quickDeleteDebt(id){
  const d=state.debts.find(x=>x.id===id);if(!d)return;
  if(!await askConfirm({title:'Delete this debt?',message:d.name+' and its payments will be removed.',confirmText:'Delete'}))return;
  withUndo(d.name+' deleted',['debts'],()=>{state.debts=state.debts.filter(x=>x.id!==id);});
  saveState();renderAll();haptic('tap');
}
// Opens a debt with the cursor in one of its fields.
function scrollToDebtAction(id,inputId){
  openDebtDetail(id);
  setTimeout(()=>{const inp=el(inputId);if(!inp)return;const sheet=inp.closest('.modal-sheet');if(sheet)sheet.scrollTo({top:inp.offsetTop-20,behavior:'smooth'});
    inp.focus();inp.classList.add('input-error');setTimeout(()=>inp.classList.remove('input-error'),700);},280);
}
