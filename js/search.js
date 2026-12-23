// SEARCH. One place for the header, / on a computer, Ctrl+K and Ctrl+F: it finds records and runs actions.
let _findTimer=0,_findSel=0,_findRows=[];
const FIND_ACTIONS=[
  ['Add expense','banknote',()=>{goPage('spend');openAddSpend('expense');},1],
  ['Add income','piggy',()=>{goPage('spend');openAddSpend('income');},1],
  ['Add asset','coins',()=>openAddAsset(),1],
  ['Add debt','wallet',()=>openAddDebt(),1],
  ['Add goal','target',()=>{goPage('plan');openAddGoal();},1],
  ['Ask Folio','zap',()=>openAI(),1],
  ['Add bill','clock',()=>{goPage('plan');openAddRecur('bill');}],
  ['Add recurring investment','chartline',()=>{goPage('plan');openAddRecur('invest');}],
  ['Add habit','check',()=>{goPage('plan');openAddHabit();}],
  ['Set monthly budget','target',()=>{goPage('spend');openBudgetModal();}],
  ['All entries','clock',()=>openLedger()],
  ['Refresh prices','trending',()=>refreshAll()],
  ['Switch theme','sun',()=>toggleTheme()],
  ['Hide or show balances','shield',()=>quickToggleBalance()],
  ['Export data','box',()=>exportData()],
  ['Backups','box',()=>{goPage('settings');openBackups();}],
  ['Change currency','coins',()=>openCurrencyPicker()],
  ['Keyboard shortcuts','laptop',()=>toggleShortcutsHelp()],
];
const FIND_PAGES={dash:'Home',assets:'Assets',spend:'Spending',debts:'Debts',plan:'Plan',analytics:'Reports',settings:'Settings'};
const FIND_PAGE_ICO={dash:'home',assets:'wallet',spend:'banknote',debts:'coins',plan:'target',analytics:'trending',settings:'briefcase'};

function openGlobalSearch(){
  const i=el('globalSearchInput');i.value='';_findSel=0;
  renderGlobalSearch();openModal('globalSearchModal');
  i.focus({preventScroll:true});
}
function onGlobalSearch(){clearTimeout(_findTimer);_findTimer=setTimeout(()=>{_findSel=0;renderGlobalSearch();},90);}

