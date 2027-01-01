// DEBTS: money between people. The ledger, then the page, the person sheet and the form.
// Every lend and repayment is an editable entry; a debt's amount is the sum of its lends.
function debtById(id){return (state.debts||[]).find(d=>d.id===id);}
function debtSum(list){return (list||[]).reduce((s,e)=>s+num(e&&e.amount),0);}
function debtPaid(d){return debtSum(d.payments);}
function debtDone(d){return debtRemaining(d)<=.005;}

// LEDGER
function debtLedger(d){
  if(!d)return [];
  if(!Array.isArray(d.lendHistory)||!d.lendHistory.length){
    d.lendHistory=[{id:uid(),amount:num(d.amount),note:d.note||null,
      date:d.lentDate||(d.date?String(d.date).split('T')[0]:todayStr()),account:null,linkId:null}];
  }
  return d.lendHistory;
}
function recalcDebtAmount(d){if(d&&Array.isArray(d.lendHistory)&&d.lendHistory.length)d.amount=debtSum(d.lendHistory);}
// Give every debt its opening entry. Idempotent.
function migrateDebtLedgers(){(state.debts||[]).forEach(d=>{if(d)debtLedger(d);});}
function debtEntryList(d,kind){return kind==='pay'?(d.payments||[]):debtLedger(d);}
// Lending takes money out of the account, repayment brings it back; borrowing mirrors both.
function debtCashDir(isOwed,kind){return (kind==='pay')===isOwed?'in':'out';}
function debtLegNote(d,kind){
  const owed=d.type==='owed',who=d.name||'someone';
  if(kind==='pay')return owed?who+' repaid':'Repaid '+who;
  return owed?'Lent to '+who:'Borrowed from '+who;
}
function applyDebtCash(d,entry,kind){
  const acct=entry.account&&state.assets.find(x=>x.id===entry.account),amt=num(entry.amount);
  if(!acct||!amt)return;
  const dir=debtCashDir(d.type==='owed',kind);
  if(!entry.linkId)entry.linkId=uid();
  applyCashLegBalance(acct,amt,dir);
  pushCashLeg(acct,amt,dir,entry.date||todayStr(),entry.linkId,debtLegNote(d,kind));
}
function reverseDebtCash(d,entry,kind){
  if(!entry.account||!entry.linkId)return;
  const acct=state.assets.find(x=>x.id===entry.account),stable=acct&&isStablecoin(acct);
  if(stable)reconcileLedger(acct);
  if(acct)applyCashLegBalance(acct,num(entry.amount),debtCashDir(d.type==='owed',kind)==='in'?'out':'in');
  state.transactions=(state.transactions||[]).filter(t=>!(t.linkId===entry.linkId&&t.transfer));
  // A stablecoin's balance is its quantity; replay once the leg is gone.
  if(stable)recalcAssetFromTransactions(acct);
}
// Why this account cannot take the entry, or null.
function debtCashError(d,acct,amount,kind){
  const blocked=cashLegBlocked(acct);if(blocked)return blocked;
  if(!acct||debtCashDir(d.type==='owed',kind)==='in')return null;
  const have=isStablecoin(acct)?getAssetCurrentValue(acct):num(acct.value);
  return have+1e-9<amount?acct.name+' only has '+fmt(have):null;
}
function debtAccount(choice){return choice&&choice!==CASH_NONE?resolveCashAccount(choice):null;}

// INTEREST
// Charged on the balance actually outstanding over each stretch: lends and repayments
// form one dated timeline. A settled debt stops accruing until more is lent.
function accruedBasis(d){
  if(!d||!d.interest||!d.interest.enabled)return '';
  const moves=((d.payments||[]).filter(p=>p&&num(p.amount)>0).length)
    +((d.lendHistory||[]).filter(h=>h&&num(h.amount)>0).length>1?1:0);
  if(!moves)return '';
  const paid=(d.payments||[]).reduce((x,p)=>x+num(p&&p.amount),0);
  const bal=Math.max(0,num(d.amount)-paid);
  if(bal<=0)return 'Stopped when the balance reached zero';
  return 'Charged on the balance as it changed, now '+fmt(bal)+', not the full '+fmt(num(d.amount));
}
function calcAccrued(d,asOf){
  if(!d||!d.interest||!d.interest.enabled)return 0;
  const lentD=d.lentDate?parseDay(d.lentDate):new Date(d.date);
  const startDate=(d.interest.chargeFrom==='due'&&d.due)?parseDay(d.due):lentD;
  const now=asOf?new Date(asOf):new Date();
  if(isNaN(startDate)||now<=startDate)return 0;
  const type=d.interest.type;
  if(type!=='flat'&&type!=='pct')return 0;
  const per={day:365,week:52,month:12,year:1}[d.interest.freq||'month']||12;
  const periodDays=365/per;
  const flat=parseFloat(d.interest.flatAmount)||0;
  const rate=(parseFloat(d.interest.rate)||0)/100;

  // lendHistory is the breakdown only when it sums to d.amount; otherwise the whole
  // amount counts from the start.
  const lends=(d.lendHistory||[]).filter(h=>h&&num(h.amount)>0)
    .map(h=>({t:h.date?parseDay(h.date):lentD,delta:num(h.amount)}))
    .filter(h=>!isNaN(h.t));
  const lendSum=lends.reduce((x,h)=>x+h.delta,0);
  const opens=(lends.length&&Math.abs(lendSum-num(d.amount))<0.01)
    ? lends : [{t:startDate,delta:num(d.amount)}];
  const events=opens.concat((d.payments||[]).filter(p=>p&&num(p.amount)>0)
      .map(p=>({t:p.date?parseDay(p.date):startDate,delta:-num(p.amount)}))
      .filter(p=>!isNaN(p.t)))
    .sort((a,b)=>a.t-b.t);

  let principal=0,accrued=0,cursor=startDate;
  const settle=()=>{ if(principal<1e-9)principal=0; };
  // Everything up to the start date is the opening balance.
  events.forEach(e=>{ if(e.t<=startDate)principal+=e.delta; });
  settle();
  const charge=(from,to,bal)=>{
    if(bal<=0||to<=from)return;
    const periods=((to-from)/864e5)/periodDays;
    if(type==='flat'){ accrued+=flat*periods; return; }
    // Unpaid interest compounds too.
    if(d.interest.compound){ accrued+=(bal+accrued)*(Math.pow(1+rate,periods)-1); return; }
    accrued+=bal*rate*periods;
  };
  for(const e of events){
    if(e.t<=startDate)continue;
    // Future-dated entries have not happened yet.
    if(e.t>=now)break;
    charge(cursor,e.t,principal);
    cursor=e.t;
    principal+=e.delta;
    settle();
  }
  charge(cursor,now,principal);
  return accrued;
}
function debtHasInterest(d){return !!(d.interest&&d.interest.enabled);}
function debtRate(i){
  const per={day:'day',week:'week',year:'year',yearly:'year'}[i.freq]||'month';
  return (i.type==='flat'?fmt(i.flatAmount):num(i.rate)+'%')+' a '+per;
}
// The whole arrangement in one sentence.
function debtInterestSay(d){
  if(!debtHasInterest(d))return '';
  const i=d.interest,rate=debtRate(i),fromDue=i.chargeFrom==='due'&&d.due,start=fromDue?d.due:d.lentDate||d.date;
  const acc=calcAccrued(d),since=fmtDayShort(start),flat=i.type==='flat';
  if(parseDay(start)>new Date())return `Interest of ${rate} starts on ${since}${fromDue?', if it is still unpaid':''}.`;
  if(num(d.amount)-debtPaid(d)<=.005)return `Interest was ${rate} and stopped when it was paid off. It came to ${fmt(acc)}.`;
  return `Interest is ${rate}${flat?'':i.compound?' on what is left, with unpaid interest added on':' on what is left'}, counted from ${since}. So far that is ${fmt(acc)}.`;
}

