// ONE HOLDING
// Its value, its price as a line or as candles, the facts, the forms, and every entry.

// WAITING: skeletons only where something is really on its way.
function skelLines(n,opts){
  const o=opts||{};let h='';
  for(let i=0;i<(n||3);i++)h+=`<div class="skel" style="height:${o.h||12}px;width:${o.widths&&o.widths[i]?o.widths[i]:(88-i*9)+'%'};margin-bottom:${o.gap||9}px"></div>`;
  return h;
}
function skelSpark(height){
  const vs=[26,38,31,48,44,58,52,68,61,74,66,82,77,88];
  const pts=vs.map((v,i)=>(i/(vs.length-1)*100).toFixed(1)+'% '+(100-v)+'%').join(',');
  return `<div class="skel skel-spark" style="height:${height||54}px;clip-path:polygon(${pts},100% 100%,0 100%)" aria-hidden="true"></div>`;
}

// THE SHEET
const PRICE_UNIT={crypto:a=>a.ticker||'coin',stock:()=>'share',commodity:a=>a.unit||'unit',other:()=>'unit'};
function openAssetDetail(id){
  const a=state.assets.find(x=>x.id===id);if(!a)return;
  const body=el('asBody'),same=detailAssetId===id&&modalStack.includes('assetDetailModal'),chart=same&&el('hc'),txs=newestFirst(txsForAsset(a)),cash=a.category==='liquidity';
  parkPnlCal();
  detailAssetId=id;txMode=null;txUnit=null;txCashChoice=null;liqMode=null;
  el('asIco').innerHTML=assetIcon(a);el('asName').textContent=a.name;el('asKind').textContent=holdKind(a);
  el('asEdit').onclick=()=>cash?openEditAsset(id):openAssetEditPicker(id);
  body.innerHTML=`<div class="as-top"><div class="as-value num" id="asValue"></div><div class="hero-change" id="asGain"></div>${chartHtml()}</div>`
    +`<div class="as-side"><div>${assetActionsHtml(a)}</div><section id="asFacts"></section>`
    +(txs.length?`<section><div class="sec-head"><h3>Entries</h3><button class="tx-export-btn" onclick="openAssetShare('${jsAttr(id)}')">Export</button></div>${entriesHtml(txs,a)}</section>`:'')
    +'</div><div id="adPnlCalSlot"></div>';
  if(chart)el('hc').replaceWith(chart);
  syncHoldFigures();updateCurrLabels();
  // Saving an entry draws the sheet again; it is already open then.
  if(same){if(modalStack[modalStack.length-1]!=='assetDetailModal')syncModalCover();}
  else{body.scrollTop=0;openModal('assetDetailModal');}
  startChart(a,!!chart);
  mountPnlCal('asset',id);
}
function holdKind(a){
  if(a.category==='liquidity')return a.liquidityType||'Cash';
  const type=a.propertyType&&PROPERTY_TYPES.find(p=>p.id===a.propertyType);
  return catLabel(a.category)+(marketTag(a)||(type?', '+type.label.toLowerCase():a.ticker&&a.category==='crypto'?', '+a.ticker:''));
}
// The figures, the facts and the end of the line. A price refresh leaves a half-typed form alone.
function syncHoldFigures(){
  const a=state.assets.find(x=>x.id===detailAssetId);if(!a||!el('asValue'))return;
  const g=getAssetPnL(a),pct=getAssetPnLPct(a),cost=assetCost(a),cash=a.category==='liquidity',sold=a.qty===0;
  el('asValue').textContent=fmt(getAssetCurrentValue(a));
  renderHoldFacts(a,txsForAsset(a));
  if(hc.drawn&&hc.live!==hcLive(a)&&hc.at<0&&!hcCandles())drawChart();
  el('asGain').innerHTML=sold?'<span>Sold. None held now.</span>'
    :g!==null?`${arrowIcon(g>=0)}<span>${esc(signed(g))}${pct===null||cash?'':' ('+signedPct(pct)+')'}</span><span>${cash?'interest so far':'on '+esc(fmt(cost))}</span>`
    :cash?'':`<span>${cost?esc(fmt(cost))+' cost. Add today\u2019s price to see your gain.':'No price yet'}</span>`;
}

