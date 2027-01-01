// HOME
// Digits run to a new value; the previous run is cancelled so renders do not stack.
const lastNum={},_numRaf={};
function animateNum(id,to,fmtFn){
  const e=el(id),f=fmtFn||fmt;if(!e)return;
  if(_numRaf[id]){cancelAnimationFrame(_numRaf[id]);_numRaf[id]=null;}
  const from=lastNum[id]||0;lastNum[id]=to;
  if(state.settings.hideBalance||motionOff()||Math.abs(to-from)<.5){e.textContent=f(to);return;}
  const dur=700,t0=performance.now();
  const step=t=>{const k=Math.min(1,(t-t0)/dur);e.textContent=k<1?f(from+(to-from)*(1-Math.pow(1-k,4))):f(to);_numRaf[id]=k<1?requestAnimationFrame(step):null;};
  _numRaf[id]=requestAnimationFrame(step);
}
function signed(v){return state.settings.hideBalance?fmt(v):(v>=0?'+':'\u2212')+fmt(Math.abs(v));}
function signedPct(p,d){return (p>=0?'+':'\u2212')+Math.abs(p).toFixed(d===undefined?1:d)+'%';}
function debtSideTotal(type){return state.debts.filter(d=>d.type===type).reduce((s,d)=>s+debtRemaining(d),0);}
function assetsTotal(){return state.assets.reduce((s,a)=>s+getAssetCurrentValue(a),0);}

function bindRangeRow(){document.querySelectorAll('#rangeRow .rng').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('#rangeRow .rng').forEach(x=>x.classList.toggle('active',x===b));
  currentPnlRange=b.dataset.range;haptic('tap');el('customRangeRow').hidden=currentPnlRange!=='custom';renderDashboard();}));}
function applyCustomRange(){customFromDate=el('customFrom').value;customToDate=el('customTo').value;renderDashboard();}

// Where the window opened, in the same reconstructed series the ridge is drawn from.
function windowBase(hist){
  if(!hist.length)return null;
  if(currentPnlRange==='all')return num(hist[0].netWorth);
  const cut=rangeCutDate(currentPnlRange),key=cut?ymdUTC(cut):null;
  // History that starts inside the window is measured from its first point.
  return num((key?[...hist].filter(p=>p.date<=key).pop()||hist[0]:hist[0]).netWorth);
}
let _hero={label:'Net worth',delta:'',nw:0};
function heroDelta(change,base,when){
  // A percentage from zero or below means nothing.
  const pct=base>0?` (${signedPct(change/base*100,1)})`:'',up=change>=0;
  return `<svg class="${up?'up':'dn'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="${up?'M12 19V5M6 11l6-6 6 6':'M12 5v14M6 13l6 6 6-6'}"/></svg><span>${esc(signed(change))}${pct}</span><span>${esc(when)}</span>`;
}
// While the ridge is read, the headline shows that day; null puts today back.
function heroRead(p,first){
  const amt=el('nwAmount');
  if(_numRaf.nwAmount){cancelAnimationFrame(_numRaf.nwAmount);_numRaf.nwAmount=null;}
  if(!p){el('nwLabel').textContent=_hero.label;el('nwDelta').innerHTML=_hero.delta;amt.textContent=fmt(_hero.nw);return;}
  el('nwLabel').textContent=currentPnlRange==='1d'?fmtTipDate(p.date,true):fmtDayShort(p.date,true);
  amt.textContent=fmt(p.v);
  el('nwDelta').innerHTML=p===first?'<span>Start of this range</span>':heroDelta(p.v-first.v,first.v,'since '+fmtDayShort(first.date));
  const box=el('ridge');box.setAttribute('aria-valuenow',Math.round(p.v));box.setAttribute('aria-valuetext',fmt(p.v)+', '+fmtDayShort(p.date,true));
}
// Largest size that fits the column, whatever the currency and typeface.
function fitHero(text){
  const n=el('nwAmount');if(!n||!n.offsetParent)return;
  n.style.fontSize='';const was=n.textContent;n.textContent=text;
  const room=n.parentElement.clientWidth-parseFloat(getComputedStyle(n.parentElement).paddingLeft)*2,need=n.scrollWidth;
  const over=n.offsetWidth>=room&&need>room;
  if(over)n.style.fontSize=Math.floor(parseFloat(getComputedStyle(n).fontSize)*room/need)+'px';
  n.textContent=was;
}
function renderDashRidge(){const h=getFilteredHistory();drawRidge(h.map(p=>({date:p.date,v:num(p.netWorth)})));}