// PEOPLE AND DATES IN WORDS
function debtInitials(name){
  const words=(stripParens(name)||String(name||'')).split(/\s+/).map(w=>(w.match(/[\p{L}\p{N}]/u)||[''])[0]).filter(Boolean);
  return words.slice(0,2).join('').toUpperCase()||'?';
}
// The same quiet tint for a person everywhere, taken from the name.
function debtHue(name){let h=0;for(const c of String(name||'').trim().toLowerCase())h=(h*31+c.charCodeAt(0))>>>0;return h%360;}
function debtMark(name){return `<span class="who" style="--h:${debtHue(name)}" aria-hidden="true">${esc(debtInitials(name))}</span>`;}
function dueDays(d){return d.due?Math.round((parseDay(String(d.due).slice(0,10))-parseDay(todayStr()))/864e5):null;}
function debtLate(d){const n=dueDays(d);return n!==null&&n<0&&!debtDone(d);}
function daySpan(n){return n<=60?plural(n,'day'):n<=730?plural(Math.round(n/30.4),'month'):plural(Math.round(n/365),'year');}
function dueWords(d){
  const n=dueDays(d);
  if(n===null)return 'No due date';
  if(n<0)return daySpan(-n)+' overdue';
  return n===0?'Due today':n===1?'Due tomorrow':'Due in '+daySpan(n);
}
function lastPaid(d){return (d.payments||[]).map(p=>String(p.date||'')).sort().pop()||'';}

const DEBT_SIDES={owed:'Owed to you',iowe:'You owe'};
const DEBT_ICO={out:'M7 17 17 7M8 7h9v9',in:'M17 7 7 17M16 17H7V8',pct:'M19 5 5 19M7.5 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M16.5 14.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  pair:'M9 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M3 19a6 6 0 0 1 12 0M16 5.4a3.2 3.2 0 0 1 0 5.8M18 14.2a6 6 0 0 1 3 4.8',done:'m5 12.5 4.5 4.5L19 7.5',chev:'m6 9 6 6 6-6',share:'M12 15V4M8 7.5 12 3.5l4 4M5 13v4.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V13',
  edit:'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4',bin:'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5a7.5 7.5 0 0 1 15 0'};
function debtIco(name,size){return `<svg viewBox="0 0 24 24" width="${size||20}" height="${size||20}" fill="none" stroke="currentColor" aria-hidden="true"><path d="${DEBT_ICO[name]}"/></svg>`;}

// THE PAGE
const DEBT_EASE='cubic-bezier(.22,1,.36,1)';
const DEBT_SORT_LBL={amount:'Amount',due:'Due date',interest:'Interest',name:'Name'};
const DEBT_FILTERS={late:debtLate,interest:debtHasInterest,nodue:d=>!d.due&&!debtDone(d)};
let debtFilter=null,_debtDoneOpen=false,_debtFresh=null,_debtBarSeen=false;
const _debtBarW={owed:0,iowe:0},_debtOthers={owed:0,iowe:0};

function renderDebts(){
  const any=state.debts.length>0,focus=document.activeElement;
  el('debtsBox').hidden=el('debtShareBtn').hidden=!any;el('debtEmpty').hidden=any;el('page-debts').classList.toggle('none',!any);
  if(any){
    renderDebtBalance();renderDebtTools();
    const n={owed:renderDebtList('owed'),iowe:renderDebtList('iowe')};
    el('debtsBox').dataset.side=activeDebtTab;
    document.querySelectorAll('.debt-seg button').forEach(b=>{const on=b.dataset.side===activeDebtTab;
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.lastElementChild.textContent=n[b.dataset.side];});
    attachContextMenu(el('debtsBox'),'.debt-row',openDebtContextMenu);
  }
  renderSharedAsks();
  // The keyboard stays on the row or chip that was just drawn again.
  const twin=n=>n&&!n.isConnected&&n.getAttribute('onclick')&&[...document.querySelectorAll('#debtsBox [onclick]')].find(x=>x.getAttribute('onclick')===n.getAttribute('onclick')),same=twin(focus);
  if(same)same.focus({preventScroll:true});
  lastFocus=twin(lastFocus)||lastFocus;
  if(el('debtDetailModal').classList.contains('open'))renderDebtDetail();
}

// What was just saved lights up once, wherever it is drawn.
function markDebtFresh(id){_debtFresh=id;setTimeout(()=>{if(_debtFresh===id)_debtFresh=null;},900);}

// Both sides on one bar that meets in the middle, a piece per person, biggest nearest the centre.
function renderDebtBalance(){
  const to=debtSideTotal('owed'),ti=debtSideTotal('iowe'),net=to-ti,top=Math.max(to,ti);
  animateNum('debtNet',net,v=>(v<0&&!state.settings.hideBalance?'\u2212':'')+fmt(Math.abs(v)));
  el('debtNetLbl').textContent=top>.005?'If everyone settled up today':'Everyone is settled';
  el('debtNetSay').textContent=top<=.005?'Nothing is owed either way':Math.abs(net)<.005?'Both sides are even'
    :net>0?(ti>.005?'You are owed more than you owe':'All of it is coming to you'):to>.005?'You owe more than you are owed':'All of it is yours to pay';
  [['owed',to],['iowe',ti]].forEach(([side,total])=>{
    const people=state.debts.filter(d=>d.type===side&&!debtDone(d)).map(d=>({d,v:debtRemaining(d)})).sort((a,b)=>b.v-a.v);
    const late=people.filter(x=>debtLate(x.d)).reduce((s,x)=>s+x.v,0);
    paintDebtSide(side,DEBT_SIDES[side],total,`<span>${plural(new Set(people.map(x=>x.d.name)).size,'person','people')}</span>${late?`<span class="red">${esc(fmt(late))} overdue</span>`:''}`);
    // Slivers too thin to read or touch share one piece.
    const big=people.filter((x,i)=>i<7&&x.v/total>.03).length,shown=people.slice(0,people.length-big>1?big:people.length),rest=people.slice(shown.length),others=_debtOthers[side]=rest.reduce((s,x)=>s+x.v,0),w=top>0?total/top*100:0,half=el('debtHalf_'+side);
    half.style.width=w+'%';
    half.innerHTML=shown.map(({d,v})=>`<span class="sg" data-id="${esc(d.id)}" style="flex-grow:${(v/total*1000).toFixed(2)}"><b>${esc(debtInitials(d.name))}</b></span>`).join('')
      +(rest.length?`<span class="sg" data-more="${rest.length}" style="flex-grow:${(others/total*1000).toFixed(2)}"><b>+${rest.length}</b></span>`:'');
    const was=_debtBarW[side];_debtBarW[side]=w;
    if(_debtBarSeen&&was&&w&&Math.abs(was-w)>.2&&!motionOff())half.animate([{transform:`scaleX(${was/w})`},{transform:'none'}],{duration:420,easing:DEBT_EASE});
  });
  const bar=el('debtBar');
  bar.setAttribute('aria-label',`Owed to you ${fmt(to)}, you owe ${fmt(ti)}`);
  bar.classList.toggle('draw',!_debtBarSeen);if(bar.offsetParent)_debtBarSeen=true;bindDebtBar(bar);
}
function paintDebtSide(side,label,amount,sub){
  const box=el('debtSide_'+side);box._rest={label,amount,sub};
  box.querySelector('.side-lbl').textContent=label;box.querySelector('b').textContent=fmt(amount);box.querySelector('small').innerHTML=sub;
}
// While the bar is read, the heading above it names that person; null puts the total back.
function readDebtBar(seg){
  const bar=el('debtBar');if(bar._seg===seg)return;bar._seg=seg;
  markDebtPart(seg);
  ['owed','iowe'].forEach(side=>{
    const box=el('debtSide_'+side),r=box._rest;
    if(!seg||seg.parentNode.id!=='debtHalf_'+side){paintDebtSide(side,r.label,r.amount,r.sub);return;}
    const d=debtById(seg.dataset.id);
    paintDebtSide(side,d?d.name:plural(+seg.dataset.more,'other person','other people'),d?debtRemaining(d):_debtOthers[side],d?`<span class="${debtLate(d)?'red':''}">${dueWords(d)}</span>`:'');
    box._rest=r;
  });
}
// A person's piece of the bar and their row light up together.
function markDebtPart(seg){
  el('debtBar').classList.toggle('reading',!!seg);
  document.querySelectorAll('#debtBar .sg').forEach(s=>s.classList.toggle('on',s===seg));
  document.querySelectorAll('#debtsBox .debt-row').forEach(r=>r.classList.toggle('at',!!seg&&r.dataset.debtId===seg.dataset.id));
}
function bindDebtBar(bar){
  if(bar._bound)return;bar._bound=true;
  document.querySelectorAll('.debt-list').forEach(l=>{
    l.addEventListener('pointerover',e=>{const r=e.pointerType==='mouse'&&e.target.closest('.debt-row');markDebtPart(r?[...bar.querySelectorAll('.sg')].find(s=>s.dataset.id===r.dataset.debtId):null);});
    l.addEventListener('pointerleave',()=>markDebtPart(null));
  });
  let x0=0,moved=false;
  const at=e=>{const r=bar.getBoundingClientRect(),n=document.elementFromPoint(e.clientX,r.top+r.height/2);return n&&n.closest('#debtBar .sg');};
  bar.addEventListener('pointerdown',e=>{x0=e.clientX;moved=false;if(e.pointerType!=='mouse')readDebtBar(at(e));});
  bar.addEventListener('pointermove',e=>{if(Math.abs(e.clientX-x0)>8)moved=true;readDebtBar(at(e));});
  ['pointerleave','pointercancel'].forEach(t=>bar.addEventListener(t,()=>readDebtBar(null)));
  bar.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')readDebtBar(null);});
  bar.addEventListener('click',e=>{const s=at(e);if(s&&s.dataset.id&&!(moved&&e.pointerType!=='mouse'))openDebtDetail(s.dataset.id);});
  // A drag along the bar is not a swipe to the next page.
  ['touchstart','touchmove','touchend'].forEach(t=>bar.addEventListener(t,e=>e.stopPropagation(),{passive:true}));
}

