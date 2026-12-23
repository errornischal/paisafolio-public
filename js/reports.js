// REPORTS
// The data builders come first, then one render function per figure. A figure's title is its answer.

// Running total per bucket, sampled to at most maxPoints dates.
// events: [{d:'YYYY-MM-DD',bucket,v}]
function accumulateByBucket(events,buckets,maxPoints){
  const today=todayStr(),dated=events.filter(e=>e&&e.d).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  if(!dated.length)return null;
  const from=dayNum(dated[0].d),days=Math.max(1,dayNum(today)-from+1),step=Math.max(1,Math.ceil(days/(maxPoints||90)));
  const running={},dates=[],series={};
  buckets.forEach(b=>{running[b]=0;series[b]=[];});
  let i=0;
  const sample=(key,upTo)=>{
    while(i<dated.length&&dated[i].d<=upTo){const e=dated[i++];if(e.bucket in running)running[e.bucket]+=e.v;}
    dates.push(key);buckets.forEach(b=>series[b].push(Math.max(0,running[b])));
  };
  for(let n=0;n<days;n+=step){const k=numDay(from+n);sample(k,k);}
  // Always finish on today, with anything dated later included.
  if(dates[dates.length-1]!==today)sample(today,'9999');
  return {dates,series};
}

// Portfolio mix over time at cost, from the ledger.
function buildCompositionSeries(){
  const ev=[];
  (state.transactions||[]).forEach(t=>{
    const d=nwDayKey(t&&t.date);if(!d||t.txType==='income')return;
    const v=t.txType==='sell'?-(num(t.amount)-num(t.realized)):num(t.amount);
    if(v)ev.push({d,bucket:CAT_ORDER.includes(t.category)?t.category:'other',v});
  });
  const r=accumulateByBucket(ev,CAT_ORDER,90);if(!r)return null;
  // Leave out types that never held anything.
  const cats=CAT_ORDER.filter(c=>r.series[c].some(v=>v>.005));
  return cats.length?{dates:r.dates,cats,series:r.series}:null;
}

// Principal owed to you and by you over time, without interest.
function buildDebtSeries(){
  const ev=[];
  (state.debts||[]).forEach(d=>{
    if(!d)return;
    const bucket=d.type==='owed'?'owed':'iowe';
    const add=(date,v)=>{const k=nwDayKey(date);if(k)ev.push({d:k,bucket,v});};
    (Array.isArray(d.lendHistory)&&d.lendHistory.length?d.lendHistory:[{amount:d.amount,date:d.lentDate||d.date}]).forEach(l=>add(l&&l.date,num(l&&l.amount)));
    (d.payments||[]).forEach(p=>add(p&&p.date,-num(p&&p.amount)));
  });
  const r=accumulateByBucket(ev,['owed','iowe'],90);
  return r&&[...r.series.owed,...r.series.iowe].some(v=>v>.005)?r:null;
}

// ALLOCATION TARGETS
function allocTargets(){return (state.settings&&state.settings.allocTargets)||{};}
function setAllocTarget(cat,pct){
  const t=state.settings.allocTargets||(state.settings.allocTargets={}),v=Math.max(0,Math.min(100,num(pct)));
  if(v===0)delete t[cat];else t[cat]=v;
  saveState();
}
function allocTargetTotal(){return Object.values(allocTargets()).reduce((s,v)=>s+num(v),0);}
// Value per type, at live prices.
function allocCurrentByCat(){
  const by=Object.fromEntries(CAT_ORDER.map(c=>[c,0]));
  (state.assets||[]).forEach(a=>{if(a)by[CAT_ORDER.includes(a.category)?a.category:'other']+=num(getAssetCurrentValue(a));});
  return by;
}
// Drift per type, and where new money should go so that nothing needs selling. Null without targets.
function buildRebalancePlan(extraCash){
  const targets=allocTargets(),cats=Object.keys(targets).filter(c=>num(targets[c])>0);
  const by=allocCurrentByCat(),total=CAT_ORDER.reduce((s,c)=>s+by[c],0);
  if(!cats.length||total<=0)return null;
  const targetSum=cats.reduce((s,c)=>s+num(targets[c]),0);
  const rows=cats.map(c=>{
    // Normalised, so targets need not add up to 100.
    const targetPct=num(targets[c])/targetSum*100,currentPct=by[c]/total*100;
    return {cat:c,value:by[c],currentPct,targetPct,driftPct:currentPct-targetPct};
  }).sort((a,b)=>b.driftPct-a.driftPct);
  const cash=Math.max(0,num(extraCash)),after=total+cash,buys=[];
  if(cash>0){
    // Shortfall against the new total, largest first; shared out when the cash cannot cover them all.
    const need=rows.map(r=>({cat:r.cat,gap:r.targetPct/100*after-r.value})).filter(x=>x.gap>0).sort((a,b)=>b.gap-a.gap);
    const gaps=need.reduce((s,x)=>s+x.gap,0);let left=cash;
    need.forEach(x=>{
      const give=Math.min(left,gaps>cash?x.gap/gaps*cash:x.gap);
      if(give>.005){buys.push({cat:x.cat,amount:give});left-=give;}
    });
  }
  const worst=list=>list.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
  const bought=c=>buys.reduce((s,b)=>s+(b.cat===c?b.amount:0),0);
  return {rows,buys,total,cash,maxDrift:worst(rows.map(r=>r.driftPct)),
    maxDriftAfter:worst(rows.map(r=>(after>0?(r.value+bought(r.cat))/after*100:0)-r.targetPct)),
    targetSum,unallocatedPct:Math.max(0,100-targetSum)};
}

// Gains taken by selling, and gains still on paper.
function buildPnLSplit(){
  const sells=(state.transactions||[]).filter(t=>t&&t.txType==='sell'&&t.realized!=null);
  const realized=sells.reduce((s,t)=>s+num(t.realized),0);
  // Holdings without a price are left out, not counted as no gain.
  let unrealized=0,cost=0,priced=0,unpriced=0;
  (state.assets||[]).forEach(a=>{
    const p=getAssetPnL(a);
    if(p===null){unpriced++;return;}
    priced++;unrealized+=p;cost+=num(a.buyPrice)*assetUnits(a);
  });
  const by={};
  sells.forEach(t=>{const k=nwDayKey(t.date);if(k)by[k.slice(0,7)]=(by[k.slice(0,7)]||0)+num(t.realized);});
  const months=Object.keys(by).sort().slice(-12);
  return {realized,unrealized,total:realized+unrealized,sellCount:sells.length,priced,unpriced,
    unrealizedPct:cost>0?unrealized/cost*100:null,months,monthly:months.map(m=>by[m])};
}

// What is still out, by how long it has been out.
const AGE_BUCKETS=[{key:'0-30',label:'Under 30 days',max:30},{key:'31-60',label:'31 to 60 days',max:60},
  {key:'61-90',label:'61 to 90 days',max:90},{key:'90+',label:'Over 90 days',max:Infinity}];
function buildDebtAgeing(type){
  const today=dayNum(todayStr()),since=k=>k?Math.max(0,today-dayNum(k)):0;
  const rows=(state.debts||[]).filter(d=>d&&d.type===type&&debtRemaining(d)>.005).map(d=>{
    const due=nwDayKey(d.due);
    return {id:d.id,name:d.name||'-',amount:debtRemaining(d),ageDays:since(nwDayKey(d.lentDate||d.date)),due,overdueDays:since(due),hasDue:!!due};
  }).sort((a,b)=>b.overdueDays-a.overdueDays||b.ageDays-a.ageDays);
  if(!rows.length)return null;
  const buckets=AGE_BUCKETS.map(b=>({...b,total:0,count:0}));
  rows.forEach(r=>{const b=buckets.find(x=>r.ageDays<=x.max);b.total+=r.amount;b.count++;});
  const sum=list=>list.reduce((s,r)=>s+r.amount,0),overdue=rows.filter(r=>r.overdueDays>0);
  return {rows,buckets,total:sum(rows),overdueTotal:sum(overdue),overdueCount:overdue.length,noDueCount:rows.filter(r=>!r.hasDue).length};
}