function renderDashboard(){
  const ta=assetsTotal(),to=debtSideTotal('owed'),ti=debtSideTotal('iowe'),nw=ta+to-ti;
  const base=windowBase(buildNetWorthSeries()),PL=portfolioPnL();
  _hero={label:'Net worth',nw,delta:base===null?`<span>${state.assets.length?'The line fills in as the days pass':'Add what you own to see it here'}</span>`:heroDelta(nw-base,base,rangeLabel(currentPnlRange)||'all time')};
  el('nwLabel').textContent=_hero.label;el('nwDelta').innerHTML=_hero.delta;
  fitHero(fmt(nw));animateNum('nwAmount',nw);
  el('nwAmount').setAttribute('aria-label','Net worth '+(state.settings.hideBalance?'hidden':fmt(nw))+'. Tap to '+(state.settings.hideBalance?'show':'hide'));
  const people=t=>plural(new Set(state.debts.filter(d=>d.type===t&&debtRemaining(d)>0).map(d=>d.name)).size,'person','people');
  animateNum('statAssets',ta);el('statAssetsCount').textContent=plural(state.assets.length,'holding');
  animateNum('statOwed',to);el('statOwedCount').textContent=people('owed');
  animateNum('statIOwe',ti);el('statIOweCount').textContent=people('iowe');
  renderDashRidge();renderNeedsAttention();renderAllocation(ta);renderFacts(ta,nw,PL);renderMovers();renderRecentTx();
  mountPnlCal('dash');syncHeader();
}
function openDebtSide(t){goPage('debts');setDebtTab(t);}
function openAssetsOf(cat){goPage('assets');flushPage();const p=document.querySelector(`.cat-pill[data-cat="${cat}"]`);if(p)p.click();}

// WHERE IT SITS: one bar and its list, by type or by holding.
let _allocDrawn=false;
function renderAllocation(ta){
  const box=el('allocBody');if(!box)return;
  if(ta===undefined)ta=assetsTotal();
  const vals=state.assets.map(a=>({a,v:getAssetCurrentValue(a)})).filter(x=>x.v>0);
  if(!vals.length){box.innerHTML='<div class="panel empty-state"><p>Bank, shares, crypto, gold or land. Add the first one and it shows up here.</p><button class="empty-cta" onclick="goPage(\'assets\');openAddAsset()">Add an asset</button></div>';return;}
  let rows;
  if(allocMode==='asset'){
    const seen={};vals.sort((x,y)=>y.v-x.v);
    // Same colour as its type, a step lighter for each further holding of that type.
    rows=vals.slice(0,7).map(({a,v})=>{const k=seen[a.category]=(seen[a.category]||0)+1;
      return {n:stripParens(a.name),v,c:`color-mix(in oklab,var(--c-${a.category}) ${[100,72,50,36][Math.min(k-1,3)]}%,var(--card))`,go:`openAssetDetail('${jsAttr(a.id)}')`};});
    const rest=vals.slice(7);if(rest.length)rows.push({n:plural(rest.length,'other'),v:rest.reduce((s,x)=>s+x.v,0),c:'var(--c-other)',go:"goPage('assets')"});
  }else{
    const m={};vals.forEach(({a,v})=>{m[a.category]=(m[a.category]||0)+v;});
    rows=Object.entries(m).sort((x,y)=>y[1]-x[1]).map(([k,v])=>({n:catLabel(k),v,c:`var(--c-${k})`,go:`openAssetsOf('${jsAttr(k)}')`}));
  }
  const pct=v=>{const p=v/ta*100;return p>=99.95?'100%':p<.1?'<0.1%':p.toFixed(1)+'%';};
  box.innerHTML=`<div class="alloc-bar${_allocDrawn?'':' draw'}" aria-hidden="true" data-bar>${rows.map(r=>`<span${barPart(r.n,fmt(r.v),sharePct(r.v,ta)+" of what you own")} style="flex-grow:${(r.v/ta*1000).toFixed(1)};--c:${r.c}"></span>`).join('')}</div>`
    +rows.map(r=>`<button class="alloc-row" style="--c:${r.c}" onclick="${r.go}"><span>${esc(r.n)}</span><span class="num">${esc(fmt(r.v))}</span><b class="num">${pct(r.v)}</b></button>`).join('');
  _allocDrawn=true;
}
function setAllocMode(m){allocMode=m;haptic('tap');el('allocSegCat').classList.toggle('on',m==='cat');el('allocSegAsset').classList.toggle('on',m==='asset');_allocDrawn=false;renderAllocation();}