function renderDebtTools(){
  const wrap=el('debtSortWrap');
  if(wrap.dataset.v!==debtSort){
    wrap.dataset.v=debtSort;
    buildCustomSelect('debtSortWrap',Object.entries(DEBT_SORT_LBL).map(([value,label])=>({value,label})),debtSort,setDebtSort);
  }
  el('cst-debtSortWrap').setAttribute('aria-label','Sort by '+DEBT_SORT_LBL[debtSort].toLowerCase());
  const n=k=>state.debts.filter(DEBT_FILTERS[k]).length,acc=state.debts.filter(debtHasInterest).reduce((s,d)=>s+calcAccrued(d),0);
  const chips=[['late','Overdue',n('late')],['interest','Interest',acc>0?fmt(acc):n('interest')],['nodue','No due date',n('nodue')]].filter(([k])=>n(k));
  if(debtFilter&&!n(debtFilter))debtFilter=null;
  el('debtChips').innerHTML=chips.map(([k,l,v])=>`<button class="freq-btn${debtFilter===k?' active':''}" aria-pressed="${debtFilter===k}" onclick="setDebtFilter('${k}')">${l} <span>${esc(v)}</span></button>`).join('');
  el('debtTools').classList.toggle('chips',chips.length>0);
  el('debtChips').onscroll=e=>updateScrollHint(e.target);updateScrollHint(el('debtChips'));
  el('debtSearchX').hidden=!debtQuery;el('debtSearch').parentElement.classList.toggle('typed',!!el('debtSearch').value);
}
// Rows slide to their new place after a sort or a filter, and new ones fade in.
function moveDebtRows(){
  const rows=()=>motionOff()?[]:[...document.querySelectorAll('#debtsBox .debt-row')].filter(r=>r.offsetParent),was=new Map(rows().map(r=>[r.dataset.debtId,r.getBoundingClientRect().top]));
  renderDebts();
  rows().forEach(r=>{
    const from=was.get(r.dataset.debtId),dy=from-r.getBoundingClientRect().top;
    if(dy!==0)r.animate(from===undefined?[{opacity:0},{}]:[{transform:`translateY(${dy}px)`},{transform:'none'}],{duration:280,easing:DEBT_EASE});
  });
}
function setDebtSort(v){debtSort=state.settings.debtSort=el('debtSortWrap').dataset.v=v;saveState();haptic('tap');moveDebtRows();}
// Tapping the chip again clears it. If only the other side has any, go there.
function setDebtFilter(k){
  debtFilter=debtFilter===k?null:k;haptic('tap');
  const other=activeDebtTab==='owed'?'iowe':'owed';
  if(debtFilter&&!debtFound(activeDebtTab).length&&debtFound(other).length){setDebtTab(other);return;}
  moveDebtRows();
}
function onDebtSearch(){debtQuery=el('debtSearch').value.trim().toLowerCase();renderDebts();}
function clearDebtSearch(){el('debtSearch').value='';onDebtSearch();el('debtSearch').focus();}
function setDebtTab(side){activeDebtTab=state.settings.activeDebtTab=side;saveState();haptic('tap');renderDebts();}
function toggleDebtDone(){_debtDoneOpen=!_debtDoneOpen;haptic('tap');moveDebtRows();}

function debtFound(side){
  return state.debts.filter(d=>d.type===side&&(!debtFilter||DEBT_FILTERS[debtFilter](d))
    &&(!debtQuery||(d.name||'').toLowerCase().includes(debtQuery)||(d.note||'').toLowerCase().includes(debtQuery)));
}
// Overdue people first, except when looking someone up by name.
function sortDebts(list){
  const by={amount:(a,b)=>debtRemaining(b)-debtRemaining(a),interest:(a,b)=>calcAccrued(b)-calcAccrued(a),name:(a,b)=>(a.name||'').localeCompare(b.name||''),
    due:(a,b)=>(a.due?0:1)-(b.due?0:1)||String(a.due||'').localeCompare(String(b.due||''))}[debtSort];
  return [...list].sort((a,b)=>(debtSort==='name'?0:debtLate(b)-debtLate(a))||by(a,b));
}
function renderDebtList(side){
  const found=debtFound(side),live=sortDebts(found.filter(d=>!debtDone(d))),done=sortDebts(found.filter(debtDone));
  const looking=!!(debtQuery||debtFilter),open=looking||_debtDoneOpen;
  let html=live.map(debtRow).join('');
  if(!live.length&&!(looking&&done.length))html=debtNone(side,looking,done.length);
  if(done.length)html+=(looking?'':`<button class="debt-done" aria-expanded="${open}" onclick="toggleDebtDone()">${debtIco('done',18)}<span>${done.length} settled</span>${debtIco('chev',16)}</button>`)+(open?done.map(debtRow).join(''):'');
  el('debtList_'+side).innerHTML=html;
  return found.length-(looking?0:done.length);
}
function debtNone(side,looking,settled){
  if(looking){
    const other=side==='owed'?'iowe':'owed',n=debtFound(other).length;
    return `<div class="debt-none"><p>${debtQuery?`Nobody here matches \u201c${esc(debtQuery)}\u201d`:'Nobody here'}</p>${n?`<button class="link-btn to-other" onclick="setDebtTab('${other}')">${n} on the other side</button>`:''}</div>`;
  }
  const say=settled?(side==='owed'?'Everyone has paid you back':'You have paid everyone back'):side==='owed'?'Nobody owes you anything':'You owe nobody anything';
  return `<div class="debt-none"><p>${say}</p><button class="link-btn" onclick="openAddDebt('${side}')">${side==='owed'?'Add money you lent':'Add money you borrowed'}</button></div>`;
}
function debtRow(d){
  const done=debtDone(d),late=debtLate(d),paid=debtPaid(d),acc=calcAccrued(d),total=num(d.amount)+acc,wait=isPendingSync('debts',d.id);
  const joint=d.shared?`<span class="debt-joint" role="img" aria-label="Shared with ${esc(sharedName(d))}">${debtIco('pair',16)}</span>`:'';
  const since=d.lentDate?(d.type==='owed'?'lent ':'borrowed ')+fmtDayShort(d.lentDate):'',why=d.note?`<i>${esc(d.note)}</i>${since?`<span> \u00b7 ${since}</span>`:''}`:`<span>${since.charAt(0).toUpperCase()+since.slice(1)}</span>`;
  const last=lastPaid(d),when=done?(last?'Paid '+fmtDayShort(last):'Settled'):dueWords(d);
  const line=done?'':esc([paid?fmt(paid)+(acc>.005?' paid':' of '+fmt(total)+' paid'):'',acc>.005?fmt(acc)+' interest':''].filter(Boolean).join(', '))
    +(debtHasInterest(d)?`<span class="debt-rate">${acc>.005?' at ':'Interest '}${esc(debtRate(d.interest))}</span>`:'');
  return `<button class="debt-row${done?' done':''}${wait?' unsynced':''}${_debtFresh===d.id?' fresh':''}" data-debt-id="${esc(d.id)}" onclick="openDebtDetail('${jsAttr(d.id)}')">${wait?pendingBadge():''}${debtMark(d.name)}`
    +`<span class="debt-who"><b>${esc(d.name)}${joint}</b><small>${why}</small></span>`
    +`<span class="debt-amt"><b class="num">${esc(fmt(done?paid:debtRemaining(d)))}</b><small class="${late?'late':''}">${esc(when)}</small></span>`
    +(line?`<span class="debt-line">${paid?`<i class="debt-track"><i style="transform:scaleX(${Math.min(1,paid/total).toFixed(4)})"></i></i>`:''}<small class="num">${line}</small></span>`:'')+'</button>';
}