// Dividends and interest, apart from gains on sales.
function buildIncomeReport(){
  const rows=(state.transactions||[]).filter(t=>t&&t.txType==='income');
  if(!rows.length)return null;
  let total=0;const byMonth={},bySource={};
  rows.forEach(t=>{
    const v=num(t.amount),k=String(t.date||'').slice(0,7),name=stripParens(txDisplayName(t)||'Unknown');
    total+=v;if(k)byMonth[k]=(byMonth[k]||0)+v;bySource[name]=(bySource[name]||0)+v;
  });
  const months=Object.keys(byMonth).sort(),first=new Date(months[0]+'-01'),now=new Date();
  // The average is over the months that passed, not only the ones with a payment.
  const spanMonths=Math.max(1,(now.getFullYear()-first.getFullYear())*12+now.getMonth()-first.getMonth()+1);
  return {total,monthlyAvg:total/spanMonths,months,byMonth,sources:Object.entries(bySource).sort((a,b)=>b[1]-a[1]),count:rows.length,since:months[0],spanMonths};
}

// SELLING, IN HINDSIGHT
// (sale price - today's price) x quantity: above zero means selling saved money.
// Leaves out what the money did next, fees, taxes, and splits or bonus shares.
const HS_SRC={
  live:{lbl:'live',why:''},nepse:{lbl:'NEPSE',why:''},manual:{lbl:'your price',why:''},
  none:{lbl:'no price',why:'No current price for it yet'},gone:{lbl:'removed',why:'No longer in your assets'},
};
// Where the comparison price came from matters: a typed price is not a market price.
function hindsightPrice(a,txName){
  if(a){
    if(a.coinId&&livePrices[a.coinId])return {price:getAssetCurrentPrice(a),src:'live'};
    const q=nepseQuote(a);
    if(q&&q.price>0)return {price:nprToBase(q.price),src:'nepse'};
    if(a.currentPrice!=null&&a.currentPrice!==''&&!isNaN(a.currentPrice))return {price:num(a.currentPrice),src:'manual'};
    return {price:null,src:'none'};
  }
  // Removed after selling: the exchange still quotes it.
  const q=nepsePrices[String(txName||'').trim().toUpperCase()];
  return q&&q.price>0?{price:nprToBase(q.price),src:'nepse'}:{price:null,src:'gone'};
}
// One row per thing sold, at its average sale price, best decision first.
function hindsightRows(){
  const groups=new Map();
  (state.transactions||[]).forEach(t=>{
    // A withdrawal from a bank account is stored as a sell. It is not one.
    if(!t||t.txType!=='sell'||t.transfer||t.category==='liquidity')return;
    const qty=num(t.qty),per=num(t.perUnit);
    if(!(qty>0)||!(per>0))return;
    const key=t.assetId||('name:'+String(t.name||'').toLowerCase()+'|'+t.category);
    let g=groups.get(key);
    if(!g)groups.set(key,g={key,assetId:t.assetId||null,name:t.name||'Unnamed',category:t.category,qty:0,proceeds:0,sales:[],first:t.date,last:t.date});
    g.qty+=qty;g.proceeds+=qty*per;g.sales.push({date:t.date,qty,per});
    if(new Date(t.date)<new Date(g.first))g.first=t.date;
    if(new Date(t.date)>new Date(g.last))g.last=t.date;
  });
  return [...groups.values()].map(g=>{
    const a=g.assetId?state.assets.find(x=>x.id===g.assetId):null,{price,src}=hindsightPrice(a,g.name);
    const sellPrice=g.proceeds/g.qty,known=price!==null&&isFinite(price),diff=known?sellPrice-price:null;
    return {...g,asset:a,sellPrice,unit:(a&&a.unit)||(g.category==='stock'?'kitta':String((a&&a.ticker)||'').trim()||'unit'),
      ltp:price,src,diff,total:known?diff*g.qty:null};
  }).sort((x,y)=>x.total===null?(y.total===null?y.proceeds-x.proceeds:1):y.total===null?-1:y.total-x.total);
}
function hindsightTotals(rows){
  let saved=0,missed=0,priced=0;
  rows.forEach(r=>{if(r.total===null)return;priced++;if(r.total>=0)saved+=r.total;else missed-=r.total;});
  return {saved,missed,net:saved-missed,priced,unpriced:rows.length-priced};
}

// Money put in per month and type, for the months that `by` covers.
function buildMonthlyInvested(){
  const by={};
  (state.transactions||[]).forEach(t=>{
    if(!t||t.txType==='sell'||t.txType==='income'||t.transfer)return;
    const k=monthKey(t.date),c=CAT_ORDER.includes(t.category)?t.category:'other';if(!k)return;
    (by[k]=by[k]||{})[c]=(by[k][c]||0)+num(t.amount);
  });
  return Object.keys(by).length?by:null;
}
// Every month from the 12th last one with an entry up to now, so gaps show as gaps.
function monthSpan(keys){
  const act=[...keys].sort().slice(-12),now=monthKey(new Date()),end=act[act.length-1]>now?act[act.length-1]:now,out=[];
  let [y,m]=act[0].split('-').map(Number);
  for(let k=act[0];k<=end;){out.push(k);if(++m>12){m=1;y++;}k=y+'-'+String(m).padStart(2,'0');}
  return out.slice(-36);
}

// FORECAST: a straight line through the daily net worth.
function linregNetWorth(){
  const hist=(state.pnlHistory||[]).slice().sort((a,b)=>a.date<b.date?-1:1);
  if(hist.length<2)return null;
  const t0=new Date(hist[0].date).getTime(),pts=hist.map(p=>({x:(new Date(p.date).getTime()-t0)/864e5,y:p.netWorth}));
  const n=pts.length,sum=f=>pts.reduce((s,p)=>s+f(p),0),sx=sum(p=>p.x),sy=sum(p=>p.y),den=n*sum(p=>p.x*p.x)-sx*sx;
  if(den===0)return null;
  const slope=(n*sum(p=>p.x*p.y)-sx*sy)/den,intercept=(sy-slope*sx)/n;
  const ssTot=sum(p=>(p.y-sy/n)**2),ssRes=sum(p=>(p.y-slope*p.x-intercept)**2);
  return {slope,intercept,t0,lastX:pts[n-1].x,lastY:pts[n-1].y,r2:ssTot>0?Math.max(0,1-ssRes/ssTot):0,residStd:Math.sqrt(ssRes/Math.max(1,n-2)),n};
}

