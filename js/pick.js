// CHOOSING WHAT GOES INTO A FILE, or comes back out of one. Export, Import and Restore show
// the same list: tick a whole kind, or open it and tick single things. Everything starts on.
const PICK_DATED=['transactions','spends'];
// Settings in pieces a person would name; what is left over is "Other choices".
const PICK_SETTINGS=[['budgets','Budgets and targets',['budgets','budgetDefaults','allocTargets']],['cats','Categories and rules',['customCats','catOverrides','spendRules']],
  ['money','Currencies and your own rates',['currency','customRates']],['other','Other choices',null]];
const pick={host:null,data:null,off:{},open:'',q:'',from:'',to:'',show:60,items:{},onchange:null};

function pickStart(host,data,onchange){
  Object.assign(pick,{host,data,off:{},open:'',q:'',from:'',to:'',show:60,items:{},onchange});
  EXPORT_CATS.forEach(c=>{pick.off[c.key]=new Set();pick.items[c.key]=pickItems(c.key,data);});
  drawPick();
}
function pickItems(kind,data){
  const day=v=>v?String(v).slice(0,10):'',say=v=>day(v)?fmtDayShort(day(v),true):'',list=(Array.isArray(data[kind])?data[kind]:[]).filter(x=>x&&typeof x==='object'),it=(x,name,sub,amt,date)=>({id:String(x.id),name:String(name||'No name'),sub:sub.filter(Boolean).join(' \u00b7 '),amt,date:day(date)});
  const names=kind==='transactions'?new Map((data.assets||[]).map(a=>[a.id,a.name])):null,latest=(a,b)=>a.date<b.date?1:-1;
  return ({
    assets:()=>list.map(a=>it(a,a.name,[catLabel(a.category||'other'),a.qty!=null&&a.category!=='liquidity'&&a.category!=='property'?fmtQty(num(a.qty),a):''],a.category==='liquidity'?fmt(num(a.value)):'')),
    transactions:()=>list.map(t=>it(t,t.name||names.get(t.assetId),[txTypeLabel(t),say(t.date)],t.amount!=null?fmt(num(t.amount)):'',t.date)).sort(latest),
    spends:()=>list.map(s=>it(s,s.note||catIn(s.kind==='income'?'income':'expense',s.category).label,[s.kind==='income'?'Income':'Expense',say(s.date)],fmt(num(s.amount)),s.date)).sort(latest),
    debts:()=>list.map(d=>it(d,d.name,[d.type==='owed'?'Owes you':'You owe',d.note],fmt(debtRemaining(d)))),
    goals:()=>list.map(g=>it(g,g.name,[num(g.target)?fmt(num(g.saved))+' of '+fmt(num(g.target)):''],'')),
    recurs:()=>list.map(r=>it(r,r.name,[recurKind(r)==='bill'?'Bill':'Investment'],fmt(num(r.amount)))),
    settings:()=>{
      const s=data.settings;if(!s||typeof s!=='object')return [];
      const habits=(Array.isArray(s.habits)?s.habits:[]).filter(h=>h&&h.id).map(h=>({id:'habit:'+h.id,name:String(h.name||'Habit'),sub:'Habit and its days',amt:''}));
      return habits.concat(PICK_SETTINGS.filter(([,,keys])=>!keys||keys.some(k=>s[k]!=null)).map(([id,name])=>({id,name,sub:'',amt:''})));
    },
  })[kind]();
}
const pickIn=(kind,it)=>!PICK_DATED.includes(kind)||(!pick.from||it.date>=pick.from)&&(!pick.to||it.date<=pick.to);
const pickOn=(kind,it)=>pickIn(kind,it)&&!pick.off[kind].has(it.id);
const pickCount=kind=>pick.items[kind].filter(it=>pickOn(kind,it)).length;
const pickWhole=kind=>pickCount(kind)===pick.items[kind].length;
const pickTotal=()=>EXPORT_CATS.reduce((n,c)=>n+pickCount(c.key),0);
function pickSet(kind,ids,on){
  const off=pick.off[kind];ids.forEach(id=>on?off.delete(id):off.add(id));
  // A holding takes its entries along; they can still be changed one by one after that.
  if(kind==='assets'){const mine=new Set(ids);(pick.data.transactions||[]).forEach(t=>{if(t&&mine.has(String(t.assetId)))on?pick.off.transactions.delete(String(t.id)):pick.off.transactions.add(String(t.id));});}
}
const pickFound=kind=>{const q=pick.q.trim().toLowerCase();return pick.items[kind].filter(it=>pickIn(kind,it)&&(!q||(it.name+' '+it.sub).toLowerCase().includes(q)));};