// THE PERSON SHEET
let viewingDebtId=null;
const debtMove={kind:null,acct:null,all:false};
function openDebtDetail(id,move){
  const d=debtById(id);if(!d)return;
  viewingDebtId=id;closeDebtMove();
  // Fresh sheet: the figure stands still and the paid line draws from zero.
  lastNum.debtLeftAmt=debtRemaining(d);el('debtPaidFill').style.transform='scaleX(0)';void el('debtPaidFill').offsetWidth;
  renderDebtDetail();openModal('debtDetailModal');
  const box=el('debtPath');box.classList.remove('draw');void box.offsetWidth;box.classList.add('draw');
  if(move)openDebtMove(move);
}
// The edit form stacks on top, so closing it returns here.
function openDebtDetailEdit(){openDebtEdit(viewingDebtId);}
function renderDebtDetail(){
  const d=debtById(viewingDebtId);if(!d)return;
  const owed=d.type==='owed',acc=calcAccrued(d),paid=debtPaid(d),left=debtRemaining(d),done=debtDone(d),total=num(d.amount)+acc,last=lastPaid(d);
  el('debtDetailTitle').textContent=d.name;
  el('debtDetailMark').innerHTML=debtMark(d.name);
  el('debtDetailSub').textContent=[owed?(done?'Owed you':'Owes you'):done?'You owed':'You owe',d.note].filter(Boolean).join(' \u00b7 ');
  el('debtLeftLbl').innerHTML=done?debtIco('done',16)+'All paid back':owed?'Left to get back':'Left to pay back';
  el('debtLeftLbl').classList.toggle('done',done);
  animateNum('debtLeftAmt',done?0:left);
  const due=el('debtLeftDue'),n=dueDays(d);
  due.classList.toggle('late',debtLate(d));
  due.textContent=done?(last?'Last payment '+fmtDayShort(last):'Settled'):n===null?'No due date':`${dueWords(d)}, ${fmtDayShort(String(d.due).slice(0,10))}`;
  const pct=total>0?Math.min(1,paid/total):0;
  el('debtPaidFill').style.transform=`scaleX(${pct.toFixed(4)})`;
  el('debtPaidTxt').textContent=paid?`${fmt(paid)} paid back, ${pct>=1?100:Math.floor(pct*100)}%`:'Nothing paid back yet';
  el('debtPaidOf').textContent='of '+fmt(total);
  el('debtIntSay').textContent=debtInterestSay(d);el('debtIntSay').hidden=!debtHasInterest(d);
  el('debtPayBtn').hidden=done;renderDebtShared(d);
  const lend=el('debtLendBtn');lend.textContent=owed?(done?'Lend again':'Lend more'):done?'Borrow again':'Borrow more';lend.className=done?'submit-btn':'ghost-btn';
  drawDebtPath(d);renderDebtTimeline(d,acc,left);
}
// Newest first, each entry with what was left after it. Interest to date closes the sum.
function renderDebtTimeline(d,acc,left){
  const owed=d.type==='owed',rows=[...debtLedger(d).map((e,i)=>({e,i,kind:'lend'})),...(d.payments||[]).map((e,i)=>({e,i,kind:'pay'}))]
    .filter(r=>r.e).sort((a,b)=>String(a.e.date||'').localeCompare(String(b.e.date||''))||(a.kind==='lend'?0:1)-(b.kind==='lend'?0:1)||a.i-b.i);
  let run=0,lends=0;
  rows.forEach(r=>{run+=(r.kind==='lend'?1:-1)*num(r.e.amount);r.left=run;r.first=r.kind==='lend'&&!lends++;});
  // Paid down to nothing but the interest is not settled yet.
  const after=r=>r.left>.005?fmt(r.left)+' left':acc+r.left>.005&&!debtDone(d)?'Only interest left':'Settled';
  const word=r=>r.kind==='pay'?(owed?'Paid back':'You paid'):(owed?'Lent':'Borrowed')+(r.first?'':' more');
  el('debtTimeline').innerHTML=(acc>.005?`<li class="tl"><div class="tl-in"><span class="tl-dot">${debtIco('pct',16)}</span><span class="tl-main"><b>Interest so far</b><small>${esc(debtRate(d.interest))}</small></span><span class="tl-amt"><b class="num">${esc(fmt(acc))}</b><small class="num">${esc(fmt(left))} left</small></span></div></li>`:'')
    +rows.reverse().map(r=>{
      const e=r.e,dir=debtCashDir(owed,r.kind),a=e.account&&state.assets.find(x=>x.id===e.account);
      return `<li class="tl${_debtFresh===e.id?' fresh':''}" data-e="${esc(e.id)}"><button class="tl-in" onclick="openDebtEntry('${jsAttr(d.id)}','${r.kind}','${jsAttr(e.id)}')"><span class="tl-dot ${dir}">${debtIco(dir,16)}</span>`
        +`<span class="tl-main"><b>${word(r)}</b><small>${esc((e.date?fmtDayShort(String(e.date).slice(0,10)):'No date')+(a?(dir==='in'?' \u00b7 into ':' \u00b7 from ')+a.name:''))}</small>${e.note?`<small class="tl-note">${esc(e.note)}</small>`:''}</span>`
        +`<span class="tl-amt"><b class="num">${esc(fmt(e.amount))}</b><small class="num">${esc(after(r))}</small></span><span class="sr-only">Edit</span></button></li>`;}).join('');
}