// THE PAGE
function renderAnalytics(){
  const none=!state.assets.length&&!state.transactions.length&&!state.debts.length;
  el('anEmpty').hidden=!none;el('report').hidden=none;
  if(none)return;
  renderGain();renderTypes();renderReturns();renderPnLSplit();renderIncomeReport();renderHindsight();
  renderTreemap();renderMix();renderRebalance();renderMonthly();
  renderAgeing();renderLending();renderForecast();syncNext();
  document.querySelectorAll('#report .fig-body:not(.seen)').forEach(n=>whenSeen(n,()=>n.classList.add('seen')));
  drawVisibleDeferred();requestAnimationFrame(syncJumper);
}
function repVar(c){return `var(--c-${CAT_ORDER.includes(c)?c:'other'})`;}
function repMove(p){return (p<0?'down ':'up ')+Math.abs(p).toFixed(1)+'%';}
function repTone(v){return v>0?'green':v<0?'red':'';}
function repRate(){return getCurrRate(currentCurrency.code);}
// Say the answer. A figure without data steps aside: `none` is [why,button,action] for the list below.
function repFig(id,title,sub,none){
  const f=el(id);f.hidden=!!none;f._none=none&&[title,...none];
  f.querySelector('h3').textContent=title;f.querySelector('.fig-sub').textContent=sub||'';
}
// One list per section says what its missing figures wait for.
function syncNext(){
  document.querySelectorAll('.rep-sec').forEach(s=>{
    const figs=[...s.querySelectorAll('.fig')],todo=figs.filter(f=>f.hidden),box=s.querySelector('.rep-next');
    const all=todo.length===figs.length,cols=s.querySelector('.rep-cols');if(cols)cols.hidden=all;
    box.hidden=!todo.length;
    box.innerHTML=(all?'':'<h3>Still to come</h3>')+'<ul class="panel">'+todo.map(f=>{const [name,why,btn,go]=f._none;
      return `<li><b>${esc(name)}</b><span>${esc(why)}</span>${btn?`<button class="link-btn" onclick="${go}">${esc(btn)}</button>`:''}</li>`;}).join('')+'</ul>';
  });
}
const REP_ADD=['Add an asset',"goPage('assets');openAddAsset()"];
// Name and value, a bar from zero, and a note under each end. `at` puts the reference mark on the bar.
function repRow(r){
  const t=r.go?'button':'div';
  return `<${t} class="rep-row"${r.go?` onclick="${r.go}"`:''} style="--c:${r.c}"><span class="rep-name">${esc(r.n)}</span><b class="num${r.dim?' text2':''}">${esc(r.v)}</b>${repBar(r.w,r.at)}`
    +`<span class="rep-note">${esc(r.l)}</span><span class="rep-note num ${r.cls||''}">${esc(r.r)}</span></${t}>`;
}
function repBar(w,at){return `<span class="rep-bar" aria-hidden="true"><i style="width:${w.toFixed(2)}%"></i>${at==null?'':`<u style="left:${at.toFixed(2)}%"></u>`}</span>`;}
// Redraw without losing the keyboard's place: the button at the same spot takes the focus back.
function repKeep(fn){
  const was=document.activeElement,host=was&&was.parentElement&&was.parentElement.closest('#report [id]'),i=host?[...host.querySelectorAll('button')].indexOf(was):-1;
  fn();haptic('tap');
  if(i<0||was.isConnected)return;
  const b=host.querySelectorAll('button')[i];if(b)b.focus({preventScroll:true});
}
// Never rounds a real share down to nothing.
function repShare(v,total,d=0){const p=total>0?v/total*100:0,min=10**-d;return p>0&&p<min/2?`<${min}%`:p.toFixed(d)+'%';}
// Rows on one shared zero line; bars run right for a gain and left for a loss.
function repZero(rows){
  const lo=Math.min(0,...rows.map(r=>r.x)),hi=Math.max(0,...rows.map(r=>r.x)),span=hi-lo||1,z=-lo/span*100;
  return `<div class="zero-set" style="--z:${z.toFixed(2)}%">${rows.map(r=>{
    const t=r.go?'button':'div',w=Math.abs(r.x)/span*100;
    return (r.gap||'')+`<${t} class="zero-row${r.cls?' '+r.cls:''}"${r.go?` onclick="${r.go}"`:''}><span class="zero-name">${esc(r.n)}${r.sub?`<small>${esc(r.sub)}</small>`:''}</span>`
      +`<span class="zero-bar" aria-hidden="true">${r.x?`<i class="${r.x<0?'dn':'up'}" style="width:max(2px,${w.toFixed(2)}%)"></i>`:''}</span><b class="num">${esc(r.v)}</b></${t}>`;}).join('')}</div>`;
}
function repKey(items){return items.map(([c,l,v])=>`<span style="--c:${c}">${esc(l)}${v?` <b class="num">${esc(v)}</b>`:''}</span>`).join('');}

// SECTION JUMPER
const REP_SECS=['repPerf','repOwn','repLent','repAhead'];
let _jumpHold=0,_jumpRaf=0;
function repJumpTo(id){haptic('tap');_jumpHold=performance.now()+1000;markSection(id);el(id).scrollIntoView({behavior:motionOff()?'auto':'smooth'});}
function markSection(id){
  const row=el('repJump');
  row.querySelectorAll('button').forEach(b=>{
    const on=b.dataset.sec===id;if(on===(b.getAttribute('aria-current')==='true'))return;
    if(!on){b.removeAttribute('aria-current');return;}
    b.setAttribute('aria-current','true');
    row.scrollTo({left:b.offsetLeft-(row.clientWidth-b.offsetWidth)/2,behavior:motionOff()?'auto':'smooth'});
  });
}
function syncJumper(){
  if(currentPage!=='analytics'||el('report').hidden)return;
  const bar=el('repJump').parentElement,b=bar.getBoundingClientRect();
  const stuck=b.top<=el('hdr').offsetHeight+1&&scrollY>8;bar.classList.toggle('stuck',stuck);document.body.classList.toggle('jump-stuck',stuck);
  if(performance.now()<_jumpHold)return;
  const end=innerHeight+scrollY>=document.documentElement.scrollHeight-4&&scrollY>8;
  markSection(end?REP_SECS[3]:REP_SECS.filter((id,i)=>!i||el(id).getBoundingClientRect().top<=Math.max(b.bottom+90,innerHeight*.36)).pop());
}
addEventListener('scroll',()=>{if(currentPage==='analytics'&&!_jumpRaf)_jumpRaf=requestAnimationFrame(()=>{_jumpRaf=0;syncJumper();});},{passive:true});