// FACTS. Units can be read in tola, grams or ounces; the choice is remembered.
function holdUnit(a){
  const c=a.commodityId&&COMMODITIES.find(x=>x.id===a.commodityId),saved=(state.settings.lastTxHistUnit||{})[a.id];
  return {all:c&&a.unit?c.unitOptions:[],now:c&&c.unitOptions.includes(saved)?saved:a.unit};
}
function setHoldUnit(u){
  (state.settings.lastTxHistUnit=state.settings.lastTxHistUnit||{})[detailAssetId]=u;saveState();haptic('tap');
  const a=state.assets.find(x=>x.id===detailAssetId);if(a)renderHoldFacts(a,txsForAsset(a));
}
function renderHoldFacts(a,txs){
  const {all,now}=holdUnit(a),rows=a.category==='liquidity'?cashFacts(a,txs):tradeFacts(a,txs,now);
  if(a.notes)rows.push(['Note',a.notes,'','wide']);
  el('asFacts').hidden=!rows.length;
  setHtml(el('asFacts'),`<div class="sec-head"><h3>Details</h3>${all.length>1?`<div class="seg-control" role="group" aria-label="Unit">${all.map(u=>`<button type="button" class="seg-btn${u===now?' active':''}" aria-pressed="${u===now}" onclick="setHoldUnit('${jsAttr(u)}')">${esc(u==='troy oz'?'oz':u)}</button>`).join('')}</div>`:''}</div>`
    +`<dl class="as-facts">${rows.map(([l,v,sub,cls])=>`<div${cls==='wide'?' class="wide"':''}><dt>${esc(l)}</dt><dd${cls&&cls!=='wide'?` class="${cls}"`:''}>${esc(v)}${sub?`<small>${esc(sub)}</small>`:''}</dd></div>`).join('')}</dl>`);
}
const tone=v=>v>0?'green':v<0?'red':'';
function tradeFacts(a,txs,unit){
  const s=entryTotals(txs),rows=[],F=(...r)=>rows.push(r),whole=assetNoQty(a),cost=assetCost(a),cp=getAssetCurrentPrice(a),q=nepseQuote(a),day=dayChange(a);
  // Quantities and prices per unit, in the unit being read.
  const by=a.unit&&unit!==a.unit?convertUnit(1,a.unit,unit):1,qty=v=>fmtQty(v*by,by===1?a:null)+' '+(unit||a.ticker||(v===1?'unit':'units')),each=v=>fmt(v/by),per=unit?' a '+unit:'';
  if(cp!==null)F(whole?'Worth now':'Price now',each(cp)+(whole?'':per),q?'NEPSE, last traded'+(nepseAsOf?' '+relTime(Date.parse(nepseAsOf)):'')+(nepseStale?'. The feed is behind.':''):a.coinId&&livePrices[a.coinId]?usSym(a.coinId)?'US market, last traded':'':'entered by you');
  if(day!=null)F(q?'Since last close':'Last 24 hours',signedPct(day,2),'',tone(day));
  if(!whole){
    if(a.qty!=null)F('Quantity',qty(a.qty));
    F('Average cost',a.buyPrice?each(a.buyPrice)+per:'-');
  }
  if(a.qty!==0)F(whole?'Paid':'Invested',cost?fmt(cost):'-');
  if(a.date)F('Held since',formatDate(a.date));
  if(s.sales){
    if(!whole)F('Bought in all',qty(s.bought),'for '+fmt(s.paid));
    F(whole?'Sold for':'Sold in all',whole?fmt(s.got):qty(s.sold),whole?'':'for '+fmt(s.got)+(s.sold?', '+each(s.got/s.sold)+per+' on average':''));
    F('Made on sales',signed(s.made),'',tone(s.made));
  }
  if(s.income)F('Income',signed(s.income),'',tone(s.income));
  return rows;
}
function cashFacts(a,txs){
  const s=entryTotals(txs),rows=[],F=(...r)=>rows.push(r),made=liqInterestTotal(a);
  if(a.interest)F('Interest',a.interest+'% a year');
  if(a.maturity){const left=Math.round((parseDay(a.maturity)-parseDay(todayStr()))/864e5);F('Matures',formatDate(a.maturity),left>0?'in '+plural(left,'day'):left===0?'today':plural(-left,'day')+' ago');}
  if(made>0)F('Interest so far',signed(made),'',tone(made));
  if(txs.length){F('Paid in',fmt(s.paid));F('Taken out',fmt(s.got));}
  if(s.income)F('Income',signed(s.income),'',tone(s.income));
  if(a.date)F('Held since',formatDate(a.date));
  return rows;
}