// WHAT WAS LEFT, DAY BY DAY
// Straight down at a repayment, up at a lend, and a slope where interest runs.
const debtPath={pts:[],xy:[],at:-1};
function debtPathPoints(d){
  // A day counts from noon, so an entry made this morning would sit in the future.
  const now=Date.now(),day=e=>String(e.date||d.lentDate||d.date).slice(0,10),all=[...debtLedger(d).map(e=>({e,sign:1})),...(d.payments||[]).map(e=>({e,sign:-1}))]
    .filter(m=>m.e&&num(m.e.amount)&&day(m.e)<=todayStr()).map(m=>({id:m.e.id,t:Math.min(now,+parseDay(day(m.e))),by:m.sign*num(m.e.amount)}))
    .sort((a,b)=>a.t-b.t||b.by-a.by);
  if(!all.length||now-all[0].t<3*864e5||(all.length<2&&calcAccrued(d)<=.005))return [];
  const pts=[];let base=0,id=null;
  const add=t=>pts.push({t,id,v:Math.max(0,base+calcAccrued(d,t))});
  all.forEach((m,i)=>{
    if(i)add(m.t);
    base+=m.by;id=m.id;add(m.t);
    const to=i+1<all.length?all[i+1].t:now,n=debtHasInterest(d)?Math.min(24,Math.floor((to-m.t)/(4*864e5))):0;
    for(let k=1;k<=n;k++)add(m.t+(to-m.t)*k/(n+1));
  });
  pts.push({t:now,id,v:debtRemaining(d)});
  return pts;
}
function drawDebtPath(d){
  const box=el('debtPath'),pts=debtPathPoints(d),top=Math.max(...pts.map(p=>p.v),1);
  box.hidden=!pts.length;readDebtPath(-1);debtPath.pts=pts;if(!pts.length)return;
  const w=box.clientWidth||320,h=box.clientHeight||88,span=pts[pts.length-1].t-pts[0].t;
  const xy=debtPath.xy=pts.map(p=>[(p.t-pts[0].t)/span*(w-5),6+(1-p.v/top)*(h-8)]),line='M'+xy.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L');
  box.dataset.side=d.type;
  box.querySelector('svg').setAttribute('viewBox',`0 0 ${w} ${h}`);
  box.querySelector('.dp-line').setAttribute('d',line);box.querySelector('.dp-fill').setAttribute('d',`${line}V${h}H0Z`);
  el('debtPathFrom').textContent=fmtDayShort(new Date(pts[0].t).toISOString());
  readDebtPath(-1);
}
// The point under the finger, named beside the title and in the list below; -1 lets go.
function readDebtPath(i){
  const box=el('debtPath'),p=debtPath.pts[i],[x,y]=debtPath.xy[p?i:debtPath.xy.length-1]||[0,0];debtPath.at=i;
  box.classList.toggle('on',!!p);
  box.querySelector('.dp-dot').style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;box.querySelector('.dp-hair').style.transform=`translateX(${x.toFixed(1)}px)`;
  el('debtPathRead').textContent=p?`${p.v>.005?fmt(p.v)+' left':'Settled'}, ${fmtDayShort(new Date(p.t).toISOString())}`:'';
  document.querySelectorAll('#debtTimeline .tl').forEach(n=>n.classList.toggle('at',!!p&&n.dataset.e===p.id));
}
function bindDebtPath(){
  const box=el('debtPath');let down=false;
  // Of two points on one day, the later one: what was left once it was paid.
  const read=e=>{const x=e.clientX-box.getBoundingClientRect().left;let b=0;debtPath.xy.forEach((p,i)=>{if(Math.abs(p[0]-x)<=Math.abs(debtPath.xy[b][0]-x))b=i;});if(b!==debtPath.at)readDebtPath(b);};
  const off=()=>{down=false;readDebtPath(-1);};
  box.addEventListener('pointerdown',e=>{down=true;box.setPointerCapture(e.pointerId);haptic('tap');read(e);});
  box.addEventListener('pointermove',e=>{if(down||e.pointerType==='mouse')read(e);});
  box.addEventListener('pointerup',e=>{down=false;if(e.pointerType!=='mouse')off();});
  ['pointercancel','pointerleave'].forEach(t=>box.addEventListener(t,off));
  new ResizeObserver(()=>{const d=debtById(viewingDebtId);if(d&&el('debtDetailModal').classList.contains('open'))drawDebtPath(d);}).observe(box);
}
bindDebtPath();

// Record a payment or lend more, in place under the summary.
function openDebtMove(kind){
  const d=debtById(viewingDebtId);if(!d)return;
  const owed=d.type==='owed',dirIn=debtCashDir(owed,kind)==='in',pay=kind==='pay';
  Object.assign(debtMove,{kind,acct:CASH_NONE,all:false});
  el('debtMoveTitle').textContent=pay?(owed?'They paid you':'You paid them'):owed?'Lend more':'Borrow more';
  el('debtMoveAmt').value=el('debtMoveNote').value='';el('debtMoveDate').value=todayStr();
  resetMoneyCcy(['debtMoveAmt']);bindMoneyCcy('debtMoveAmt','debtMoveAmtCcyWrap',syncDebtMove);
  el('debtMoveAcctLbl').textContent=dirIn?'Received into':'Paid from';
  buildDebtAcctSelect('debtMoveAcctWrap',CASH_NONE,v=>{debtMove.acct=v;});
  el('debtMoveAll').hidden=!pay;
  clearDebtErrs();
  el('debtMoves').hidden=true;el('debtMoveForm').hidden=false;
  syncDebtMove();haptic('tap');
  setTimeout(()=>{el('debtMoveForm').scrollIntoView({block:'nearest',behavior:motionOff()?'auto':'smooth'});el('debtMoveAmt').focus({preventScroll:true});},60);
}
function closeDebtMove(focus){
  const kind=debtMove.kind;debtMove.kind=null;
  el('debtMoveForm').hidden=true;el('debtMoves').hidden=false;
  if(focus)el(kind==='lend'||el('debtPayBtn').hidden?'debtLendBtn':'debtPayBtn').focus({preventScroll:true});
}
function debtMoveAmount(d){return debtMove.all?debtRemaining(d):moneyBase('debtMoveAmt');}
function fillDebtMoveAll(){setMoneyField('debtMoveAmt',debtRemaining(debtById(viewingDebtId)));debtMove.all=true;haptic('tap');syncDebtMove();}
// What will be left, as it is typed.
function syncDebtMove(){
  const d=debtById(viewingDebtId),amt=num(debtMoveAmount(d)),left=debtRemaining(d),after=left+(debtMove.kind==='pay'?-amt:amt),hint=el('debtMoveHint');
  el('debtMoveAll').classList.toggle('active',debtMove.all);
  hint.textContent=amt<=0?`${fmt(left)} is left now`:after<-.005?`That is more than the ${fmt(left)} left`:after<=.005?'That settles it':`${fmt(after)} will be left`;
  hint.classList.toggle('red',after<-.005);
}
function saveDebtMove(){
  const d=debtById(viewingDebtId);if(!d)return;
  if(debtShared(d))return saveSharedMove(d);
  const kind=debtMove.kind,pay=kind==='pay',typed=num(el('debtMoveAmt').value),left=debtRemaining(d),amt=debtMoveAmount(d);
  if(Math.round(typed*100)<=0){debtErr('debtMoveAmt',typed<0?'The amount cannot be negative':'Enter an amount');return;}
  if(pay&&amt>left+.001){debtErr('debtMoveAmt');return;}   // the hint already says why
  const acct=debtAccount(debtMove.acct),err=debtCashError(d,acct,amt,kind);
  if(err){debtErr('debtMoveAcctWrap',err);return;}
  const entry={id:uid(),amount:amt,date:el('debtMoveDate').value||todayStr(),note:el('debtMoveNote').value.trim()||null,account:acct?acct.id:null,linkId:null};
  if(pay)(d.payments=d.payments||[]).push(entry);else debtLedger(d).push(entry);
  applyDebtCash(d,entry,kind);recalcDebtAmount(d);
  closeDebtMove(true);markDebtFresh(entry.id);saveState();renderAll();renderDebtDetail();haptic('success');
  toast(debtDone(d)?stripParens(d.name)+' is settled':(pay?'Payment recorded':'Added')+(acct?(debtCashDir(d.type==='owed',kind)==='in'?', into ':', from ')+acct.name:''),'success');
}
// On a shared debt the same form sends a request; it counts once they say yes.
async function saveSharedMove(d){
  const kind=debtMove.kind,amt=debtMoveAmount(d),who=sharedName(d),s=sharedRow(d.shared.id);
  if(Math.round(num(el('debtMoveAmt').value)*100)<=0){debtErr('debtMoveAmt','Enter an amount');return;}
  if(s&&s.status==='pending'){debtErr('debtMoveAmt',who+' has not accepted this debt yet');return;}
  const waiting=kind==='pay'?sharedPending(d,'pay').reduce((n,e)=>n+Number(e.amount),0)*d.shared.rate:0;
  if(kind==='pay'&&amt+waiting>debtRemaining(d)+.001){debtErr('debtMoveAmt',waiting?fmt(waiting)+' is already waiting for an answer':'');return;}
  const acct=debtAccount(debtMove.acct),err=debtCashError(d,acct,amt,kind);
  if(err){debtErr('debtMoveAcctWrap',err);return;}
  const ok=await sharedDo(el('debtMoveForm').querySelector('.submit-btn'),()=>askShared([{d,kind,amount:amt,date:el('debtMoveDate').value,note:el('debtMoveNote').value.trim(),acct}]),'Sent to '+who+' to confirm');
  if(ok&&viewingDebtId===d.id){closeDebtMove(true);renderDebtDetail();}
}
function buildDebtAcctSelect(wrapId,current,onPick){
  const opts=cashAccounts().map(a=>({value:a.id,label:a.name+' \u00b7 '+fmt(a.value||0)}));
  opts.push({value:CASH_NONE,label:'Not one of my accounts'});
  buildCustomSelect(wrapId,opts,opts.some(o=>o.value===current)?current:CASH_NONE,onPick);
}
// A problem is written under its field and goes away at the next touch, or the next try.
function clearDebtErrs(){document.querySelectorAll('.debt-err').forEach(n=>n._clear());}
function debtErr(id,msg){
  const inp=el(id),row=inp.closest('.form-row'),mark=inp.closest('.input-ccy-group')||inp.querySelector('.custom-select-trigger')||el(id+'Txt')||inp;
  clearDebtErrs();
  const n=document.createElement('div');n.className='debt-err';n.setAttribute('role','alert');n.textContent=msg||'';row.appendChild(n);
  void mark.offsetWidth;mark.classList.add('input-error');
  const clear=n._clear=()=>{n.remove();mark.classList.remove('input-error');row.removeEventListener('input',clear);row.removeEventListener('click',clear);};
  setTimeout(()=>{row.addEventListener('input',clear);row.addEventListener('click',clear);},0);
  row.scrollIntoView({block:'center',behavior:motionOff()?'auto':'smooth'});
  if(inp.tagName==='INPUT')mark.tagName==='INPUT'?mark.focus({preventScroll:true}):inp.focus({preventScroll:true});
  haptic('error');
}
// A money field shows two decimals; until it is typed in, it still means the exact stored amount.
function fillDebtMoney(id,base){setMoneyField(id,base);el(id)._base=num(base)||null;}
function readDebtMoney(id){const b=el(id)._base;return b==null?moneyBase(id):b;}