// PERFORMANCE
// The gain, and one line that runs from what was put in to what it is worth.
function renderGain(){
  const {invested,current,realized,pnl,pct}=portfolioPnL(),none=!invested&&!current&&!realized,up=pnl>=0,grown=current>=invested,top=Math.max(invested,current)||1;
  el('anStats').hidden=none;el('repPerfH').classList.toggle('sr-only',!none);
  el('gainLbl').textContent=up?'Gain so far':'Loss so far';
  animateNum('gainAmt',pnl,signed);el('gainAmt').className='gain-amt '+repTone(pnl);
  el('gainPct').innerHTML=`<b class="${repTone(pct)}">${signedPct(pct,2)}</b> on what you put in${realized?`, with ${esc(signed(realized))} from sales`:''}`;
  const ends=[['Put in',invested],['Worth now',current]];
  el('gainLine').classList.toggle('dn',!grown);
  el('gainLine').innerHTML=`<div class="gain-bar" aria-hidden="true"><i style="flex-grow:${(Math.min(invested,current)/top*1000).toFixed(1)}"></i><i style="flex-grow:${(Math.abs(current-invested)/top*1000).toFixed(1)}"></i></div>`
    +`<dl>${(grown?ends:ends.reverse()).map(([l,v])=>`<div><dt>${l}</dt><dd class="num">${esc(fmt(v))}</dd></div>`).join('')}</dl>`;
}
function renderTypes(){
  const by={};let total=0;
  state.assets.forEach(a=>{const r=by[a.category]=by[a.category]||{inv:0,cur:0},v=getAssetCurrentValue(a);r.inv+=assetCost(a);r.cur+=v;total+=v;});
  const rows=Object.entries(by).map(([c,r])=>({c,...r,p:r.cur-r.inv,pct:r.inv>0?(r.cur-r.inv)/r.inv*100:0})).sort((a,b)=>b.cur-a.cur);
  if(!rows.length){repFig('figTypes','Invested against value','',['Each type of asset, what you put in against what it is worth.',...REP_ADD]);return;}
  const best=[...rows].sort((a,b)=>b.pct-a.pct)[0],flat=rows.every(r=>Math.abs(r.pct)<.05);
  repFig('figTypes',flat?'Each type is worth what you put in':rows.length<2?`${catLabel(best.c)} is ${repMove(best.pct)}`:`${catLabel(best.c)} is ${best.pct>0?'up most':'down least'}, ${signedPct(best.pct)}`,'Each type now, against what you put in');
  const max=Math.max(...rows.map(r=>Math.max(r.inv,r.cur)))||1,share=r=>repShare(r.cur,total,1),cell=(k,v,cls,u)=>`<td role="cell" class="t-${k} ${cls||''}">${esc(v)}${u?`<span class="t-u"> ${u}</span>`:''}</td>`;
  el('catTableWrap').innerHTML=`<table class="rep-types" role="table"><thead role="rowgroup"><tr role="row">${['Type','Put in','Worth now','Gain','Return','Share'].map(h=>`<th role="columnheader" scope="col">${h}</th>`).join('')}</tr></thead>`
    +`<tbody role="rowgroup">${rows.map(r=>`<tr role="row" style="--c:${repVar(r.c)}"><th role="rowheader" scope="row"><button onclick="openAssetsOf('${jsAttr(r.c)}')">${esc(catLabel(r.c))}<small class="t-u" aria-hidden="true">${share(r)}</small></button></th>`
      +cell('in',fmt(r.inv),'','put in')+cell('now',fmt(r.cur))+cell('gain',signed(r.p),repTone(r.p))+cell('ret',signedPct(r.pct),repTone(r.pct))+cell('share',share(r))
      +`<td aria-hidden="true" class="t-bar">${repBar(r.cur/max*100,r.inv/max*100)}</td></tr>`).join('')}</tbody></table>`;
}
// Returns, ranked. A long list shows both ends and folds the middle.
let retAll=false;
function toggleRetAll(){retAll=!retAll;repKeep(renderReturns);}
function renderReturns(){
  const known=state.assets.map(a=>({a,p:getAssetPnLPct(a)})).filter(x=>x.p!==null),pegged=known.filter(x=>isStablecoin(x.a)).map(x=>x.a.ticker||x.a.name);
  const rows=known.filter(x=>!isStablecoin(x.a)).sort((x,y)=>y.p-x.p),n=rows.length;
  if(!n){repFig('figReturns','Return on each holding','',['Every holding with a buy price and a price today, ranked best to worst.']);return;}
  const top=rows[0],who=clip(stripParens(top.a.name),24);
  repFig('figReturns',n<2?`${who} is ${repMove(top.p)}`:top.p>0?`${who} leads at ${signedPct(top.p)}`:`${who} is down least, ${signedPct(top.p)}`,'Return on each holding since you bought it');
  const fold=n>12&&!retAll,shown=fold?[...rows.slice(0,6),...rows.slice(-5)]:rows;
  const more=t=>`<button class="rep-more" onclick="toggleRetAll()">${t}</button>`;
  el('returnsBody').innerHTML=repZero(shown.map(({a,p},i)=>({n:stripParens(a.name),x:Math.abs(p)<.05?0:p,v:signedPct(Math.abs(p)<.05?0:p),go:`openAssetDetail('${jsAttr(a.id)}')`,gap:fold&&i===6?more(`Show ${n-11} between`):''})))
    +(retAll&&n>12?more('Show fewer'):'')
    +(pegged.length?`<p class="fig-note">${esc(pegged.join(', '))} ${pegged.length>1?'are stablecoins, left out because they hold their':'is a stablecoin, left out because it holds its'} value on purpose.</p>`:'');
}
function renderPnLSplit(){
  const s=buildPnLSplit();
  if(!s.sellCount&&!s.priced){repFig('figSplit','Taken and on paper','',['Gains you banked by selling, against gains that are still only a price.']);return;}
  const said=(v,up,dn)=>`${fmt(Math.abs(v))} ${v<0?dn:up}`;
  repFig('figSplit',(s.sellCount?said(s.realized,'taken','lost in sales'):'Nothing sold yet')+', '+said(s.unrealized,'on paper','down on paper'),'Realised is banked by a sale. Unrealised is only a price.');
  el('pnlSplitBody').innerHTML=repZero([
    {n:'Realised',sub:plural(s.sellCount,'sale'),x:s.realized,v:signed(s.realized)},
    {n:'Unrealised',sub:plural(s.priced,'holding')+(s.unpriced?`, ${s.unpriced} unpriced`:'')+(s.unrealizedPct===null?'':`, ${signedPct(s.unrealizedPct)}`),x:s.unrealized,v:signed(s.unrealized)},
    {n:'Total',x:s.total,v:signed(s.total),cls:'total'}]);
  // One month needs no chart.
  const one=s.months.length===1,box=el('realisedWrap');
  el('realisedNote').textContent=one?`All of it realised in ${monthLabel(s.months[0])}`:'Realised by month';
  el('realisedNote').hidden=!s.months.length;box.hidden=s.months.length<2;
  if(box.hidden)return;
  const xs=monthSpan(s.months),rate=repRate(),v=xs.map(m=>num(s.monthly[s.months.indexOf(m)]));
  deferChart(el('realisedChart'),()=>drawPlot('realisedChart',{name:'Realised gain by month',bars:true,xs,
    sets:[{data:v.map(x=>x*rate),color:v.map(x=>cssVar(x<0?'--red':'--green'))}],
    read:i=>({title:monthLabel(xs[i]),val:signed(v[i]),cls:repTone(v[i])})}),true);
}
function renderIncomeReport(){
  const r=buildIncomeReport();
  if(!r){repFig('figIncome','Income received','',['Record a dividend or interest on a holding and it adds up here by month.']);return;}
  repFig('figIncome',`Your holdings have paid ${fmt(r.total)}`,`${plural(r.count,'payment')} since ${monthLabel(r.since)}, ${fmt(r.monthlyAvg)} a month on average`);
  const max=r.sources[0][1]||1;
  el('incomeSources').innerHTML=r.sources.slice(0,8).map(([n,v])=>`<div class="src-row"><span>${esc(n)}</span><b class="num">${esc(fmt(v))}</b>${repBar(Math.max(0,v)/max*100)}</div>`).join('');
  // The last 12 calendar months, gaps included.
  const now=new Date(),xs=Array.from({length:12},(_,i)=>monthKey(new Date(now.getFullYear(),now.getMonth()-11+i,1)));
  const v=xs.map(k=>num(r.byMonth[k])),upTo=k=>r.months.filter(m=>m<=k).reduce((s,m)=>s+r.byMonth[m],0),rate=repRate();
  deferChart(el('incomeChart'),()=>drawPlot('incomeChart',{name:'Income by month',bars:true,xs,sets:[{data:v.map(x=>x*rate),color:cssVar('--green')}],
    read:i=>({title:monthLabel(xs[i]),val:fmt(v[i]),rows:[[null,'All time by then',fmt(upTo(xs[i]))]]})}),true);
}