// THE PRICE FEED. Each timeframe buckets the deepest series available: `series` in order,
// `src`/`group` the /ohlc fallback. CoinGecko: 5-minute for a day, hourly for 90, then daily.
const CS_HOUR=36e5,CS_DAY=864e5;
// A year is as far back as CoinGecko goes without a key.
const CS_FULL=[{days:365,interval:'daily'},{days:90}];
const CS_TIMEFRAMES=[
  {k:'30m',label:'30m',bn:'30m',bucket:CS_HOUR/2,series:[{days:1}],src:[1],group:1},
  {k:'1h',label:'1h',bn:'1h',bucket:CS_HOUR,series:[{days:90},{days:30},{days:1}],src:[1],group:2},
  {k:'4h',label:'4h',bn:'4h',bucket:CS_HOUR*4,series:[{days:90},{days:30}],src:[30,7],group:1},
  {k:'1d',label:'1d',bn:'1d',bucket:CS_DAY,series:CS_FULL,src:[365,180,90],group:1},
  {k:'1w',label:'1w',bn:'1w',bucket:CS_DAY*7,series:CS_FULL,src:[365,180,90],group:7},
  {k:'1mo',label:'1mo',bn:'1M',bucket:CS_DAY*30,series:CS_FULL,src:[365,180,90],group:30},
];
const CS_MAX_PAGES=20;                    // pages of 1,000 candles kept while scrolling back
// Coins nobody has history for, such as the app's own metal ids. Not asked for again.
const _csNoHistory=new Set();
function csGroup(ohlc,n){
  if(n<=1)return ohlc;
  const out=[];
  for(let i=0;i<ohlc.length;i+=n){const c=ohlc.slice(i,i+n);out.push([c[0][0],c[0][1],Math.max(...c.map(x=>x[2])),Math.min(...c.map(x=>x[3])),c[c.length-1][4]]);}
  return out;
}
// The feed is in US dollars a coin, or a troy ounce for metals; the app reads base currency a unit.
function feedScale(a){return usdToBase(1)*(a.category==='commodity'&&a.unit?convertUnit(1,a.unit,'troy oz'):1);}
const csScaled=(bars,k)=>bars.map(b=>[b[0],b[1]*k,b[2]*k,b[3]*k,b[4]*k]);
// Real candles first, since those can be paged; then ones built from a price series.
async function fetchBars(a,tf){
  const us=usSym(a.coinId);if(us)return {bars:csScaled(await fetchUsBars(us,tf.k),feedScale(a))};
  const k=feedScale(a),pair=await csPairFor(a.coinId).catch(()=>null);
  if(pair){
    const bars=await fetchKlines(pair,tf.bn,1000,null).catch(()=>null);
    if(bars&&bars.length>1)return {bars:csScaled(bars,k),older:async t=>csScaled(await fetchKlines(pair,tf.bn,1000,t)||[],k)};
  }
  for(const req of tf.series){
    const s=await fetchChartSeries(a.coinId,req.days,req.interval).catch(()=>null),bars=csCandlesFromSeries(s,tf.bucket);
    if(bars.length>1)return {bars:csScaled(bars,k)};
  }
  for(const days of tf.src){
    const d=await fetchOHLC(a.coinId,days).catch(()=>null);
    if(d&&d.length)return {bars:csScaled(csGroup(d,tf.group),k)};
  }
  return {bars:[]};
}
const LAKH_STEPS=[[1e7,'Cr'],[1e5,'L'],[1e3,'K']],MILLION_STEPS=[[1e9,'B'],[1e6,'M'],[1e3,'K']];
const smallPrice=(v,a)=>v.toFixed(a>=100?0:a>=1?2:a>0?Math.min(10,2-Math.floor(Math.log10(a))):0);
// Market prices are not private, so these two do not follow Hide balance. Short for a scale, long to read.
function priceShort(base){
  const v=num(base)*getCurrRate(currentCurrency.code),a=Math.abs(v),s=(LAKH_CRORE_CCY.has(currentCurrency.code)?LAKH_STEPS:MILLION_STEPS).find(x=>a>=x[0]);
  return currentCurrency.sym+(s?(v/s[0]).toFixed(2).replace(/\.00$/,'')+s[1]:smallPrice(v,a));
}
function priceLong(base){
  const v=num(base)*getCurrRate(currentCurrency.code),a=Math.abs(v);
  return currentCurrency.sym+(a>=1000?Math.round(v).toLocaleString(LAKH_CRORE_CCY.has(currentCurrency.code)?'en-IN':'en-US'):smallPrice(v,a));
}