function drawPick(){
  const dated=PICK_DATED.some(k=>pick.items[k].length),ranges=[['','All dates'],['m','This month'],['y','This year'],['c','Choose']],mode=pick.mode||'';
  pick.host.innerHTML=(dated?`<div class="pick-dates"><span class="form-lbl">Entries and spending from</span><div class="debt-per" role="group" aria-label="Dates">${ranges.map(([k,l])=>`<button type="button" class="freq-btn${mode===k?' active':''}" aria-pressed="${mode===k}" onclick="pickRange('${k}')">${l}</button>`).join('')}</div>
      <div class="form-row-2" id="pickSpan"${mode==='c'?'':' hidden'}><div class="form-row"><label class="form-lbl" for="pickFrom">From</label><input class="form-input" id="pickFrom" type="date" value="${esc(pick.from)}" onchange="pick.from=this.value;drawPickList()"/></div><div class="form-row"><label class="form-lbl" for="pickTo">To</label><input class="form-input" id="pickTo" type="date" value="${esc(pick.to)}" onchange="pick.to=this.value;drawPickList()"/></div></div></div>`:'')
    +'<div class="panel" id="pickList"></div>';
  drawPickList();
}
function pickRange(mode){
  const d=new Date(),two=n=>String(n).padStart(2,'0');pick.mode=mode;
  if(mode!=='c'){pick.from=mode==='m'?`${d.getFullYear()}-${two(d.getMonth()+1)}-01`:mode==='y'?d.getFullYear()+'-01-01':'';pick.to='';}
  haptic('tap');drawPick();
}
function drawPickList(){
  const host=el('pickList'),top=host.closest('.modal-body').scrollTop;
  host.innerHTML=EXPORT_CATS.filter(c=>pick.items[c.key].length).map(c=>{
    const all=pick.items[c.key].length,n=pickCount(c.key),open=pick.open===c.key;
    return `<div class="pick-kind"><button type="button" class="pick-open" aria-expanded="${open}" onclick="pickOpen('${c.key}')"><span class="s-item-info"><span class="s-item-name">${c.label}</span><span class="s-item-sub">${n===all?(all===1?'1 item':'All '+all):n?n+' of '+all:'None of '+all}</span></span>${svgIcon('chevron',16)}</button>`
      +`<input type="checkbox" class="tick" aria-label="${c.label}" data-some="${n>0&&n<all}" ${n?'checked':''} onchange="pickKind('${c.key}')"/></div>${open?`<div class="pick-in">${pickInside(c.key)}</div>`:''}`;
  }).join('');
  host.closest('.modal-body').scrollTop=top;
  if(pick.onchange)pick.onchange();
}
function pickInside(kind){
  const many=pick.items[kind].length>8;
  return (many?`<div class="pick-tools"><input class="form-input" type="search" maxlength="80" placeholder="Search" aria-label="Search" value="${esc(pick.q)}" oninput="pick.q=this.value;pick.show=60;el('pickRows').innerHTML=pickRows('${kind}')"/><button type="button" class="bill-run" onclick="pickShown('${kind}',true)">All</button><button type="button" class="bill-run" onclick="pickShown('${kind}',false)">None</button></div>`:'')
    +`<div id="pickRows">${pickRows(kind)}</div>`;
}
function pickRows(kind){
  const found=pickFound(kind),rows=found.slice(0,pick.show);
  return rows.map(it=>`<label class="pk-row"><span class="s-item-info"><span class="s-item-name">${esc(it.name)}</span>${it.sub?`<span class="s-item-sub">${esc(it.sub)}</span>`:''}</span><span class="num">${esc(it.amt)}</span><input type="checkbox" class="tick" ${pickOn(kind,it)?'checked':''} onchange="pickOne('${kind}','${jsAttr(it.id)}',this.checked)"/></label>`).join('')
    +(found.length>rows.length?`<button type="button" class="needs-more" onclick="pick.show+=200;el('pickRows').innerHTML=pickRows('${kind}')">${found.length-rows.length} more</button>`:'')
    +(found.length?'':'<p class="sheet-note pick-none">Nothing here matches</p>');
}
function pickOpen(kind){pick.open=pick.open===kind?'':kind;pick.q='';pick.show=60;haptic('tap');drawPickList();}
// The tick of a whole kind: everything if something was missing, else nothing.
function pickKind(kind){const shown=pick.items[kind].filter(it=>pickIn(kind,it)),on=shown.some(it=>!pickOn(kind,it));pickSet(kind,shown.map(it=>it.id),on);haptic('tap');drawPickList();}
function pickShown(kind,on){pickSet(kind,pickFound(kind).map(it=>it.id),on);haptic('tap');drawPickList();}
function pickOne(kind,id,on){
  pickSet(kind,[id],on);haptic('tap');
  // Only the counts change, so the list stays where the finger is.
  const q=document.activeElement;drawPickList();
  if(q&&!q.isConnected){const n=[...document.querySelectorAll('#pickRows .tick')].find(x=>x.getAttribute('onchange')===q.getAttribute('onchange'));if(n)n.focus({preventScroll:true});}
}
// The chosen part, in the shape of a backup.
function pickedData(){
  const out={},d=pick.data;
  EXPORT_CATS.forEach(({key})=>{
    if(key==='settings'||!pickCount(key))return;
    const ids=new Set(pick.items[key].filter(it=>pickOn(key,it)).map(it=>it.id));
    out[key]=d[key].filter(x=>x&&ids.has(String(x.id)));
  });
  const on=id=>{const it=pick.items.settings.find(x=>x.id===id);return !!it&&pickOn('settings',it);};
  if(pickCount('settings')){
    const s=d.settings,named=new Set(['habits','habitLog',...PICK_SETTINGS.flatMap(x=>x[2]||[])]),set=out.settings={};
    PICK_SETTINGS.forEach(([id,,keys])=>{if(on(id))(keys||Object.keys(s).filter(k=>!named.has(k))).forEach(k=>{if(s[k]!==undefined)set[k]=s[k];});});
    const habits=(s.habits||[]).filter(h=>h&&on('habit:'+h.id));
    if(habits.length){set.habits=habits;set.habitLog=Object.fromEntries(habits.filter(h=>s.habitLog&&s.habitLog[h.id]).map(h=>[h.id,s.habitLog[h.id]]));}
  }
  if(out.assets&&pickWhole('assets')&&d.pnlHistory)out.pnlHistory=d.pnlHistory;
  out.baseCurrency=d.baseCurrency||(d.settings&&d.settings.baseCurrency)||null;
  return out;
}