// Every group: title, all that match, how many to show. A row is {ico, c, name, sub, amt, tone, fn}.
function findGroups(q){
  const has=(...s)=>s.some(x=>(x||'').toLowerCase().includes(q)),S=state,nameOf={};
  S.assets.forEach(a=>{nameOf[a.id]=a.name;});
  const type=a=>ASSET_TYPES.find(t=>t.id===a.category)||ASSET_TYPES[ASSET_TYPES.length-1],cut=s=>s?String(s).slice(0,50):'';
  const go=(page,fn)=>()=>{goPage(page);fn();};
  const byDate=(a,b)=>new Date(b.date)-new Date(a.date);
  return [
    ['Actions',[...FIND_ACTIONS.map(([n,ico,fn])=>({name:n,ico,fn})),...PAGES.map(p=>({name:'Go to '+FIND_PAGES[p],ico:FIND_PAGE_ICO[p],fn:()=>goPage(p)}))].filter(a=>has(a.name)),4],
    ['Assets',S.assets.filter(a=>has(a.name,a.notes,a.ticker)).map(a=>({img:a.coinImage,ico:a.icon,svg:type(a).svg,c:type(a).color,name:a.name,sub:[type(a).label,cut(a.notes)].filter(Boolean).join(' · '),amt:fmt(getAssetCurrentValue(a)),fn:()=>openAssetDetail(a.id)})),20],
    ['Debts',S.debts.filter(d=>has(d.name,d.note)).map(d=>({ico:'wallet',name:d.name,sub:[d.type==='owed'?'Owed to you':'You owe',cut(d.note)].filter(Boolean).join(' · '),amt:fmt(d.amount),fn:()=>openDebtDetail(d.id)})),20],
    ['Spending',S.spends.filter(x=>x&&has(x.note,catOf(x).label,nameOf[x.account])).sort(byDate).map(x=>{const c=catOf(x),inc=x.kind==='income';return {ico:c.icon||'box',c:c.color,name:x.note||c.label,sub:[c.label,formatDate(x.date),has(x.note,c.label)?'':nameOf[x.account]].filter(Boolean).join(' · '),amt:(inc?'+':'\u2212')+fmt(x.amount),tone:inc?'green':'',fn:()=>openSpendFromSearch(x.id)};}),25],
    ['Goals',S.goals.filter(g=>has(g.name)).map(g=>({ico:g.icon||'target',name:g.name,sub:fmt(g.saved||0)+' of '+fmt(g.target||0),fn:go('plan',()=>openGoalDetail(g.id))})),20],
    ['Bills and recurring',S.recurs.filter(r=>r&&has(r.name,recurKind(r)==='bill'?spendCat(r.spendCat).label:catLabel(r.category))).map(r=>{const c=recurKind(r)==='bill'?spendCat(r.spendCat):null;return {ico:c?c.icon||'box':'coins',c:c&&c.color,name:r.name,sub:(c?c.label:catLabel(r.category))+' · '+freqLabel(r.freq),amt:fmt(r.amount),fn:go('plan',()=>openEditRecur(r.id))};}),20],
    ['Entries',S.transactions.filter(t=>has(txDisplayName(t),t.notes)).sort(byDate).map(t=>({ico:'trending',name:txTypePhrase(t),sub:[formatDate(t.date),cut(t.notes)].filter(Boolean).join(' · '),amt:fmt(t.amount),fn:()=>nameOf[t.assetId]?openAssetDetail(t.assetId):openLedger()})),25],
  ];
}
function findRow(r){
  const i=_findRows.push(r)-1,ico=r.img?`<img src="${esc(r.img)}" alt="" onerror="this.remove()"/>`:r.ico?svgIcon(r.ico,18):r.svg||svgIcon('box',18);
  return `<button class="find-row" role="option" id="find${i}" onclick="findGo(${i})"><span class="ico"${r.c?` style="--c:${esc(r.c)}"`:''}>${ico}</span><span class="s-item-info"><span class="s-item-name">${esc(r.name)}</span>${r.sub?`<span class="s-item-sub">${esc(r.sub)}</span>`:''}</span>${r.amt?`<span class="find-amt num ${r.tone||''}">${esc(r.amt)}</span>`:''}</button>`;
}
function renderGlobalSearch(){
  const q=el('globalSearchInput').value.trim().toLowerCase(),box=el('globalSearchResults');
  _findRows=[];
  if(!q){
    box.innerHTML=`<div class="find-quick">${FIND_ACTIONS.filter(a=>a[3]).map(([n,ico,fn])=>`<button onclick="findGo(${_findRows.push({fn})-1})">${svgIcon(ico,20)}<span>${n}</span></button>`).join('')}</div>`
      +'<p class="find-tip">Find any holding, person, spend, bill, goal, entry or note. Type what you want to do and it is here too, like \u201cbudget\u201d or \u201cexport\u201d.</p>';
    return;
  }
  box.innerHTML=findGroups(q).filter(g=>g[1].length).map(([t,rows,n])=>`<h3 class="sheet-section-lbl">${t}</h3><div class="panel find-list">${rows.slice(0,n).map(findRow).join('')}</div>${rows.length>n&&t!=='Actions'?`<p class="find-more">${rows.length-n} more. Add a word to narrow it down.</p>`:''}`).join('')
    ||`<div class="empty-state"><h3>Nothing for \u201c${esc(el('globalSearchInput').value.trim())}\u201d</h3><p>Try part of a name, a category or a note.</p><button class="ghost-btn" onclick="findAskFolio()">Ask Folio instead</button></div>`;
  markFind();
}
// The row Enter opens. Only shown once a keyboard is in use.
function markFind(){
  el('globalSearchResults').querySelectorAll('.find-row').forEach(r=>{const on=r.id==='find'+_findSel;r.classList.toggle('sel',on);r.setAttribute('aria-selected',on);if(on&&_findSel)r.scrollIntoView({block:'nearest'});});
}
function findKey(e){
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=_findRows.length;if(n&&el('globalSearchInput').value.trim()){_findSel=(_findSel+(e.key==='ArrowDown'?1:n-1))%n;markFind();}}
  else if(e.key==='Enter'){e.preventDefault();clearTimeout(_findTimer);renderGlobalSearch();if(el('globalSearchInput').value.trim())findGo(_findSel);}
}
function findGo(i){const r=_findRows[i];if(!r)return;haptic('tap');closeModal('globalSearchModal');setTimeout(r.fn,60);}
function findAskFolio(){const q=el('globalSearchInput').value.trim();closeModal('globalSearchModal');setTimeout(()=>{openAI();aiAsk(q);},60);}