// SELLING, IN HINDSIGHT
let hsOpen=new Set(),hsFilter='all',hsShowAll=false;
const HS_PAGE=5,HS_KINDS={stock:'Stock',crypto:'Crypto',commodity:'Gold and silver',other:'Other'};
function repKind(r){return r.category in HS_KINDS?r.category:'other';}
function hsMatches(r){return hsFilter==='all'||repKind(r)===hsFilter;}
function toggleHsAll(){hsShowAll=!hsShowAll;repKeep(renderHindsight);}
function setHsFilter(k){hsFilter=k;hsShowAll=false;repKeep(renderHindsight);}
function toggleHsRow(key){if(!hsOpen.delete(key))hsOpen.add(key);repKeep(renderHindsight);}
// Unit prices in full.
function fmtUnit(v){
  const s=currentCurrency.sym;if(state.settings.hideBalance)return s+'••••';
  const x=num(v)*repRate();
  return (x<0?'-':'')+s+Math.abs(x).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
}
function renderHindsight(){
  const all=hindsightRows(),kinds=Object.keys(HS_KINDS).filter(k=>all.some(r=>repKind(r)===k));
  if(!all.length){repFig('figHindsight','Selling, in hindsight','',['After your first sale, the price you got against the price today.']);return;}
  if(hsFilter!=='all'&&!kinds.includes(hsFilter))hsFilter='all';
  const rows=all.filter(hsMatches),t=hindsightTotals(rows),priced=rows.filter(r=>r.total!==null);
  repFig('figHindsight',!t.priced?'Nothing to compare your sales with yet':Math.abs(t.net)<.005?'Selling and holding came out even':t.net>0?`Selling left you ${fmt(t.net)} better off`:`Holding would have left you ${fmt(-t.net)} better off`,
    t.priced?`Your sale price against today's price, for ${plural(t.priced,'holding')}${t.unpriced?`. ${t.unpriced} more with no price`:''}`:'None of what you sold has a price today');
  el('hsFilterRow').hidden=kinds.length<2;
  el('hsFilterRow').innerHTML=['all',...kinds].map(k=>`<button class="rep-chip" aria-pressed="${k===hsFilter}" onclick="setHsFilter('${k}')">${k==='all'?'All':HS_KINDS[k]}</button>`).join('');
  const call=(l,v,r)=>`<div><dt>${l}</dt><dd class="num ${repTone(v)}">${esc(fmt(Math.abs(v)))}</dd>${r?`<dd class="pair-sub">${esc(r)}</dd>`:''}</div>`;
  const best=priced[0],worst=priced[priced.length-1],named=(r,w)=>`${w}: ${clip(r.name,18)}`;
  el('hsSum').hidden=!t.priced;
  el('hsSum').innerHTML=t.priced?call('Saved by selling',t.saved,best.total>0?named(best,'Best'):'')+call('Profit missed',-t.missed,worst.total<0?named(worst,'Worst'):''):'';
  el('hsList').innerHTML=(hsShowAll?rows:rows.slice(0,HS_PAGE)).map(hsRowHtml).join('')
    +(rows.length>HS_PAGE?`<button class="rep-more" onclick="toggleHsAll()">${hsShowAll?'Show fewer':'Show all '+rows.length}</button>`:'');
  const asOf=[];
  if(rows.some(r=>r.src==='nepse')&&nepseAsOf)asOf.push('NEPSE prices '+(nepseStale?'last seen ':'')+relTime(Date.parse(nepseAsOf)));
  if(rows.some(r=>r.src==='live')&&lastPriceTs)asOf.push('Coin and metal prices '+relTime(lastPriceTs));
  el('hsAsOf').textContent=asOf.join('. ');el('hsAsOf').hidden=!asOf.length;
}
function hsRowHtml(r){
  const sold=`${fmtQty(r.qty,r.asset)} ${r.unit==='unit'&&r.qty!==1?'units':r.unit} sold at ${fmtUnit(r.sellPrice)}`,name=`<span class="hs-name">${esc(r.name)}`;
  if(r.total===null)return `<div class="hs-row"><span class="hs-main">${name}</span><span class="hs-sub">${esc(sold)}</span><span class="hs-sub">${esc(HS_SRC[r.src].why)}</span></span></div>`;
  const many=r.sales.length>1,open=many&&hsOpen.has(r.key),t=many?'button':'div';
  const lots=open?`<div class="hs-lots">${r.sales.slice().sort((a,b)=>new Date(b.date)-new Date(a.date)).map(s=>{const d=(s.per-r.ltp)*s.qty;
    return `<div><span>${esc(formatDate(s.date))}</span><span>${esc(fmtQty(s.qty,r.asset))} at ${esc(fmtUnit(s.per))}</span><b class="num ${repTone(d)}">${esc(signed(d))}</b></div>`;}).join('')}</div>`:'';
  return `<${t} class="hs-row"${many?` onclick="toggleHsRow('${jsAttr(r.key)}')" aria-expanded="${open}"`:''}><span class="hs-main">${name}${many?`<small>${r.sales.length} sales ${svgIcon('chevron',14)}</small>`:''}</span>`
    +`<span class="hs-sub">${esc(sold)}</span><span class="hs-sub">Now ${esc(fmtUnit(r.ltp))}${r.src==='manual'?', a price you typed':''}</span></span>`
    +`<span class="hs-tot"><b class="num ${repTone(r.total)}">${esc(signed(r.total))}</b><small class="num">${esc(fmtUnit(Math.abs(r.diff)))} each</small></span></${t}>${lots}`;
}
async function refreshHindsight(){
  const b=el('hsRefresh');b.classList.add('spin');haptic('tap');
  try{await Promise.all([fetchPrices(true),fetchNepse(true)]);}catch(e){}
  b.classList.remove('spin');renderHindsight();toast('Prices refreshed','success');
}