// MOVING TODAY: 24-hour change of the coins and metals held.
function renderMovers(){
  const card=el('moversCard');if(!card)return;
  const seen=new Set(),items=[];
  state.assets.forEach(a=>{if(!a.coinId||!livePrices[a.coinId]||seen.has(a.coinId))return;seen.add(a.coinId);
    const lp=livePrices[a.coinId];items.push({a,price:usdToNpr(lp.usd),chg:num(lp.change24h)});});
  card.hidden=!items.length;if(!items.length)return;
  items.sort((x,y)=>Math.abs(y.chg)-Math.abs(x.chg));
  el('moversList').innerHTML=items.slice(0,5).map(({a,price,chg})=>`<div class="tx-item" role="button" tabindex="0" onclick="openAssetDetail('${jsAttr(a.id)}')">${assetIcon(a)}<div class="tx-info"><div class="tx-name">${esc(stripParens(a.name))}</div><div class="tx-date">${esc(a.ticker||catLabel(a.category))}</div></div><div class="tx-vals"><div class="tx-amount">${esc(fmt(price))}</div><div class="tx-type"><span class="${chg>=0?'green':'red'}">${signedPct(chg,2)}</span></div></div></div>`).join('');
}
// A holding's mark: its logo, or its type's icon in the type's colour.
function assetIcon(a){
  const t=ASSET_TYPES.find(x=>x.id===a.category)||ASSET_TYPES[5];
  const fall=svgIcon(a.icon&&ICONS[a.icon]?a.icon:t.icon||'coins',20),img=a.coinImage||'';
  return `<span class="ico" style="--c:var(--c-${t.id})">${img?`<img src="${esc(img)}" alt="" loading="lazy" decoding="async" onerror="this.outerHTML=svgIcon('${t.icon||'coins'}',20)"/>`:fall}</span>`;
}

function renderRecentTx(){
  const box=el('recentTx'),recent=(state.transactions||[]).filter(t=>!t.transfer).reverse().sort((a,b)=>String(b.date).slice(0,10).localeCompare(String(a.date).slice(0,10))).slice(0,6);
  if(!recent.length){box.innerHTML='<div class="empty-state"><p>Buys, sales and deposits appear here as you record them.</p></div>';return;}
  box.innerHTML=recent.map(t=>{
    const a=(state.assets||[]).find(x=>x.id===t.assetId),qty=t.qty&&t.category!=='liquidity'?' · '+qtyWithUnit(a||{},t.qty):'';
    const made=t.txType==='sell'&&t.realized!=null?(t.realized>=0?' sell':' loss'):'';
    return `<div class="tx-item">${assetIcon(a||t)}<div class="tx-info"><div class="tx-name">${esc(txDisplayName(t))}</div><div class="tx-date">${esc(formatDate(t.date)+(t.notes?' · '+t.notes:''))}</div></div><div class="tx-vals"><div class="tx-amount${made}">${esc(fmt(t.amount))}</div><div class="tx-type">${esc(txTypeWord(t)+qty)}</div></div></div>`;}).join('');
}