// ONE ENTRY
let debtEntry=null;   // {debtId, kind, id, acct}
function openDebtEntry(debtId,kind,id){
  const d=debtById(debtId),e=d&&debtEntryList(d,kind).find(x=>x&&x.id===id);if(!e)return;
  const owed=d.type==='owed',pay=kind==='pay',dirIn=debtCashDir(owed,kind)==='in';
  debtEntry={debtId,kind,id,acct:e.account||CASH_NONE};
  el('debtEntryTitle').textContent=pay?(owed?'Payment received':'Payment made'):owed?'Money lent':'Money borrowed';
  resetMoneyCcy(['debtEntryAmt']);bindMoneyCcy('debtEntryAmt','debtEntryAmtCcyWrap');fillDebtMoney('debtEntryAmt',e.amount);
  el('debtEntryHint').textContent=pay?'This changes how much is still left.':'The debt\u2019s total is the sum of its entries, so this corrects the total.';
  el('debtEntryDate').value=String(e.date||todayStr()).slice(0,10);el('debtEntryNote').value=e.note||'';
  el('debtEntryAcctLbl').textContent=dirIn?'Received into':'Paid from';
  el('debtEntryAcctHint').textContent='Change it and both balances follow.';
  buildDebtAcctSelect('debtEntryAcctWrap',debtEntry.acct,v=>{debtEntry.acct=v;});
  // The only lend is the debt itself; that is deleted from the debt.
  const joint=debtShared(d);
  el('debtEntryDeleteBtn').hidden=joint||!pay&&debtLedger(d).length<2;
  el('debtEntryAmt').readOnly=el('debtEntryDate').readOnly=joint;
  if(joint)el('debtEntryHint').textContent=`You and ${sharedName(d)} agreed on this. To correct it, record the difference as a new entry.`;
  clearDebtErrs();
  openModal('debtEntryModal');
}
function saveDebtEntry(){
  if(!debtEntry)return;
  const {debtId,kind,id}=debtEntry,d=debtById(debtId),e=d&&debtEntryList(d,kind).find(x=>x&&x.id===id);if(!e)return;
  const amt=debtShared(d)?num(e.amount):readDebtMoney('debtEntryAmt');
  if(isNaN(amt)||Math.round(amt*100)<=0){debtErr('debtEntryAmt','Enter an amount');return;}
  const acct=debtAccount(debtEntry.acct);
  // Take the old movement back first, so the check sees the balance without this entry.
  reverseDebtCash(d,e,kind);
  const err=debtCashError(d,acct,amt,kind);
  if(err){applyDebtCash(d,e,kind);debtErr('debtEntryAcctWrap',err);return;}
  Object.assign(e,{amount:amt,date:debtShared(d)?e.date:el('debtEntryDate').value||e.date||todayStr(),note:el('debtEntryNote').value.trim()||null,account:acct?acct.id:null,linkId:acct?(e.linkId||uid()):null});
  applyDebtCash(d,e,kind);
  if(kind==='lend')recalcDebtAmount(d);
  debtEntry=null;
  saveState();closeModal('debtEntryModal');renderAll();renderDebtDetail();haptic('success');toast('Entry updated','success');
}
async function deleteDebtEntry(){
  if(!debtEntry)return;
  const {debtId,kind,id}=debtEntry,d=debtById(debtId),e=d&&debtEntryList(d,kind).find(x=>x&&x.id===id);if(!e)return;
  const acct=e.account&&state.assets.find(a=>a.id===e.account);
  let message=kind==='pay'?'What is left on this debt goes back up by this amount.':'This comes off the debt\u2019s total.';
  if(acct&&!isStablecoin(acct)){
    const after=num(acct.value)+(debtCashDir(d.type==='owed',kind)==='in'?-1:1)*num(e.amount);
    message+=` ${acct.name} goes ${after>=0?'back ':''}to ${fmt(after)}.`;
  }
  if(!await askConfirm({title:'Delete entry?',message,confirmText:'Delete'}))return;
  withUndo('Entry deleted',['debts','assets','transactions'],()=>{
    reverseDebtCash(d,e,kind);
    if(kind==='pay')d.payments=d.payments.filter(p=>p.id!==id);
    else{d.lendHistory=d.lendHistory.filter(h=>h.id!==id);recalcDebtAmount(d);}
    saveState();
  });
  debtEntry=null;closeModal('debtEntryModal');renderAll();renderDebtDetail();haptic('tap');
}