// WHAT YOU OWN
// Squarified treemap in real pixels: fill along the shorter side while the tiles keep getting squarer.
function squarify(items,x,y,w,h){
  const out=[],list=items.slice(),k=w*h/items.reduce((s,i)=>s+i.value,0);
  const worst=(row,side)=>{const s=row.reduce((a,i)=>a+i.value*k,0),v=row.map(i=>i.value*k);return Math.max(side*side*Math.max(...v)/(s*s),s*s/(side*side*Math.min(...v)));};
  while(list.length){
    const side=Math.min(w,h),row=[list.shift()];
    while(list.length&&worst([...row,list[0]],side)<=worst(row,side))row.push(list.shift());
    const thick=row.reduce((a,i)=>a+i.value*k,0)/side;let p=0;
    row.forEach(i=>{const len=i.value*k/thick;out.push(w>=h?{...i,x,y:y+p,w:thick,h:len}:{...i,x:x+p,y,w:len,h:thick});p+=len;});
    if(w>=h){x+=thick;w-=thick;}else{y+=thick;h-=thick;}
  }
  return out;
}
// Green for a gain, red for a loss, stronger the bigger it is; under 0.05% is neutral.
function treemapTint(p){
  if(p==null||Math.abs(p)<.05)return 'var(--raised)';
  return `color-mix(in oklab,var(--${p>0?'green':'red'}) ${(16+Math.min(1,Math.abs(p)/25)*24).toFixed(0)}%,var(--card))`;
}
// Holdings under this share roll into one tile.
const TM_MIN_SHARE=.012,TM_LIST=8;
let tmShowAll=false,tmView='map',_tmWidth=0,_tmTotal=0,_tmTiles=[];
try{if(localStorage.getItem('pf_tm_view')==='list')tmView='list';}catch(e){}
// In the map the smallest holdings open into a map of their own; in the list it shows every row.
function tmToggleAll(){
  const map=el('treemap'),rest=!tmShowAll&&map.querySelector('.rest');
  tmShowAll=!tmShowAll;
  const s=rest&&rest.style,from=s?`inset(${s.top} ${map.clientWidth-parseFloat(s.left)-parseFloat(s.width)}px ${map.clientHeight-parseFloat(s.top)-parseFloat(s.height)}px ${s.left} round 5px)`:'';
  repKeep(renderTreemap);
  if(tmView==='map'&&!motionOff()&&map.animate)map.animate(s?[{clipPath:from},{clipPath:'inset(0px round 18px)'}]:[{opacity:0},{opacity:1}],{duration:s?420:180,easing:'cubic-bezier(.22,1,.36,1)'});
}
function setTmView(v){
  tmView=v==='list'?'list':'map';tmShowAll=false;
  try{localStorage.setItem('pf_tm_view',tmView);}catch(e){}
  renderTreemap();haptic('tap');
  const n=el(tmView==='map'?'treemap':'treemapList');
  if(!motionOff()&&n.animate)n.animate([{opacity:0},{opacity:1}],180);
}
function repPct(p){return p==null?'':signedPct(Math.abs(p)<.05?0:p);}
function renderTreemap(){
  const items=state.assets.map(a=>({id:a.id,c:a.category,name:stripParens(a.name),value:getAssetCurrentValue(a),pct:getAssetPnLPct(a)})).filter(i=>i.value>0).sort((a,b)=>b.value-a.value);
  if(items.length<2){repFig('figTreemap','Each holding by its size','',[items.length?'With a second holding, this shows how they compare in size.':'A map of what you own, the biggest holdings largest.',...REP_ADD]);return;}
  const total=items.reduce((s,i)=>s+i.value,0),map=tmView==='map';
  repFig('figTreemap',`${clip(items[0].name,28)} is ${repShare(items[0].value,total)} of what you own`,`${plural(items.length,'holding')}, ${map?'each tile sized by its value':'largest first'}`);
  [['tmSegMap',map],['tmSegList',!map]].forEach(([id,on])=>{el(id).classList.toggle('on',on);el(id).setAttribute('aria-pressed',on);});
  el('treemap').hidden=el('treemapLegend').hidden=!map;el('treemapList').hidden=map;
  if(map)renderTiles(items,total);
  else el('treemapList').innerHTML=(tmShowAll?items:items.slice(0,TM_LIST)).map(i=>repRow({n:i.name,v:fmt(i.value),c:repVar(i.c),w:i.value/items[0].value*100,l:repShare(i.value,total,1)+' of total',
    r:repPct(i.pct),cls:repTone(Math.abs(num(i.pct))<.05?0:i.pct),go:`openAssetDetail('${jsAttr(i.id)}')`})).join('')
    +(items.length>TM_LIST?`<button class="rep-more" onclick="tmToggleAll()">${tmShowAll?'Show fewer':'Show all '+items.length}</button>`:'');
}
// The read-out for a tile under the pointer or in focus, small ones included; -1 puts it away.
function tmRead(i){
  const tip=el('tmTip'),t=_tmTiles[i];tip.classList.toggle('show',!!t);if(!t)return;
  const p=repPct(t.pct),row=(l,v,cls)=>`<div class="tip-row"><span>${l}</span><b class="${cls||''}">${esc(v)}</b></div>`;
  tip.innerHTML=`<div class="tip-val">${esc(fmt(t.value))}</div><div class="tip-date">${esc(clip(t.name,40))}</div><div class="tip-rows">${row('Share of the total',repShare(t.value,_tmTotal,1))}${p?row('Return',p,p[0]==='+'?'up':'dn'):''}</div>`;
  const w=tip.offsetWidth,h=tip.offsetHeight,W=el('treemap').clientWidth,top=t.y-h-6;
  tip.style.transform=`translate(${Math.max(0,Math.min(W-w,t.x+t.w/2-w/2)).toFixed(0)}px,${(top>-h/2?top:Math.min(t.y+t.h+6,el('treemap').clientHeight-h/2)).toFixed(0)}px)`;
}
function bindTiles(){
  const map=el('treemap'),at=e=>{const t=e.target.closest('.tm-tile');tmRead(t?+t.dataset.i:-1);},off=()=>tmRead(-1);
  map.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')at(e);});
  map.addEventListener('pointerleave',off);
  map.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))at(e);});
  map.addEventListener('focusout',off);
}
function renderTiles(items,total){
  const host=el('treemap'),tiny=items.filter(i=>i.value/total<TM_MIN_SHARE),fold=tiny.length>1,inside=fold&&tmShowAll,part=tiny.reduce((s,i)=>s+i.value,0);
  _tmTotal=total;
  const laid=inside?tiny:fold?items.filter(i=>!tiny.includes(i)):[...items];
  if(fold&&!inside)laid.push({id:null,name:tiny.length+' smaller',value:part,pct:null});
  if(inside)el('figTreemap').querySelector('.fig-sub').textContent=`The ${tiny.length} smallest, ${repShare(part,total,1)} of the total between them`;
  laid.sort((a,b)=>b.value-a.value);
  const w=_tmWidth=host.clientWidth||340,h=Math.round(Math.min(w*(w>520?.68:1.18),Math.max(260,150+laid.length*(w>520?22:30))));
  host.style.height=h+'px';
  tmRead(-1);_tmTiles=squarify(laid,0,0,w,h);
  host.innerHTML=_tmTiles.map((t,i)=>{
    const p=repPct(t.pct),big=t.w>150&&t.h>110,name=t.w>=46&&t.h>=26,val=t.w>=66&&t.h>=46,ret=p&&t.w>=66&&t.h>=66;
    return `<button data-i="${i}" class="tm-tile${big?' big':''}${t.id?'':' rest'}" onclick="${t.id?`openAssetDetail('${jsAttr(t.id)}')`:'tmToggleAll()'}" style="left:${t.x.toFixed(1)}px;top:${t.y.toFixed(1)}px;width:${t.w.toFixed(1)}px;height:${t.h.toFixed(1)}px;--tint:${treemapTint(t.pct)}"`
      +` aria-label="${esc(t.name+', '+fmt(t.value)+(p?', '+p:'')+(t.id?'':', open'))}"><span>${name?`<b>${esc(t.name)}</b>`:''}${val?`<span class="num">${esc(fmt(t.value))}</span>`:''}${ret?`<span class="num">${p}</span>`:''}</span></button>`;
  }).join('');
  el('tmFold').hidden=!fold;el('tmFold').textContent=inside?'Back to all':`Open the ${tiny.length} smallest`;
}
function repDay(d){return fmtDayShort(d,true);}
function renderMix(){
  const d=buildCompositionSeries();
  if(!d||d.dates.length<2){repFig('figMix','Your mix over time','',[d?'With entries on two or more dates, this shows how your mix changes.':'How the money in each type changes, once you record a few buys.']);return;}
  const last=d.dates.length-1,at=(c,i)=>d.series[c][i],sum=i=>d.cats.reduce((s,c)=>s+at(c,i),0),now=d.cats.map(c=>[c,at(c,last)]).sort((a,b)=>b[1]-a[1]),tot=sum(last)||1;
  const pct=v=>repShare(v,tot),rate=repRate();
  repFig('figMix',sum(last)>0?`${catLabel(now[0][0])} took ${pct(now[0][1])} of what you put in`:'Everything you put in has been sold','Money in each type over time, at cost');
  el('mixKey').innerHTML=repKey(now.map(([c,v])=>[repVar(c),catLabel(c),pct(v)]));
  deferChart(el('compositionChart'),()=>drawPlot('compositionChart',{name:'Money in each type over time, at cost',xs:d.dates.map(dayNum),stacked:true,step:true,
    sets:d.cats.map((c,k)=>({data:d.series[c].map(v=>v*rate),color:CAT_COLORS[c],fill:hexA(CAT_COLORS[c],.3),to:k?'-1':'origin'})),
    read:i=>({title:repDay(d.dates[i]),val:fmt(sum(i)),rows:[...d.cats].reverse().filter(c=>at(c,i)>0).map(c=>[repVar(c),catLabel(c),fmt(at(c,i))])})}),true);
}
function renderMonthly(){
  const by=buildMonthlyInvested();
  if(!by){repFig('figMonthly','Put in each month','',['Each buy you record adds to its month here.']);return;}
  const xs=monthSpan(Object.keys(by)),cats=CAT_ORDER.filter(c=>xs.some(m=>by[m]&&by[m][c]>0)),of=(m,c)=>num(by[m]&&by[m][c]),sum=m=>cats.reduce((s,c)=>s+of(m,c),0);
  const top=[...xs].sort((a,b)=>sum(b)-sum(a))[0],rate=repRate();
  repFig('figMonthly',`${monthLabel(top)} was your biggest month, ${fmt(sum(top))}`,'New money into holdings, by month and type');
  el('monthKey').innerHTML=repKey(cats.map(c=>[repVar(c),catLabel(c)]));
  deferChart(el('monthlyChart'),()=>drawPlot('monthlyChart',{name:'New money by month',bars:true,stacked:true,xs,sets:cats.map(c=>({data:xs.map(m=>of(m,c)*rate),color:CAT_COLORS[c]})),
    read:i=>({title:monthLabel(xs[i]),val:fmt(sum(xs[i])),rows:[...cats].reverse().filter(c=>of(xs[i],c)>0).map(c=>[repVar(c),catLabel(c),fmt(of(xs[i],c))])})}),true);
}