// THE PRICE LINE, read like the ridge on Home. Coins and metals come from the feed;
// anything else from the values this app recorded day by day.
const HC_RANGES=[
  {k:'1d',label:'1D',days:1,tf:'30m',said:'in a day'},{k:'1w',label:'1W',days:7,tf:'1h',said:'in a week'},
  {k:'1m',label:'1M',days:30,tf:'4h',said:'in a month'},{k:'3m',label:'3M',days:91,tf:'1d',said:'in 3 months'},
  {k:'1y',label:'1Y',days:365,tf:'1d',said:'in a year'},{k:'all',label:'All',days:0,tf:'1w',said:'in all'},
];
const HC_END=16,HC_TOP=30,HC_BOT=30;
const hc={range:'1m',tf:'1d',turn:0,pts:[],xy:[],marks:[],at:-1,w:0,h:0};
const hcAsset=()=>state.assets.find(x=>x.id===detailAssetId);
const hcCandles=()=>hc.feed&&!!state.settings.holdCandles;
// The last word on the price, for a feed that agrees with it. A metal's world price does not.
const hcLive=a=>hc.feed&&a.category!=='commodity'&&livePrices[a.coinId]?livePrices[a.coinId].usd:null;
function chartHtml(){
  return `<div class="hc" id="hc" hidden><div class="hc-cap"><div><div class="hc-val num" id="hcVal"></div><div class="hc-sub" id="hcSub"></div></div>`
    +`<div class="view-seg" id="hcMode" role="group" aria-label="Chart"><button type="button" onclick="setChartMode(false)" aria-label="Line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m3 16 5-6 4 4 8-8"/></svg></button><button type="button" onclick="setChartMode(true)" aria-label="Candles"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M8 3v3M8 16v4M16 5v4M16 17v3"/><rect x="5.5" y="6" width="5" height="10" rx="1"/><rect x="13.5" y="9" width="5" height="8" rx="1"/></svg></button></div></div>`
    +`<div class="hc-plot" id="hcPlot" tabindex="0" role="slider" aria-valuemin="0" aria-label="Price line. Arrow keys read it."><svg aria-hidden="true"><defs><linearGradient id="hcFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs><path class="hc-wash"/><path class="hc-avg"/><path class="hc-line" pathLength="1"/><g class="hc-marks"></g></svg><span class="hc-lbl hi num"></span><span class="hc-lbl lo num"></span><span class="hc-lbl avg num"></span><i class="hc-hair"></i><i class="hc-dot"></i></div>`
    +`<div class="hc-canvas" id="hcCanvas" hidden></div><div class="hc-dates"><span id="hcFrom"></span><span id="hcTo"></span></div><div class="range-row hc-ranges" id="hcRanges" role="group"></div></div>`;
}
const _hc=s=>document.querySelector('#hc '+s);
function startChart(a,again){
  hc.feed=!!a.coinId&&a.category!=='liquidity'&&!_csNoHistory.has(a.coinId);
  hc.own=holdSeries(a);
  if(!again){hc.xy=[];hc.pts=[];hc.drawn=false;setupChart();}
  const box=el('hc');box.hidden=!hc.feed&&hc.own.length<4;
  if(!box.hidden)drawChart();
}
function setChartMode(candles){state.settings.holdCandles=candles;saveState();haptic('tap');drawChart();}
function setChartRange(k){if(hcCandles())hc.tf=k;else hc.range=k;haptic('tap');drawChart();}
// Ranges the recorded days can fill, or all of them for the feed.
function hcRanges(){
  // US shares have minutes for one day and whole days before that.
  if(hcCandles())return usSym(hcAsset().coinId)?CS_TIMEFRAMES.filter(t=>t.k!=='4h'):CS_TIMEFRAMES;
  if(hc.feed)return HC_RANGES;
  const span=(Date.now()-hc.own[0].t)/CS_DAY;
  return HC_RANGES.filter((r,i)=>r.k==='all'||(r.days>=30&&span>HC_RANGES[i-1].days*1.3));
}
async function drawChart(){
  const a=hcAsset();if(!a||!el('hc'))return;
  const candles=hcCandles(),ranges=hcRanges(),us=!!usSym(a.coinId);
  if(candles&&!ranges.some(t=>t.k===hc.tf))hc.tf='1d';
  const cur=candles?hc.tf:(ranges.find(r=>r.k===hc.range)||ranges[ranges.length-1]).k,turn=++hc.turn;
  el('hcMode').hidden=!hc.feed;
  [...el('hcMode').children].forEach((b,i)=>{const on=(i===1)===candles;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  el('hcRanges').setAttribute('aria-label',candles?'Candle size':'Range');
  el('hcRanges').innerHTML=ranges.length<2?'':ranges.map(r=>`<button type="button" class="rng${r.k===cur?' active':''}" aria-pressed="${r.k===cur}" onclick="setChartRange('${r.k}')">${r.label}</button>`).join('');
  el('hcPlot').hidden=candles;el('hcCanvas').hidden=!candles;
  hc.live=hcLive(a);
  if(candles)return drawCandles(a,turn);
  dropCandles();
  const range=HC_RANGES.find(r=>r.k===cur);let from=range.days?Date.now()-range.days*CS_DAY:0;
  let pts;
  if(hc.feed){
    if(!hc.drawn&&!_hc('.skel'))el('hcPlot').insertAdjacentHTML('beforeend',skelSpark(el('hcPlot').clientHeight-40));
    const size=us&&(cur==='1w'||cur==='1m')?'1d':range.tf,tf=CS_TIMEFRAMES.find(t=>t.k===size),{bars}=await fetchBars(a,tf);
    if(turn!==hc.turn||!el('hc'))return;
    if(bars.length<2)return noFeed(a);
    const now=Date.now(),live=hcLive(a);
    // On a weekend a day means the last one that traded.
    if(us&&cur==='1d')from=0;
    pts=bars.filter(b=>b[0]+tf.bucket>=from).map(b=>({t:Math.min(now,b[0]+tf.bucket),v:b[4]}));
    // The bar still open ends at the live price.
    if(live){if(pts.length&&pts[pts.length-1].t>=now)pts.pop();pts.push({t:now,v:usdToBase(live)});}
  }else pts=hc.own.filter(p=>p.t>=from);
  if(pts.length<2)pts=hc.own.slice(-2);
  const sk=_hc('.skel');if(sk)sk.remove();
  paintChart(a,pts,range);
}
// The feed has nothing for this one: fall back to our own record, or leave the chart out.
function noFeed(a){
  if(navigator.onLine)_csNoHistory.add(a.coinId);
  hc.feed=false;const sk=_hc('.skel');if(sk)sk.remove();
  el('hc').hidden=hc.own.length<4;
  if(!el('hc').hidden)drawChart();
}
function hcY(v){return hc.hi-hc.lo<1e-9?hc.h/2:hc.h-HC_BOT-(v-hc.lo)/(hc.hi-hc.lo)*(hc.h-HC_BOT-HC_TOP);}
function hcX(t){const a=hc.pts[0].t,b=hc.pts[hc.pts.length-1].t;return b>a?Math.max(0,Math.min(1,(t-a)/(b-a)))*(hc.w-HC_END):0;}
function paintChart(a,pts,range){
  const box=el('hcPlot'),w=box.clientWidth,h=box.clientHeight;if(!w)return;
  const old=hc.xy.length&&hc.w===w&&hc.h===h?ridgeSample(hc.xy):null,v=pts.map(p=>p.v),priv=state.settings.hideBalance;
  Object.assign(hc,{pts,w,h,range:range.k,said:range.said,lo:Math.min(...v),hi:Math.max(...v),at:-1});
  // Your average joins the picture when it is close enough not to flatten the line.
  const avg=a.category==='liquidity'||a.qty===0||priv?0:num(a.buyPrice),room=(hc.hi-hc.lo)*.6;
  hc.avg=avg>hc.lo-room&&avg<hc.hi+room?avg:0;
  const [top,low]=[hc.hi,hc.lo];
  if(hc.avg){hc.lo=Math.min(hc.lo,avg);hc.hi=Math.max(hc.hi,avg);}
  hc.xy=pts.map(p=>[hcX(p.t),hcY(p.v)]);
  _hc('.hc-avg').setAttribute('d',hc.avg?`M0 ${hcY(avg).toFixed(1)}H${w}`:'');
  const al=_hc('.hc-lbl.avg');al.hidden=!hc.avg;if(hc.avg){al.textContent='Your average '+priceShort(avg);al.style.transform=`translate(var(--bleed),${(hcY(avg)+(hcY(avg)<hc.xy[0][1]?-18:3)).toFixed(1)}px)`;}
  const edge=(sel,val,dy)=>{const n=_hc(sel),i=v.indexOf(val);n.hidden=pts.length<5||top-low<1e-9||(priv&&!hc.feed);if(n.hidden)return;
    n.textContent=priceShort(val);const half=n.offsetWidth/2;n.style.transform=`translate(${Math.max(12,Math.min(w-half*2-12,hc.xy[i][0]-half)).toFixed(1)}px,${(hc.xy[i][1]+dy).toFixed(1)}px)`;};
  edge('.hi',top,-24);edge('.lo',low,8);
  placeMarks(a);
  const day=range.k==='1d'||range.k==='1w'?t=>new Date(t).toLocaleString(dfLocale(),{hour:'numeric',minute:'2-digit',...(range.k==='1w'?{day:'numeric',month:'short'}:{})}):t=>fmtDayShort(new Date(t).toISOString());
  hc.day=day;el('hcFrom').textContent=day(pts[0].t);el('hcTo').textContent=hc.feed?'Now':'Today';
  box.setAttribute('aria-valuemax',pts.length-1);readChart(-1);
  cancelAnimationFrame(hc.raf);
  if(!hc.drawn){hc.drawn=true;hcPaint(hc.xy);if(!motionOff()){el('hc').classList.add('draw');setTimeout(()=>{const n=el('hc');if(n)n.classList.remove('draw');},1100);}return;}
  if(!old||motionOff())return hcPaint(hc.xy);
  const to=ridgeSample(hc.xy),t0=performance.now();
  const step=t=>{const k=Math.min(1,(t-t0)/420),e=1-Math.pow(1-k,4);if(k>=1)return hcPaint(hc.xy);
    hcPaint(to.map((p,i)=>[p[0],old[i][1]+(p[1]-old[i][1])*e]));hc.raf=requestAnimationFrame(step);};
  hc.raf=requestAnimationFrame(step);
}
function hcPaint(xy){
  if(!el('hc'))return;
  const d=ridgePath(xy),e=xy[xy.length-1];
  _hc('.hc-line').setAttribute('d',d);_hc('.hc-wash').setAttribute('d',`${d}V${hc.h}H0Z`);
  _hc('.hc-dot').style.transform=`translate(${e[0].toFixed(1)}px,${e[1].toFixed(1)}px)`;
}
// A ring where you bought, a solid dot where you sold.
function placeMarks(a){
  hc.marks=[];
  if(a.category!=='liquidity')txsForAsset(a).forEach(t=>{
    const at=t.date?+parseDay(t.date):NaN;
    if(t.opening||t.transfer||t.txType==='income'||!(at>=hc.pts[0].t-CS_DAY/2))return;
    const i=hcNear(hcX(at+(hc.feed?CS_DAY/2:0)));hc.marks.push({i,sell:t.txType==='sell',text:entryTitle(t,a)});
  });
  _hc('.hc-marks').innerHTML=hc.marks.slice(-40).map(m=>`<circle cx="${Math.max(7,hc.xy[m.i][0]).toFixed(1)}" cy="${hc.xy[m.i][1].toFixed(1)}" r="4"${m.sell?' class="sell"':''}/>`).join('');
}
function hcNear(x){let b=0;hc.xy.forEach((p,i)=>{if(Math.abs(p[0]-x)<Math.abs(hc.xy[b][0]-x))b=i;});return b;}
// Read the line at point i; -1 goes back to now.
function readChart(i){
  hc.at=i;const a=hcAsset(),box=el('hc');if(!a||!box||!hc.pts.length)return;
  const n=hc.pts.length-1,p=hc.pts[i<0?n:i],first=hc.pts[0],xy=hc.xy[i<0?n:i],cash=a.category==='liquidity',chg=p.v-first.v;
  box.classList.toggle('on',i>=0);
  if(i>=0||hc.drawn)_hc('.hc-dot').style.transform=`translate(${xy[0].toFixed(1)}px,${xy[1].toFixed(1)}px)`;
  if(i>=0)_hc('.hc-hair').style.transform=`translateX(${xy[0].toFixed(1)}px)`;
  const unit=!cash&&!assetNoQty(a)&&PRICE_UNIT[a.category]?`<span> a ${esc(PRICE_UNIT[a.category](a))}</span>`:'';
  el('hcVal').innerHTML=esc(state.settings.hideBalance&&!hc.feed?fmt(p.v):priceLong(p.v))+unit;
  const move=cash?`<span>${esc(signed(chg))}</span>`:first.v>0?`<span class="${chg>=0?'green':'red'}">${signedPct(chg/first.v*100)}</span>`:'';
  const did=i<0?'':hc.marks.filter(m=>m.i===i).map(m=>m.text).join(', '),when=i<0?hc.said:hc.day(p.t);
  el('hcSub').innerHTML=did?`<b>${esc(did)}</b> ${esc(when)}`:i===0?esc(when):`${move} ${esc(i<0?(a.category==='commodity'&&hc.feed?when+', world price':when):'by '+when)}`;
  el('hcPlot').setAttribute('aria-valuenow',i<0?n:i);el('hcPlot').setAttribute('aria-valuetext',el('hcVal').textContent+', '+el('hcSub').textContent);
}
function setupChart(){
  const box=el('hcPlot');let down=false;
  const read=e=>{if(hc.xy.length)readChart(hcNear(e.clientX-box.getBoundingClientRect().left));},off=()=>{down=false;if(hc.at>=0)readChart(-1);};
  box.addEventListener('pointerdown',e=>{down=true;try{box.setPointerCapture(e.pointerId);}catch(x){}read(e);haptic('tap');});
  box.addEventListener('pointermove',e=>{if(down||e.pointerType==='mouse')read(e);});
  box.addEventListener('pointerup',e=>{down=false;if(e.pointerType!=='mouse')off();});
  ['pointercancel','pointerleave','blur'].forEach(n=>box.addEventListener(n,off));
  box.addEventListener('keydown',e=>{
    const n=hc.pts.length-1,i=hc.at<0?n:hc.at,to={ArrowLeft:i-1,ArrowDown:i-1,ArrowRight:i+1,ArrowUp:i+1,Home:0,End:n}[e.key];
    if(to===undefined||n<1)return;e.preventDefault();readChart(Math.max(0,Math.min(n,to)));
  });
  if(hc.watch)hc.watch.disconnect();
  hc.watch=new ResizeObserver(()=>{if(hc.pts.length&&!box.hidden&&(box.clientWidth!==hc.w||box.clientHeight!==hc.h)){const a=hcAsset();if(a)paintChart(a,hc.pts,HC_RANGES.find(r=>r.k===hc.range));}});
  hc.watch.observe(box);
}

// CANDLES. Drag to go back in time, pinch or scroll to zoom, hold or hover to read one.
const CS_MIN_BARS=12,CS_MAX_BARS=180,CS_PAD={r:58,t:12,b:22,l:2};
function dropCandles(){const c=_hc('canvas');if(c&&c._stop)c._stop();el('hcCanvas').innerHTML='';}
async function drawCandles(a,turn){
  const box=el('hcCanvas'),tf=CS_TIMEFRAMES.find(t=>t.k===hc.tf);
  dropCandles();box.innerHTML=skelCandles(26);el('hcFrom').textContent=el('hcTo').textContent='';
  if(!el('hcVal').textContent){el('hcVal').textContent=priceLong(getAssetCurrentPrice(a)||0);el('hcSub').textContent='';}
  const {bars,older}=await fetchBars(a,tf);
  if(turn!==hc.turn||!el('hc'))return;
  if(!bars.length){
    if(!hc.gotBars)return noFeed(a);
    box.innerHTML='<div class="chart-empty">No candles of this size. Try a longer one.</div>';return;
  }
  hc.gotBars=true;
  box.innerHTML='<canvas tabindex="0" role="slider" aria-label="Candles. Arrow keys read them, plus and minus zoom."></canvas>';
  mountCandles(box.firstChild,bars,older,tf,a);
}
// Candle-shaped, and the same each time.
function skelCandles(n){
  let seed=11,v=50;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
  const cs=Array.from({length:n},()=>{const o=v;v+=(rnd()-.46)*17;return {t:Math.max(o,v),b:Math.min(o,v),h:Math.max(o,v)+rnd()*7+1,l:Math.min(o,v)-rnd()*7-1};});
  const lo=Math.min(...cs.map(c=>c.l)),hi=Math.max(...cs.map(c=>c.h)),y=x=>((hi-x)/(hi-lo)*86+7).toFixed(1);
  return `<div class="skel-cs" aria-hidden="true">${cs.map(c=>`<span><i class="skel" style="top:${y(c.h)}%;bottom:${(100-y(c.l)).toFixed(1)}%"></i><i class="skel" style="top:${y(c.t)}%;bottom:${(100-y(c.b)).toFixed(1)}%"></i></span>`).join('')}</div>`;
}
// Average buy and average sale, unless amounts are hidden.
function costLines(a){
  if(state.settings.hideBalance||!a.qty)return [];
  const s=entryTotals(txsForAsset(a)),out=[];
  if(num(a.buyPrice)>0)out.push({v:a.buyPrice,label:'Your average'});
  if(s.sold>0)out.push({v:s.got/s.sold,label:'Sold at'});
  return out;
}
function csSpan(days){
  if(days>=700)return (days/365).toFixed(days>=3650?0:1).replace(/\.0$/,'')+' years';
  if(days>=330)return 'a year';
  if(days>=60)return plural(Math.round(days/30),'month');
  if(days>=14)return plural(Math.round(days/7),'week');
  return days>=1?plural(Math.round(days),'day'):plural(Math.round(days*24),'hour');
}
// Time, date, or month and year, to suit the candle. The day is named at the first label after midnight.
function csAxisLabel(t,bucket,prev){
  const d=new Date(t);
  if(bucket>=25*CS_DAY)return d.toLocaleDateString(undefined,{month:'short'})+" '"+String(d.getFullYear()).slice(-2);
  if(bucket>=CS_DAY||(prev!=null&&new Date(prev).toDateString()!==d.toDateString()))return d.toLocaleDateString(dfLocale(),{month:'short',day:'numeric'});
  return d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
}
function mountCandles(canvas,bars,older,tf,a){
  const st={bars,shown:Math.min(60,bars.length),back:0,cross:null,pages:1,loading:false,done:!older},marks=costLines(a);
  const view=()=>{const end=st.bars.length-st.back;return st.bars.slice(Math.max(0,end-st.shown),Math.max(0,end));};
  const plotW=()=>canvas.clientWidth-CS_PAD.l-CS_PAD.r;
  const caption=c=>{
    const all=st.bars,last=all[all.length-1],b=c||last,chg=b[1]?(b[4]-b[1])/b[1]*100:0;
    el('hcVal').innerHTML=esc(priceLong(b[4]))+`<span> a ${esc((PRICE_UNIT[a.category]||PRICE_UNIT.other)(a))}</span>`;
    el('hcSub').innerHTML=c?`<span class="${chg>=0?'green':'red'}">${signedPct(chg,2)}</span> ${esc(new Date(b[0]).toLocaleString(dfLocale(),{day:'numeric',month:'short',year:'numeric',...(tf.bucket<CS_DAY?{hour:'numeric',minute:'2-digit'}:{})}))}`:esc(csSpan((last[0]-all[0][0])/CS_DAY)+' of history');
    el('hcFrom').textContent=c?'Open '+priceShort(b[1]):'';el('hcTo').textContent=c?'High '+priceShort(b[2])+', low '+priceShort(b[3]):'';
    canvas.setAttribute('aria-valuetext',el('hcVal').textContent+', '+el('hcSub').textContent);
  };
  const draw=()=>{
    const dpr=window.devicePixelRatio||1,W=canvas.clientWidth,H=canvas.clientHeight,d=view();if(!W||!d.length)return;
    if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
    const c=canvas.getContext('2d'),pw=plotW(),ph=H-CS_PAD.t-CS_PAD.b,cw=pw/d.length;
    let lo=Math.min(...d.map(b=>b[3])),hi=Math.max(...d.map(b=>b[2]));const pad=(hi-lo||hi||1)*.06;lo-=pad;hi+=pad;
    const Y=v=>CS_PAD.t+ph*(1-(v-lo)/(hi-lo)),X=i=>CS_PAD.l+i*cw+cw/2,right=CS_PAD.l+pw;
    const up=cssVar('--green'),dn=cssVar('--red'),dim=cssVar('--text3'),ink=cssVar('--text');
    const line=(x1,y1,x2,y2,col,dash)=>{c.setLineDash(dash||[]);c.strokeStyle=col;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.setLineDash([]);};
    const tag=(text,x,y,bg,fg)=>{const w=c.measureText(text).width+10;c.fillStyle=bg;c.beginPath();if(c.roundRect)c.roundRect(x,y-9,w,18,5);else c.rect(x,y-9,w,18);c.fill();c.fillStyle=fg;c.fillText(text,x+5,y+.5);};
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    c.font='500 11px '+getComputedStyle(canvas).fontFamily;c.textAlign='left';c.textBaseline='middle';c.lineWidth=1;
    // The scale, on the right as in every trading app.
    for(let i=0;i<=4;i++){const y=Math.round(CS_PAD.t+ph*i/4)+.5;line(CS_PAD.l,y,right,y,cssVar('--line'));c.fillStyle=dim;c.fillText(priceShort(hi-(hi-lo)*i/4),right+6,y);}
    d.forEach((b,i)=>{
      const x=X(i),col=b[4]>=b[1]?up:dn,bw=Math.max(1,cw*.62),yo=Y(b[1]),yc=Y(b[4]);
      c.lineWidth=Math.max(1,Math.min(1.5,cw*.12));line(x,Y(b[2]),x,Y(b[3]),col);
      c.fillStyle=col;c.beginPath();const r=Math.min(1.5,bw/3),bh=Math.max(1,Math.abs(yc-yo));if(c.roundRect)c.roundRect(x-bw/2,Math.min(yo,yc),bw,bh,r);else c.rect(x-bw/2,Math.min(yo,yc),bw,bh);c.fill();
    });
    c.lineWidth=1;
    // Your average buy and sale. One beyond the view waits at that edge, with an arrow.
    const stack={1:0,'-1':0};
    marks.forEach(m=>{
      const off=m.v>hi?1:m.v<lo?-1:0,y=off>0?CS_PAD.t+10+stack[1]++*20:off<0?CS_PAD.t+ph-10-stack[-1]++*20:Y(m.v);
      if(!off)line(CS_PAD.l,y,right,y,cssVar('--text2'),[4,4]);
      tag((off>0?'\u2191 ':off<0?'\u2193 ':'')+m.label+' '+priceShort(m.v),CS_PAD.l,y,cssVar('--raised'),cssVar('--text2'));
    });
    const last=d[d.length-1],ly=Y(last[4]),lc=last[4]>=last[1]?up:dn;
    line(CS_PAD.l,ly,right,ly,lc,[2,3]);tag(priceShort(last[4]),right+1,ly,lc,cssVar('--bg'));
    // Dates, as many as fit.
    c.fillStyle=dim;c.textBaseline='alphabetic';
    const every=Math.max(1,Math.ceil(d.length/4));
    for(let i=0;i<d.length;i+=every){c.textAlign=i?'center':'left';const x=X(i);if(right-x<24&&i)break;c.fillText(csAxisLabel(d[i][0],tf.bucket,i?d[i-every][0]:null),i?x:CS_PAD.l,H-5);}
    c.textAlign='left';c.textBaseline='middle';
    if(st.loading||(st.done&&older&&st.back+st.shown>=st.bars.length-2)){c.font='500 12px '+getComputedStyle(canvas).fontFamily;tag(st.loading?'Loading older':'Start of history',CS_PAD.l+6,CS_PAD.t+ph/2,cssVar('--raised'),ink);}
    const b=st.cross!=null&&d[st.cross];
    if(b){const x=Math.round(X(st.cross))+.5;c.globalAlpha=.4;line(x,CS_PAD.t,x,CS_PAD.t+ph,ink);c.globalAlpha=1;c.beginPath();c.arc(x,Y(b[4]),4,0,7);c.fillStyle=b[4]>=b[1]?up:dn;c.fill();c.lineWidth=2;c.strokeStyle=cssVar('--card');c.stroke();}
    caption(b||null);
  };
  // The page before this one is fetched 40 candles ahead of need.
  const backfill=async()=>{
    if(st.done||st.loading||st.bars.length-st.back-st.shown>40)return;
    st.loading=true;draw();
    const first=st.bars[0][0],got=st.pages<CS_MAX_PAGES?(await older(first-1).catch(()=>[])).filter(b=>b[0]<first):[];
    st.loading=false;st.pages++;if(got.length)st.bars=got.concat(st.bars);else st.done=true;
    draw();
  };
  const settle=()=>{st.back=Math.max(0,Math.min(st.bars.length-CS_MIN_BARS,st.back));draw();backfill();};
  const zoom=k=>{st.shown=Math.round(Math.max(CS_MIN_BARS,Math.min(CS_MAX_BARS,st.bars.length,st.shown*k)));settle();};
  const cross=x=>{const d=view();st.cross=Math.max(0,Math.min(d.length-1,Math.floor((x-canvas.getBoundingClientRect().left-CS_PAD.l)/plotW()*d.length)));draw();};
  const clear=()=>{st.cross=null;draw();};
  // One finger moves at once to pan, or holds still to read; two pinch.
  const fingers=new Map();let drag=null,hold=0,gap=0;
  const spread=()=>{const [p,q]=[...fingers.values()];return Math.hypot(p.x-q.x,p.y-q.y);};
  canvas.addEventListener('pointerdown',e=>{
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});try{canvas.setPointerCapture(e.pointerId);}catch(x){}
    clearTimeout(hold);
    if(fingers.size===2){gap=spread();drag=null;return;}
    drag={x:e.clientX,back:st.back,mode:''};
    if(e.pointerType!=='mouse')hold=setTimeout(()=>{if(drag&&!drag.mode){drag.mode='read';haptic('tap');cross(drag.x);}},260);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId)){if(e.pointerType==='mouse')cross(e.clientX);return;}
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size===2){const now=spread();if(now>0&&gap>0&&Math.abs(now-gap)>4){zoom(gap/now);gap=now;}return;}
    if(!drag)return;
    if(!drag.mode&&Math.abs(e.clientX-drag.x)>8){drag.mode='pan';clearTimeout(hold);st.cross=null;}
    if(drag.mode==='read')cross(e.clientX);
    else if(drag.mode==='pan'){st.back=drag.back+Math.round((e.clientX-drag.x)/(plotW()/st.shown));settle();}
  });
  const up=e=>{fingers.delete(e.pointerId);clearTimeout(hold);if(drag&&e.pointerType!=='mouse')clear();drag=null;};
  canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  canvas.addEventListener('pointerleave',()=>{if(!drag)clear();});
  canvas.addEventListener('blur',clear);
  // Sideways or with Shift pans; up and down zooms.
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();const side=Math.abs(e.deltaX)>Math.abs(e.deltaY),by=side?e.deltaX:e.deltaY;
    if(side||e.shiftKey){st.back-=Math.round(by/Math.max(2,plotW()/st.shown))||(by>0?-1:1);st.cross=null;settle();}
    else zoom(by>0?1.12:.89);
  },{passive:false});
  canvas.addEventListener('keydown',e=>{
    const n=view().length-1,i=st.cross==null?n+1:st.cross;
    if(e.key==='+'||e.key==='=')zoom(.8);else if(e.key==='-')zoom(1.25);
    else if(e.key==='ArrowLeft'){if(i<=0){st.back++;settle();}else{st.cross=i-1;draw();}}
    else if(e.key==='ArrowRight'){if(i>=n){st.back--;settle();}else{st.cross=i+1;draw();}}
    else return;
    e.preventDefault();
  });
  const watch=new ResizeObserver(draw);watch.observe(canvas);
  canvas._stop=()=>{watch.disconnect();clearTimeout(hold);};
  canvas._cs=st;
  draw();
}