// NEEDS YOU: what is due or overdue. Shown only when there is something.
function needsAttentionItems(){
  const today=todayStr();
  const out=[];
  const daysLate=d=>Math.max(0,Math.round((new Date(today+'T12:00:00')-new Date(String(d).slice(0,10)+'T12:00:00'))/864e5));
  (state.recurs||[]).forEach(r=>{
    if(!r||r.active===false)return;
    const due=String(r.nextDue||r.start||'').slice(0,10);
    if(!due||due>today)return;
    const bill=recurKind(r)==='bill';
    const late=daysLate(due);
    out.push({
      sort:[0,-late],
      ico:bill?(spendCat(r.spendCat).icon||'zap'):'coins',
      color:bill?(spendCat(r.spendCat).color||'#888'):'var(--accent-fill)',
      name:r.name,
      sub:(bill?'Bill':'Investment')+' · '+(late?plural(late,'day')+' late':'due today'),
      amt:fmt(r.amount), amtColor:bill?'var(--red)':'var(--text)',
      act:"runRecurNow('"+jsAttr(r.id)+"')", actLbl:'Log',
      go:"goPage('plan')",
    });
  });
  (state.debts||[]).forEach(d=>{
    if(!d||!d.due)return;
    const due=String(d.due).slice(0,10);
    if(due>today)return;
    if(debtRemaining(d)<=0)return;
    const late=daysLate(due);
    out.push({
      sort:[1,-late],
      ico:'wallet', color:d.type==='owed'?cssVar('--green'):cssVar('--red'),
      name:d.name||'Debt',
      sub:(d.type==='owed'?'Owed to you':'You owe')+' · '+(late?plural(late,'day')+' overdue':'due today'),
      amt:fmt(debtRemaining(d)), amtColor:d.type==='owed'?'var(--green)':'var(--red)',
      go:"goPage('debts');setTimeout(()=>openDebtDetail('"+jsAttr(d.id)+"'),260)",
    });
  });
  (state.goals||[]).forEach(g=>{
    if(!g||!g.date)return;
    const due=String(g.date).slice(0,10);
    if(due>today)return;
    if(num(g.target)<=0||num(g.saved)>=num(g.target))return;
    out.push({
      sort:[2,-daysLate(due)],
      ico:'target', color:cssVar('--blue')||'#4a9eff',
      name:g.name||'Goal',
      sub:'Target date passed · '+fmt(Math.max(0,num(g.target)-num(g.saved)))+' short',
      amt:'', amtColor:'var(--text)',
      go:"goPage('plan')",
    });
  });
  if(payRows.length)out.push({sort:[-2,0],ico:'receipt',color:'var(--accent-fill)',name:plural(payRows.length,'payment')+' from your phone',sub:payRows[0].note||payRows[0].from,amt:payRows.length===1?fmt(payRows[0].amount):'',go:"goPage('spend')"});
  sharedAskList().forEach(a=>out.push({sort:[-1,0],ico:'wallet',color:'var(--accent-fill)',name:a.title,sub:a.sub||'Waiting for your answer',amt:a.amt,go:"goPage('debts')"}));
  out.sort((a,b)=>a.sort[0]-b.sort[0]||a.sort[1]-b.sort[1]);
  return out;
}
let needsExpanded=false;
function toggleNeedsMore(){needsExpanded=!needsExpanded;renderNeedsAttention();haptic('tap');}
function renderNeedsAttention(){
  const card=el('needsCard'),items=needsAttentionItems();if(!card)return;
  card.hidden=!items.length;if(!items.length){needsExpanded=false;return;}
  el('needsTitle').textContent=items.length===1?'Needs you':plural(items.length,'thing')+' need you';
  // A div with role=button: it holds a real button.
  el('needsList').innerHTML=(needsExpanded?items:items.slice(0,3)).map(it=>
    `<div class="needs-row" role="button" tabindex="0" onclick="${it.go}"><span class="ico" style="--c:${esc(it.color)}">${svgIcon(it.ico,20)}</span>`
    +`<span class="needs-txt"><span class="needs-name">${esc(it.name)}</span><span class="needs-sub">${esc(it.sub)}</span></span>`
    +(it.amt?`<span class="needs-amt">${esc(it.amt)}</span>`:'')
    +(it.act?`<button class="bill-run" onclick="event.stopPropagation();${it.act}">${esc(it.actLbl)}</button>`:'')+'</div>').join('')
    +(items.length>3?`<button class="needs-more" onclick="toggleNeedsMore()">${needsExpanded?'Show fewer':(items.length-3)+' more'}</button>`:'');
}