// AGAINST YOUR TARGETS
function openAllocTargets(){renderAllocTargetRows();openModal('allocTargetsModal');}
function clearAllocTargets(){state.settings.allocTargets={};saveState();renderAllocTargetRows();renderRebalance();haptic('tap');toast('Targets cleared');}
// Whole percentages of today's mix that add up to 100, as a starting point.
function allocFromToday(){
  const by=allocCurrentByCat(),tot=Object.values(by).reduce((s,v)=>s+v,0);if(!(tot>0))return;
  const p=CAT_ORDER.map(c=>({c,x:by[c]/tot*100})).filter(r=>r.x>0);p.forEach(r=>{r.n=Math.floor(r.x);});
  let left=100-p.reduce((s,r)=>s+r.n,0);[...p].sort((a,b)=>b.x%1-a.x%1).forEach(r=>{if(left-->0)r.n++;});
  state.settings.allocTargets=Object.fromEntries(p.filter(r=>r.n).map(r=>[r.c,r.n]));
  saveState();renderAllocTargetRows();renderRebalance();haptic('tap');
}
function renderAllocTargetRows(){
  const t=allocTargets(),by=allocCurrentByCat(),tot=Object.values(by).reduce((s,v)=>s+v,0);
  el('allocTargetRows').innerHTML=CAT_ORDER.map(c=>`<label class="target-row" style="--c:${repVar(c)}"><span class="rep-name">${esc(catLabel(c))}<small>${tot>0?(by[c]/tot*100).toFixed(1)+'% now':''}</small></span>`
    +`<span class="target-in"><input class="form-input num" type="number" min="0" max="100" inputmode="numeric" value="${t[c]?num(t[c]):''}" placeholder="0" aria-label="${esc(catLabel(c))} target percent" oninput="setAllocTarget('${jsAttr(c)}',this.value);syncAllocTotal();renderRebalance()"/><i aria-hidden="true">%</i></span></label>`).join('');
  el('allocFromToday').hidden=!(tot>0);
  syncAllocTotal();
}
function syncAllocTotal(){
  const t=allocTargets(),n=allocTargetTotal(),full=Math.abs(n-100)<.5;
  el('allocTargetTotal').textContent=n.toFixed(0)+'%';
  // Any total works: targets are scaled to 100.
  el('allocTargetNote').textContent=!n?'Nothing set yet':full?'Adds up':'Will be scaled to 100%';
  el('allocTargetBar').innerHTML=CAT_ORDER.filter(c=>t[c]).map(c=>`<i style="flex-grow:${num(t[c])};--c:${repVar(c)}"></i>`).join('')+(n<99.5?`<i class="rest" style="flex-grow:${100-n}"></i>`:'');
}
function renderRebalance(){
  const p=buildRebalancePlan(num(moneyBase('allocCashInput')));
  el('allocEditBtn').hidden=!p;
  if(!state.assets.length){repFig('figTarget','Against your targets','',['Add what you own, set how much should sit in each type, and this shows what to buy next.']);return;}
  if(!p){
    repFig('figTarget','How should your money be split?','Set the share you want in each type');el('rebalancePlan').hidden=true;
    el('rebalanceBody').innerHTML='<div class="empty-state"><p>This then shows what is over, what is short, and where new money should go.</p><button class="empty-cta" onclick="openAllocTargets()">Set targets</button></div>';
    return;
  }
  const off=[...p.rows].sort((a,b)=>Math.abs(b.driftPct)-Math.abs(a.driftPct))[0],pts=v=>Math.abs(v).toFixed(1)+' points';
  repFig('figTarget',p.maxDrift<5?'You are within 5 points of your targets':`${catLabel(off.cat)} is ${pts(off.driftPct)} ${off.driftPct>0?'over':'under'} target`,'Share now, against the share you want');
  const top=Math.max(...p.rows.map(r=>Math.max(r.currentPct,r.targetPct)))||1;
  el('rebalanceBody').innerHTML=p.rows.map(r=>{const move=Math.abs(r.driftPct)/100*p.total,on=Math.abs(r.driftPct)<.05;
    return repRow({n:catLabel(r.cat),v:on?'On target':(r.driftPct>0?'Sell ':'Buy ')+fmt(move),c:repVar(r.cat),w:r.currentPct/top*100,at:r.targetPct/top*100,
      dim:p.maxDrift>=5&&Math.abs(r.driftPct)<5,
      l:`${fmt(r.value)}, ${repShare(r.value,p.total,1)}`,r:on?`target ${r.targetPct.toFixed(0)}%`:`${pts(r.driftPct)} ${r.driftPct>0?'over':'under'} ${r.targetPct.toFixed(0)}%`,go:`openAssetsOf('${jsAttr(r.cat)}')`});}).join('');
  const by=allocCurrentByCat(),skipped=CAT_ORDER.filter(c=>by[c]>0&&!p.rows.some(r=>r.cat===c)).map(catLabel),notes=[];
  if(p.unallocatedPct>.5||p.targetSum>100.5)notes.push(`Your targets add up to ${p.targetSum.toFixed(0)}%, so they are scaled to 100%.`);
  if(skipped.length)notes.push(`${skipped.join(', ')} ${skipped.length>1?'have':'has'} no target but still ${skipped.length>1?'count':'counts'} in the total.`);
  el('rebalanceNote').textContent=notes.join(' ');el('rebalanceNote').hidden=!notes.length;
  el('rebalancePlan').hidden=false;
  bindMoneyCcy('allocCashInput','allocCashCcyWrap',renderRebalance);
  el('rebalanceBuys').innerHTML=p.buys.length?p.buys.map(b=>`<div class="src-row" style="--c:${repVar(b.cat)}"><span class="rep-name">Buy ${esc(catLabel(b.cat).toLowerCase())}</span><b class="num">${esc(fmt(b.amount))}</b></div>`).join('')
    +`<p class="fig-note">The widest gap goes from ${p.maxDrift.toFixed(1)} to ${pts(p.maxDriftAfter)}. Nothing is sold.</p>`:'<p class="fig-note">Enter an amount to see where to put it without selling anything.</p>';
}

// MONEY LENT
let ageingType='owed';
function setAgeingType(t){ageingType=t;haptic('tap');renderAgeing();}
function renderAgeing(){
  const a=buildDebtAgeing(ageingType),owed=ageingType==='owed';
  [['ageSegOwed',owed],['ageSegIOwe',!owed]].forEach(([id,on])=>{el(id).classList.toggle('on',on);el(id).setAttribute('aria-pressed',on);});
  // The switch stays while the other side has something.
  if(!state.debts.length){repFig('figAge','Who owes you','',['Money you lent or borrowed, by how long it has been out.','Add a debt',"goPage('debts');openAddDebt()"]);return;}
  if(!a){repFig('figAge',owed?'Nobody owes you anything':'You owe nobody','How long the money has been out');el('ageingBody').innerHTML=`<p class="fig-note">${owed?'Money you lend shows here until it is paid back.':'Money you borrow shows here until you pay it back.'}</p>`;return;}
  repFig('figAge',a.overdueCount?`${fmt(a.overdueTotal)} is overdue`:owed?`${fmt(a.total)} owed to you, nothing overdue`:`You owe ${fmt(a.total)}, nothing overdue`,
    a.overdueCount?`Out of ${fmt(a.total)}, by how long it has been out`:'By how long it has been out');
  const used=a.buckets.map((b,i)=>({...b,i:i+1})).filter(b=>b.total>0);
  el('ageingBody').innerHTML=`<div class="age-bar" aria-hidden="true">${used.map(b=>`<i style="flex-grow:${(b.total/a.total*1000).toFixed(1)};--c:var(--age${b.i})"></i>`).join('')}</div>`
    +`<div class="age-key">${used.map(b=>`<div style="--c:var(--age${b.i})"><span class="rep-name">${b.label}<small>${plural(b.count,'entry','entries')}</small></span><b class="num">${esc(fmt(b.total))}</b><span class="num">${esc(repShare(b.total,a.total))}</span></div>`).join('')}</div>`
    +`<div class="panel age-list">${a.rows.slice(0,6).map(r=>`<button class="hs-row" onclick="openDebtDetail('${jsAttr(r.id)}')"><span class="hs-main"><span class="hs-name">${esc(r.name)}</span>`
      +`<span class="hs-sub">${r.overdueDays?`<span class="red">${plural(r.overdueDays,'day')} overdue</span>`:r.hasDue?'Due '+esc(formatDate(r.due)):'No due date'}, out ${plural(r.ageDays,'day')}</span></span><b class="hs-tot num">${esc(fmt(r.amount))}</b></button>`).join('')}`
    +(a.rows.length>6?`<button class="rep-more" onclick="openDebtSide('${ageingType}')">See all ${a.rows.length}</button>`:'')+'</div>'
    +(a.noDueCount?`<p class="fig-note">${a.noDueCount===1?'One entry has no due date, so it never counts':a.noDueCount+' entries have no due date, so they never count'} as overdue.</p>`:'');
}
function renderLending(){
  const d=buildDebtSeries();
  if(!d||d.dates.length<2){repFig('figLending','Lending over time','',[d?'The line starts tomorrow, once there is a second day to plot.':'What was still to be paid back on each day.']);return;}
  const {owed,iowe}=d.series,last=d.dates.length-1,o=owed[last],w=iowe[last],rate=repRate();
  repFig('figLending',o>.005&&w>.005?`${fmt(o)} out with others, ${fmt(w)} borrowed`:o>.005?`${fmt(o)} out with others`:w>.005?`${fmt(w)} borrowed`:'All of it is settled','What was still to be paid back on each day, without interest');
  const has=s=>s.some(v=>v>.005),sets=[];
  if(has(owed))sets.push({data:owed.map(v=>v*rate),color:cssVar('--green'),fill:hexA(cssVar('--green'),.12),to:'origin',dot:true,tag:'Owed to you'});
  if(has(iowe))sets.push({data:iowe.map(v=>-v*rate),color:cssVar('--red'),fill:hexA(cssVar('--red'),.12),to:'origin',dot:true,tag:'You owe',below:true});
  deferChart(el('debtTimeChart'),()=>drawPlot('debtTimeChart',{name:'Money owed to you and money you owe, over time',xs:d.dates.map(dayNum),step:true,sets,
    read:i=>({title:repDay(d.dates[i]),rows:[['var(--green)','Owed to you',fmt(owed[i])],['var(--red)','You owe',fmt(iowe[i])]]})}),true);
}