// THE FORM: add or edit a debt
const debtForm={};   // {id, type, acct, interest, kind, per, compound, from}
function resetDebtForm(set){
  Object.assign(debtForm,{id:null,type:null,acct:CASH_NONE,interest:false,kind:'pct',per:'month',compound:false,from:'lend',friend:null},set);
  ['debtName','debtAmount','debtNote','debtDue','intRate','intFlatAmount'].forEach(id=>{el(id).value='';el(id)._base=null;});
  el('debtLentDate').value=todayStr();
  el('debtNameSuggest').style.display='none';
  resetMoneyCcy(['debtAmount','intFlatAmount']);
  bindMoneyCcy('debtAmount','debtAmountCcyWrap',syncDebtForm);bindMoneyCcy('intFlatAmount','intFlatAmountCcyWrap',syncDebtForm);
  clearDebtErrs();
}
function openAddDebt(side){
  resetDebtForm({type:DEBT_SIDES[side]?side:null});
  showDebtForm();
}
function openDebtEdit(id){
  const d=debtById(id);if(!d)return;
  const lends=debtLedger(d);
  resetDebtForm({id,type:d.type,acct:lends[0].account||CASH_NONE});
  el('debtName').value=d.name;fillDebtMoney('debtAmount',d.amount);el('debtNote').value=d.note||'';
  el('debtLentDate').value=String(d.lentDate||d.date||'').slice(0,10);el('debtDue').value=String(d.due||'').slice(0,10);
  adoptDebtInterest(d.interest);
  showDebtForm();
}
function showDebtForm(){
  buildDebtAcctSelect('debtNewAcctWrap',debtForm.acct,v=>{debtForm.acct=v;});
  syncDebtForm();el('addDebtBody').scrollTop=0;openModal('addDebtModal');
  if(circleReady()&&!circleState.loaded)circleLoad().then(syncDebtForm);
}
function adoptDebtInterest(i){
  if(!i)return;
  Object.assign(debtForm,{interest:!!i.enabled,compound:!!i.compound,from:i.chargeFrom||'lend'});
  if(!i.enabled)return;
  Object.assign(debtForm,{kind:i.type==='flat'?'flat':'pct',per:i.freq||'month'});
  if(i.flatAmount)fillDebtMoney('intFlatAmount',i.flatAmount);
  if(i.rate)el('intRate').value=i.rate;
}
// The debt a new entry will join: same name, same direction.
function debtFormMatch(){const name=el('debtName').value.trim();return debtForm.id||!name||debtForm.friend?null:state.debts.find(d=>d.name===name&&d.type===debtForm.type&&!d.shared);}
function debtFormInterest(){
  const f=debtForm,flat=f.kind==='flat';
  if(!f.interest)return {enabled:false};
  return {enabled:true,type:f.kind,freq:f.per,flatAmount:flat?num(readDebtMoney('intFlatAmount')):null,rate:flat?null:num(el('intRate').value),compound:!flat&&f.compound,chargeFrom:f.from};
}
// Every label, lock and hint that follows from what has been chosen so far.
function syncDebtForm(){
  const f=debtForm,owed=f.type!=='iowe',d=f.id&&debtById(f.id),match=debtFormMatch(),lends=d?debtLedger(d):[];
  const press=(id,on,cls)=>{el(id).classList.toggle(cls||'on',on);el(id).setAttribute('aria-pressed',on);};
  el('addDebtTitle').textContent=d?'Edit debt':'Add a debt';
  el('saveDebtBtn').textContent=d?'Save changes':match?'Add to '+clip(stripParens(match.name),18):'Add debt';
  el('deleteDebtBtn').hidden=!d;
  press('dtypeOwed',f.type==='owed');press('dtypeIOwe',f.type==='iowe');
  el('debtNameLbl').textContent=!f.type?'Who with':owed?'Who owes you':'Who you owe';
  const name=el('debtName').value.trim();
  el('debtNameMark').innerHTML=name?debtMark(name):debtIco('person');
  el('debtMatch').hidden=!match;
  if(match)el('debtMatch').textContent=`Already here with ${fmt(debtRemaining(match))} left. This joins the same history, and its due date and interest stay as they are.`;
  // With a history, the amount belongs to its entries.
  const lock=lends.some(h=>h&&num(h.amount)>0);
  el('debtLock').hidden=!lock;el('debtAmount').readOnly=lock;
  if(lock)el('debtLockTxt').textContent=lends.length>1?`The amount is the sum of ${lends.length} entries in the history. Correct the entry that is wrong, or add a new one.`:'The amount comes from the history. Correct it there.';
  el('debtNewAcctRow').hidden=lends.length>1;
  const joint=debtShared(d);
  el('dtypeOwed').disabled=el('dtypeIOwe').disabled=joint;el('debtLentDate').readOnly=joint;
  document.querySelectorAll('#addDebtModal .debt-days[data-date=debtLentDate] button').forEach(b=>{b.disabled=joint;});
  renderDebtFriends(d);
  el('debtNewAcctLbl').textContent=!f.type?'Account':owed?'Paid from':'Received into';
  el('debtLentLbl').textContent=owed?'Lent on':'Borrowed on';
  document.querySelectorAll('#addDebtModal .debt-days button').forEach(b=>{
    const v=el(b.parentNode.dataset.date).value,on=b.dataset.n===''?!v:v===addDays(todayStr(),+b.dataset.n);
    b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
  el('debtDueRow').hidden=el('debtIntBox').hidden=!!match;
  // Interest
  const flat=f.kind==='flat',i=debtFormInterest(),due=el('debtDue').value;
  el('interestToggle').classList.toggle('on',f.interest);el('interestToggleRow').setAttribute('aria-checked',f.interest);
  el('interestFields').hidden=!f.interest;
  press('intTypePct',!flat);press('intTypeFlat',flat);el('intPctRow').hidden=flat;el('intFlatRow').hidden=!flat;
  document.querySelectorAll('#intPer button').forEach(b=>{const on=b.dataset.per===f.per;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
  el('compoundRow').hidden=flat;el('compoundToggle').classList.toggle('on',f.compound);el('compoundRow').setAttribute('aria-checked',f.compound);
  press('chargeFromLend',f.from!=='due','active');press('chargeFromDue',f.from==='due','active');
  el('chargeFromLend').textContent=owed?'The day it was lent':'The day it was borrowed';
  el('debtIntSay2').textContent=debtFormInterestSay(i,due,d);
}
function debtFormInterestSay(i,due,d){
  if(!i.enabled)return '';
  const flat=i.type==='flat',amt=num(readDebtMoney('debtAmount')),val=flat?i.flatAmount:i.rate,out=[];
  if(!val)out.push(flat?'Enter how much is added each time.':'Enter the rate you agreed.');
  else if(flat)out.push(`${debtRate(i)} is added until it is paid off.`);
  else out.push(amt?`${debtRate(i)} on ${fmt(amt)} is ${fmt(amt*val/100)} a ${i.freq}.`:`${debtRate(i)} on whatever is left.`);
  if(i.chargeFrom==='due')out.push(due?`It starts after ${fmtDayShort(due)}.`:'Set a due date above, or it counts from the first day.');
  if(d&&val)out.push(`So far that comes to ${fmt(calcAccrued({...d,interest:i,due,lentDate:el('debtLentDate').value||d.lentDate}))}.`);
  return out.join(' ');
}
function setDebtType(side){debtForm.type=side;haptic('tap');syncDebtForm();}
function setDebtDay(btn){el(btn.parentNode.dataset.date).value=btn.dataset.n===''?'':addDays(todayStr(),+btn.dataset.n);haptic('tap');syncDebtForm();}
function setDebtInterest(set){Object.assign(debtForm,set);haptic('tap');syncDebtForm();}
// Folio fills this form through these two.
function syncLentQuickBtns(){syncDebtForm();}
function setDueDateEnabled(on,date){el('debtDue').value=on&&date||'';syncDebtForm();}

// People already here, as you type; the most recent when the field is empty.
function onDebtNameInput(){
  const box=el('debtNameSuggest'),q=el('debtName').value.trim().toLowerCase(),seen=new Set();
  const hits=state.debts.filter(d=>{
    const nm=(d.name||'').toLowerCase(),k=d.type+'|'+nm;
    if(d.id===debtForm.id||seen.has(k)||!nm.includes(q)||(debtForm.type&&!q&&d.type!==debtForm.type))return false;
    return seen.add(k);
  }).reverse().sort((a,b)=>(b.name||'').toLowerCase().startsWith(q)-(a.name||'').toLowerCase().startsWith(q)).slice(0,6);
  box.style.display=hits.length&&!debtForm.id?'block':'none';
  box.innerHTML=hits.map(d=>`<button type="button" class="coin-sug-item" onclick="pickDebtName('${jsAttr(d.id)}')">${debtMark(d.name)}<span class="pick-txt"><span class="coin-sug-name">${esc(d.name)}</span><span class="coin-sug-sym">${esc((d.type==='owed'?'Owes you ':'You owe ')+fmt(debtRemaining(d))+(d.note?' \u00b7 '+d.note:''))}</span></span></button>`).join('');
  syncDebtForm();
}
function hideDebtNames(e){const box=el('debtNameSuggest');if(!e.relatedTarget||!e.currentTarget.contains(e.relatedTarget))setTimeout(()=>{box.style.display='none';},120);}
function pickDebtName(id){
  const d=debtById(id);if(!d)return;
  el('debtName').value=d.name;debtForm.type=d.type;
  if(d.note&&!el('debtNote').value)el('debtNote').value=d.note;
  // Same person, same terms, unless you say otherwise.
  if(debtHasInterest(d)&&!debtForm.interest)adoptDebtInterest(d.interest);
  el('debtNameSuggest').style.display='none';haptic('tap');syncDebtForm();el('debtAmount').focus({preventScroll:true});
}
// Close a sheet, let its history entry unwind, then go on.
function closeThen(id,next){
  let done=false;const go=()=>{if(done)return;done=true;setTimeout(next,60);};
  addEventListener('popstate',go,{once:true});setTimeout(go,260);closeModal(id);
}
// From the locked amount to the entry behind it.
function openDebtHistory(){
  const d=debtById(debtForm.id),lends=debtLedger(d);
  closeThen('addDebtModal',()=>{if(!el('debtDetailModal').classList.contains('open'))openDebtDetail(d.id);if(lends.length===1)openDebtEntry(d.id,'lend',lends[0].id);});
}

async function saveDebt(){
  const f=debtForm,name=el('debtName').value.trim(),typed=num(el('debtAmount').value),interest=debtFormInterest(),match=debtFormMatch();
  if(!f.type){debtErr('debtWays','Choose which way the money went');return;}
  if(!name){debtErr('debtName','Enter a name');return;}
  if(!el('debtAmount').readOnly&&Math.round(typed*100)<=0){debtErr('debtAmount',typed<0?'The amount cannot be negative':'Enter an amount');return;}
  if(!match&&interest.enabled&&!(interest.type==='flat'?interest.flatAmount:interest.rate)){debtErr(interest.type==='flat'?'intFlatAmount':'intRate','Enter it, or turn interest off');return;}
  const prev=f.id&&debtById(f.id),amount=readDebtMoney('debtAmount'),lentDate=el('debtLentDate').value||todayStr();
  const next={id:f.id||uid(),type:f.type,name,amount,note:el('debtNote').value.trim(),due:el('debtDue').value||null,interest,lentDate,date:(prev&&prev.date)||new Date().toISOString()};
  let asked=false;
  if(debtShared(prev)){
    // Terms are for both to agree on; what it is called and the account stay yours.
    Object.assign(next,{type:prev.type,lentDate:prev.lentDate,due:prev.due,interest:prev.interest});
    const terms=sharedTerms({...next,due:el('debtDue').value||null,interest},prev.shared.rate);
    if(canonical(terms)!==canonical(sharedTerms(prev,prev.shared.rate))){
      const s=sharedRow(prev.shared.id);
      if(s&&s.status==='pending'){debtErr('debtDue',sharedName(prev)+' has not accepted this debt yet');return;}
      asked=await sharedDo(el('saveDebtBtn'),()=>askShared([{d:prev,kind:'terms',terms}]));if(!asked)return;
    }
  }else if(f.friend){
    const acct=debtAccount(f.acct),short=!prev&&debtCashError(next,acct,next.amount,'lend');
    if(short){debtErr('debtNewAcctWrap',short);return;}
    if(!sharedUsable()){toast('Connect to the internet to share a debt','error');return;}
  }
  const now=prev&&debtById(prev.id);if(prev&&!now)return;
  const err=prev?saveDebtEdit(now,next):saveNewDebt(next,match);
  if(err){debtErr(el('debtNewAcctRow').hidden?'debtWays':'debtNewAcctWrap',err);return;}
  activeDebtTab=state.settings.activeDebtTab=next.type;markDebtFresh(match?match.id:next.id);
  const friend=!asked&&f.friend;
  saveState();closeModal('addDebtModal');renderAll();renderDebtDetail();haptic('success');
  if(asked)toast('The new terms count once '+sharedName(now)+' confirms','success');
  if(friend){
    const ok=await sharedDo(null,async()=>{const d=debtById(next.id);await shareDebtWith(d,friend);saveState();renderAll();await sharedLoad();},'Sent to '+circleName(friend)+' to accept');
    if(!ok)toast('The debt is saved, but only for you. Edit it to try sharing again.','error');
  }
}
function saveNewDebt(next,match){
  const acct=debtAccount(debtForm.acct),err=debtCashError(next,acct,next.amount,'lend');if(err)return err;
  const entry={id:uid(),amount:next.amount,note:next.note||null,date:next.lentDate,account:acct?acct.id:null,linkId:null};
  if(match){debtLedger(match).push(entry);match.amount=num(match.amount)+next.amount;match.payments=match.payments||[];}
  else{next.lendHistory=[entry];state.debts.push(next);}
  applyDebtCash(match||next,entry,'lend');
  toast(match?'Added to '+stripParens(next.name):stripParens(next.name)+' added','success');
}
// Merge, never replace: this form does not know every field. Cash that moved is taken back
// under the old terms and put again under the new ones; on a problem everything returns.
function saveDebtEdit(prev,next){
  const lends=debtLedger(prev).slice(),pays=prev.payments||[],solo=lends.length===1,flipped=prev.type!==next.type;
  const redo=[...lends.map(e=>({e,kind:'lend'})),...pays.map(e=>({e,kind:'pay'}))].filter(x=>flipped||(solo&&x.kind==='lend'));
  redo.forEach(x=>reverseDebtCash(prev,x.e,x.kind));
  if(solo){
    const was=lends[0],acct=debtAccount(debtForm.acct);
    lends[0]={...was,amount:next.amount,date:next.lentDate,note:next.note||was.note||null,account:acct?acct.id:null,linkId:acct?(was.linkId||uid()):null};
  }
  const again=redo.map(x=>solo&&x.kind==='lend'?{e:lends[0],kind:'lend'}:x);
  for(let i=0;i<again.length;i++){
    const {e,kind}=again[i],acct=e.account&&state.assets.find(a=>a.id===e.account),err=acct&&debtCashError(next,acct,num(e.amount),kind);
    if(err){again.slice(0,i).forEach(x=>reverseDebtCash(next,x.e,x.kind));redo.forEach(x=>applyDebtCash(prev,x.e,x.kind));return err;}
    applyDebtCash(next,e,kind);
  }
  state.debts[state.debts.indexOf(prev)]={...prev,...next,amount:debtSum(lends),payments:pays,lendHistory:lends};
  toast('Changes saved','success');
}

// Reverses every cash movement the debt's entries made.
async function deleteDebt(id){
  let d=debtById(id||debtForm.id);if(!d)return;
  const moves=()=>[...debtLedger(d).map(e=>({e,kind:'lend'})),...(d.payments||[]).map(e=>({e,kind:'pay'}))].filter(x=>x.e&&x.e.account&&x.e.linkId);
  let legs=moves();
  const joint=debtShared(d);
  const message=`${d.name} and the whole history will be removed.`+(joint?` ${sharedName(d)} keeps their own copy.`:'')+(legs.length?` The money that went through your accounts in ${plural(legs.length,'entry','entries')} is put back.`:'');
  if(!await askConfirm({title:'Delete debt?',message,confirmText:'Delete'}))return;
  if(d.shared){
    try{await sharedCall('end_shared_debt',{debt:d.shared.id});}catch(e){toast(e.message,'error');return;}
    // Read again before it goes, or an answer already on its way would put it back.
    await sharedLoad();
    d=debtById(d.id);if(!d)return;
    delete d.shared;legs=moves();
  }
  withUndo(stripParens(d.name)+' deleted',['debts','assets','transactions'],()=>{
    legs.forEach(x=>reverseDebtCash(d,x.e,x.kind));
    state.debts=state.debts.filter(x=>x.id!==d.id);saveState();
  });
  const [top,under]=['addDebtModal','debtDetailModal'].filter(m=>el(m).classList.contains('open'));
  if(under)closeThen(top,()=>closeModal(under));else if(top)closeModal(top);
  renderAll();haptic('tap');
}

// LONG PRESS OR RIGHT CLICK
function openDebtContextMenu(row){
  const id=row.dataset.debtId,d=debtById(id);if(!d||el('assetCtxModal').classList.contains('open'))return;
  const owed=d.type==='owed',done=debtDone(d);
  el('ctxHeader').innerHTML=`${debtMark(d.name)}<div class="ctx-header-text"><div class="ctx-header-name">${esc(d.name)}</div><div class="ctx-header-sub">${esc(done?'Settled':`${owed?'Owes you':'You owe'} ${fmt(debtRemaining(d))} \u00b7 ${dueWords(d).toLowerCase()}`)}</div></div>`;
  const rows=[['person','Open',()=>openDebtDetail(id)],
    !done&&[debtCashDir(owed,'pay'),'Record payment',()=>openDebtDetail(id,'pay')],
    [debtCashDir(owed,'lend'),owed?'Lend more':'Borrow more',()=>openDebtDetail(id,'lend')],
    ['share','Share',()=>openDebtShare(id)],['edit','Edit',()=>openDebtEdit(id)],['bin','Delete',()=>deleteDebt(id)]].filter(Boolean);
  el('ctxList').innerHTML=rows.map(([ico,label])=>`<button class="ctx-item${ico==='bin'?' danger':''}">${debtIco(ico)}<span>${label}</span></button>`).join('');
  el('ctxList').querySelectorAll('.ctx-item').forEach((b,i)=>b.addEventListener('click',()=>closeThen('assetCtxModal',rows[i][2])));
  openModal('assetCtxModal');
}

// Used by the goal form in js/plan.js.
const GOAL_QUICK={3:'goalQk3m',6:'goalQk6m',12:'goalQk1y',24:'goalQk2y'};
function scrollToAndPulse(elId,inputId){
  const target=el(elId)||el(inputId),inp=el(inputId);if(!target)return;
  target.scrollIntoView({block:'center',behavior:motionOff()?'auto':'smooth'});
  target.classList.add('dtype-pulse');setTimeout(()=>target.classList.remove('dtype-pulse'),700);
  if(inp&&inp!==target){inp.focus();inp.classList.add('input-error');setTimeout(()=>inp.classList.remove('input-error'),1000);}
}