// AT A GLANCE: short facts, most useful first.
function renderFacts(ta,nw,PL){
  const out=[],F=(l,v,sub,cls)=>out.push(`<div><dt>${esc(l)}</dt><dd${cls?` class="${cls}"`:''}>${esc(v)}${sub?`<small>${esc(sub)}</small>`:''}</dd></div>`);
  const tone=v=>v>0?'green':v<0?'red':'';
  const day0=new Date();day0.setHours(0,0,0,0);
  const daysTo=d=>Math.round((parseDay(d)-day0)/864e5);
  const yd=nwYesterday();if(yd!==null)F('Today',signed(nw-yd),'',tone(nw-yd));
  if(PL.invested>0)F('Profit on holdings',signed(PL.pnl),signedPct(PL.pct),tone(PL.pnl));
  const ym=currentSpendMonth(),sm=monthSummary(ym),bs=budgetStatus(ym);
  if(sm.count)F('Spent this month',fmt(sm.spent),bs?bs.statusLabel.toLowerCase():'');
  const ranked=state.assets.map(a=>({a,p:getAssetPnLPct(a)})).filter(x=>x.p!==null).sort((x,y)=>y.p-x.p);
  if(ranked.length)F('Best holding',signedPct(ranked[0].p),stripParens(ranked[0].a.name),tone(ranked[0].p));
  if(ranked.length>1){const w=ranked[ranked.length-1];F('Weakest holding',signedPct(w.p),stripParens(w.a.name),tone(w.p));}
  const g=state.goals.filter(x=>num(x.target)>0&&num(x.saved)<num(x.target)).sort((x,y)=>y.saved/y.target-x.saved/x.target)[0];
  if(g)F('Closest goal',Math.floor(num(g.saved)/num(g.target)*100)+'%',g.name);
  // The next fixed deposit to mature and the next debt due, when they are near.
  const soon=(list,days)=>list.filter(x=>x.d<=days).sort((x,y)=>x.d-y.d)[0];
  const when=d=>d===0?'Today':d===1?'Tomorrow':'In '+d+' days';
  const fd=soon(state.assets.filter(a=>a.category==='liquidity'&&a.maturity).map(a=>({n:a.name,d:daysTo(a.maturity)})),14);
  if(fd)F(fd.d<0?'Deposit matured':'Deposit matures',fd.d<0?plural(-fd.d,'day')+' ago':when(fd.d),fd.n);
  // Overdue ones are under Needs you.
  const debt=soon(state.debts.filter(d=>d.due&&daysTo(d.due)>=0&&debtRemaining(d)>0).map(d=>({n:d.name,o:d.type==='owed',d:daysTo(d.due)})),7);
  if(debt)F(debt.o?'To collect':'To pay',when(debt.d),debt.n);
  el('insights').hidden=!out.length;el('facts').innerHTML=out.join('');
}