// LOOKING AHEAD
let forecastMonths=6;
function setForecastRange(m){forecastMonths=m;haptic('tap');renderForecast();drawVisibleDeferred();}
function renderForecast(){
  document.querySelectorAll('#forecastSeg button').forEach(b=>{const on=+b.dataset.fc===forecastMonths;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  const g=linregNetWorth();
  if(!g||g.n<3){repFig('figForecast','Net worth forecast','',['Needs three days of net worth. One reading is taken each day you open the app.']);return;}
  const hist=(state.pnlHistory||[]).slice().sort((a,b)=>a.date<b.date?-1:1),n=hist.length,rate=repRate();
  const steps=Math.min(24,Math.max(6,Math.round(forecastMonths))),gap=forecastMonths*30/steps,t0=g.t0/864e5;
  const xs=hist.map(p=>t0+(new Date(p.date).getTime()-g.t0)/864e5),mid=[],lo=[],hi=[];
  for(let i=1;i<=steps;i++){
    const x=g.lastX+gap*i,y=g.slope*x+g.intercept,band=g.residStd*Math.sqrt(i)*.6;
    xs.push(Math.round(t0+x));mid.push(y);hi.push(y+band);lo.push(Math.max(0,y-band));
  }
  const end=mid[steps-1],pct=g.lastY>0?(end-g.lastY)/g.lastY*100:0,when=new Date(xs[xs.length-1]*864e5).toLocaleDateString(dfLocale(),{month:'long',year:'numeric',timeZone:'UTC'}),month=g.slope*30;
  repFig('figForecast',`On this trend, ${fmt(end)} by ${when}`,`A straight line through ${g.n} days of net worth. A guide, not advice`);
  const F=(l,v,s,cls)=>`<div><dt>${l}</dt><dd class="num ${cls||''}">${esc(v)}</dd><dd class="pair-sub">${esc(s)}</dd></div>`;
  el('forecastStats').innerHTML=F(forecastMonths<12?`In ${forecastMonths} months`:'In '+plural(forecastMonths/12,'year'),fmt(end),signedPct(pct)+' from today')
    +F('Range',fmt(lo[steps-1]),'to '+fmt(hi[steps-1]))
    +F('Each month',signed(month),month>=0?'growing':'shrinking',repTone(month))
    +F('Confidence',g.r2>=.7?'High':g.r2>=.4?'Moderate':'Low',`the line fits ${(g.r2*100).toFixed(0)}% of the movement`);
  const pad=(k,v)=>Array(k).fill(null).concat(v),from=n-1,past=hist.map(p=>num(p.netWorth)),X=l=>l.map(v=>v==null?null:v*rate),line=cssVar('--nw-line');
  deferChart(el('forecastChart'),()=>drawPlot('forecastChart',{name:'Net worth so far and its forecast',xs,zero:false,sets:[
      {data:X(pad(from,[past[from],...hi])),color:line,fill:hexA(line,.2),to:'+1',quiet:true},
      {data:X(pad(from,[past[from],...lo])),color:line,quiet:true},
      {data:X(past.concat(Array(steps).fill(null))),color:line,dot:true},
      {data:X(pad(from,[past[from],...mid])),color:cssVar('--text2'),dash:[2,6],dot:true}],
    read:i=>i<n?{title:repDay(numDay(xs[i])),val:fmt(past[i])}:{title:repDay(numDay(xs[i]))+', forecast',val:fmt(mid[i-n]),rows:[[null,'High',fmt(hi[i-n])],[null,'Low',fmt(lo[i-n])]]}}),true);
}

// CSV EXPORT
function downloadCSV(name,rows){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
  haptic('success');toast('CSV exported','success');
}
function exportHoldingsCSV(){
  if(!state.assets.length){toast('No assets to export','error');return;}
  const c=currentCurrency.code,rate=repRate(),M=v=>v==null?'':(v*rate).toFixed(2);
  downloadCSV('paisafolio-holdings-'+todayStr()+'.csv',[['Name','Category','Holdings','Unit',`Avg Buy (${c})`,`Current Price (${c})`,`Invested (${c})`,`Value (${c})`,`P&L (${c})`,'Return %'],
    ...state.assets.map(a=>{const p=getAssetPnLPct(a);return [stripParens(a.name),catLabel(a.category),a.qty||'',a.unit||'',a.buyPrice?M(a.buyPrice):'',M(getAssetCurrentPrice(a)),M(assetCost(a)),M(getAssetCurrentValue(a)),M(getAssetPnL(a)),p==null?'':p.toFixed(2)];})]);
}
function exportHindsightCSV(){
  const rows=hindsightRows().filter(hsMatches);
  if(!rows.length){toast('Nothing to export','error');return;}
  const c=currentCurrency.code,rate=repRate(),M=v=>v===null?'':(v*rate).toFixed(2),day=v=>String(v||'').split('T')[0],t=hindsightTotals(rows);
  downloadCSV('paisafolio-sell-review-'+todayStr()+'.csv',[['Name','Category','Quantity','Unit',`Sell price (${c})`,`Current price (${c})`,'Price source',`Difference per unit (${c})`,`Saved or missed (${c})`,'Sales','First sale','Last sale'],
    ...rows.map(r=>[r.name,catLabel(r.category),r.qty,r.unit,M(r.sellPrice),M(r.ltp),HS_SRC[r.src].lbl,M(r.diff),M(r.total),r.sales.length,day(r.first),day(r.last)]),
    [],['Total saved',M(t.saved)],['Total potential profit missed',M(t.missed)],['Net',M(t.net)]]);
}
// Tiles are laid out in pixels, so they follow the width.
document.addEventListener('DOMContentLoaded',()=>{
  const t=el('treemap');bindTiles();
  if(window.ResizeObserver)new ResizeObserver(()=>{if(!t.hidden&&t.clientWidth&&Math.abs(t.clientWidth-_tmWidth)>1)renderTreemap();}).observe(t);
});
