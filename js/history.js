// Per-holding values for the day, rounded, non-zero only. The scheduled job also writes
// these every two hours (api/snapshot.js).
function assetValueSnapshot(){
  const m={};
  (state.assets||[]).forEach(a=>{
    if(!a||!a.id)return;
    const v=Math.round(num(getAssetCurrentValue(a)));
    if(v)m[a.id]=v;
  });
  return m;
}
// Recipe for api/snapshot.js: each priced holding is a leg with the feed reading (`p`)
// and its value then (`v`); the job scales v × newP / p. Unpriced holdings carry over.
// Must mirror the branches in getAssetCurrentPrice().
function assetPriceLeg(a){
  if(!a)return null;
  if(a.coinId&&livePrices[a.coinId]){
    const lp=livePrices[a.coinId];
    if(a.category==='commodity'&&lp.nepalTolaNpr&&baseCode()==='NPR'){
      const u=a.unit||'troy oz';
      // Gram/kg use the per-gram rate when there is one.
      if((u==='gram'||u==='kg')&&lp.nepalGramNpr)
        return {k:'coin:'+a.coinId+':nepalGramNpr',p:num(lp.nepalGramNpr)};
      return {k:'coin:'+a.coinId+':nepalTolaNpr',p:num(lp.nepalTolaNpr)};
    }
    return {k:'coin:'+a.coinId+':usd',p:num(lp.usd)};
  }
  const q=nepseQuote(a);
  if(q&&num(q.price)>0)return {k:'nepse:'+nepseSym(a)+':price',p:num(q.price)};
  return null;
}
function valuationRecipe(){
  const legs=[];
  let priced=0;
  (state.assets||[]).forEach(a=>{
    if(!a||!a.id)return;
    const v=num(getAssetCurrentValue(a));
    const leg=assetPriceLeg(a);
    if(leg&&leg.p>0&&v){
      legs.push({id:a.id,k:leg.k,p:leg.p,v:Math.round(v*100)/100});
      priced+=v;
    }else if(v){
      // No feed behind it, so the job leaves it exactly as it is.
      legs.push({id:a.id,v:Math.round(v*100)/100});
      priced+=v;
    }
  });
  const nw=num(calcNetWorth());
  return {
    v:1,
    base:baseCode(),
    nw:Math.round(nw),
    // Everything the legs do not cover (debts, zero-value holdings).
    fixed:Math.round((nw-priced)*100)/100,
    legs,
    at:new Date().toISOString(),
  };
}
const PNL_HIST_DAYS=365;
// Today in two-hour readings, kept for two days. Written while the app is open and by
// the scheduled job.
const INTRADAY_SLOT_MS=2*3600*1000;
const INTRADAY_KEEP_MS=48*3600*1000;
function trackIntraday(){
  if(!state.intraday||!Array.isArray(state.intraday))state.intraday=[];
  const now=Date.now();
  const slot=Math.floor(now/INTRADAY_SLOT_MS)*INTRADAY_SLOT_MS;
  const nw=Math.round(calcNetWorth());
  const last=state.intraday[state.intraday.length-1];
  if(last&&last.t===slot)last.v=nw;
  else state.intraday.push({t:slot,v:nw});
  const floor=now-INTRADAY_KEEP_MS;
  state.intraday=state.intraday.filter(x=>x&&x.t>=floor);
}
function trackPnLHistory(){
  const nw=calcNetWorth(),today=todayStr();
  if(!state.pnlHistory)state.pnlHistory=[];
  const av=assetValueSnapshot();
  // Ledger total this reading is taken against, so later edits can be told apart from market moves.
  const led=Math.round(netWorthEvents().filter(e=>e.d<=today).reduce((s,e)=>s+e.v,0)*100)/100;
  const last=state.pnlHistory[state.pnlHistory.length-1];
  if(last&&last.date===today){last.netWorth=nw;last.assets=av;last.led=led;}
  else{
    state.pnlHistory.push({date:today,netWorth:nw,assets:av,led});
    if(state.pnlHistory.length>PNL_HIST_DAYS)state.pnlHistory=state.pnlHistory.slice(-PNL_HIST_DAYS);
  }
  trackIntraday();
}
// NET-WORTH HISTORY
// Reconstructed from the dated ledger at cost basis (no historical prices), anchored
// to real snapshots: a recorded snapshot wins for its date, today is live, and filled
// points are flagged `estimated`.
function ymdUTC(dt){
  return dt.getUTCFullYear() + '-' +
    String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' +
    String(dt.getUTCDate()).padStart(2, '0');
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function nwDayKey(v){ const s = String(v || '').split('T')[0]; return DATE_RE.test(s) ? s : null; }

// The day an entry was typed in: uid() ends with Date.now() in base 36. Null if unknown.
function idCreatedDay(id){
  const s=String(id||'');if(s.length<10||!/^[0-9a-z]+$/.test(s))return null;
  const ms=parseInt(s.slice(-8),36);
  return ms>1.5e12&&ms<Date.now()+864e5?dayKey(new Date(ms)):null;
}
// An opening balance stands for what the holding already had when it was added.
function txEntryDay(t){return idCreatedDay(t.opening?t.assetId:t.id);}
// Every dated money movement, as a signed delta on net worth.
// c: the day it was typed in, a: the holding it belongs to.
function netWorthEvents(){
  const ev = [];
  (state.transactions || []).forEach(t => {
    const k = nwDayKey(t && t.date); if (!k) return;
    // A sell removes (amount - realized) of cost. Income is skipped: its cash is counted elsewhere.
    if (t.txType === 'income') return;
    const v = t.txType === 'sell'
      ? -(num(t.amount) - num(t.realized))
      : num(t.amount);
    if (v) ev.push({ d: k, v, c: txEntryDay(t), a: t.assetId || null });
  });
  (state.debts || []).forEach(dbt => {
    if (!dbt) return;
    const sign = dbt.type === 'owed' ? 1 : -1;   // owed to me is an asset
    const lends = (Array.isArray(dbt.lendHistory) && dbt.lendHistory.length)
      ? dbt.lendHistory
      : [{ amount: dbt.amount, date: dbt.lentDate || dbt.date }];
    lends.forEach((l, i) => { const k = nwDayKey(l && l.date); if (k) ev.push({ d: k, v: sign * num(l.amount), c: idCreatedDay(l.id) || (i ? null : idCreatedDay(dbt.id)), a: null }); });
    (dbt.payments || []).forEach(pm => { const k = nwDayKey(pm && pm.date); if (k) ev.push({ d: k, v: -sign * num(pm.amount), c: idCreatedDay(pm && pm.id), a: null }); });
  });
  return ev.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}

let _nwSeriesCache = null, _nwSeriesSig = '';
function buildNetWorthSeries(){
  const snaps = new Map(), snapPts = new Map();
  const events = netWorthEvents();
  const today = todayStr();
  (state.pnlHistory || []).forEach(pt => { const k = nwDayKey(pt && pt.date); if (k) snapPts.set(k, pt); });
  // A reading only saw what was typed in by then. Entries typed in later but dated
  // on or before it are added back, valued from cost on their date toward today's value.
  const DAYMS = 864e5, dnum = k => Date.parse(k + 'T00:00:00Z') / DAYMS, tNow = dnum(today);
  const growth = {};
  events.forEach(e => { if (!e.a) return; const g = growth[e.a] || (growth[e.a] = { cost: 0, t0: e.d }); g.cost += e.v; if (e.d < g.t0) g.t0 = e.d; });
  Object.keys(growth).forEach(id => {
    const a = (state.assets || []).find(x => x && x.id === id), g = growth[id];
    const val = a ? num(getAssetCurrentValue(a)) : 0;
    g.r = g.cost > 0 && val > 0 ? val / g.cost : 1;
  });
  const lateAdj = (k, pt) => {
    let adj = 0, flat = 0;
    const known = pt && pt.assets && Object.keys(pt.assets).length ? pt.assets : null;
    for (const e of events) {
      if (e.d > k) break;
      const late = e.c ? e.c > k : !!(e.a && known && !(e.a in known));
      if (!late) continue;
      const g = e.a && growth[e.a];
      let f = 1;
      if (g && g.r !== 1) { const t0 = dnum(g.t0), span = tNow - t0; f = 1 + (g.r - 1) * (span > 0 ? Math.min(1, Math.max(0, (dnum(k) - t0) / span)) : 1); }
      adj += e.v * f; flat += e.v;
    }
    return { adj, flat };
  };
  // Each reading remembers the ledger total (led) it was taken against. Editing, moving or
  // deleting an older entry changes the ledger since then; that difference is added to the
  // reading so the line follows the edit. Readings without one inherit the last known (the
  // job's readings while the app was closed), and very old ones are left as recorded.
  const runAt = k => { let s = 0; for (const e of events) { if (e.d > k) break; s += e.v; } return s; };
  let carryLed = null;
  [...snapPts.keys()].sort().forEach(k => {
    const pt = snapPts.get(k);
    if (pt.led != null && Number.isFinite(Number(pt.led))) carryLed = Number(pt.led);
    let v = num(pt.netWorth);
    if (k < today) {
      const L = lateAdj(k, pt);
      v += L.adj;
      if (carryLed !== null) { const edit = runAt(k) - carryLed - L.flat; if (Math.abs(edit) >= 1) v += edit; }
    }
    snaps.set(k, v);
  });
  // One recording plus today is already a line.
  if (!events.length && !snaps.size) return [];

  // Dates and amounts of every entry, so moving one in place still redraws.
  let evHash = 0;
  events.forEach(e => { evHash = (evHash * 31 + Math.round(dnum(e.d)) * 7 + Math.round(e.v)) | 0; });
  const sig = events.length + ':' + evHash + ':' + snaps.size + ':' + today
    + ':' + Math.round(calcNetWorth()) + ':' + (state.pnlHistory || []).length;
  if (_nwSeriesCache && _nwSeriesSig === sig) return _nwSeriesCache;

  const firstEvent = events.length ? events[0].d : null;
  const firstSnap = snaps.size ? [...snaps.keys()].sort()[0] : null;
  const startKey = (firstEvent && firstSnap) ? (firstEvent < firstSnap ? firstEvent : firstSnap)
                                             : (firstEvent || firstSnap);
  const DAY = 864e5;
  const start = new Date(startKey + 'T00:00:00Z');
  const end = new Date(today + 'T00:00:00Z');
  const days = Math.max(1, Math.round((end - start) / DAY) + 1);
  // One point per day; thinning is per range (nwStepForRange).
  const step = Math.max(1, Math.ceil(days / 2200));

  // Before the first reading only the ledger is known (cost). Ease that cost toward the
  // first reading's value instead of jumping at it, the same way late entries are eased.
  let blend = null;
  if (firstSnap && firstSnap > startKey) {
    const R0 = runAt(firstSnap), M = snaps.get(firstSnap), rho = R0 > 0 && M > 0 ? M / R0 : 0;
    if (rho >= 0.2 && rho <= 20) blend = { t0: dnum(startKey), t1: dnum(firstSnap), rho };
  }
  const out = [];
  let running = 0, ei = 0;
  // Between known figures, move by what the ledger did since the last one rather than
  // taking its absolute total, which misses holdings typed in by value.
  let anchorValue = null, anchorRunning = 0;
  for (let i = 0; i < days; i += step) {
    const key = ymdUTC(new Date(start.getTime() + i * DAY));
    while (ei < events.length && events[ei].d <= key) { running += events[ei].v; ei++; }
    const measured = snaps.get(key);
    if (measured !== undefined) {
      anchorValue = measured; anchorRunning = running;
      out.push({ date: key, netWorth: measured, estimated: false });
    } else {
      let est;
      if (anchorValue !== null) est = anchorValue + (running - anchorRunning);
      else if (blend) est = running * (1 + (blend.rho - 1) * Math.min(1, Math.max(0, (dnum(key) - blend.t0) / (blend.t1 - blend.t0))));
      else est = running;
      out.push({ date: key, netWorth: est, estimated: true });
    }
  }
  // Today is always the live figure, never an estimate.
  const live = calcNetWorth();
  if (out.length && out[out.length - 1].date === today) out[out.length - 1] = { date: today, netWorth: live, estimated: false };
  else out.push({ date: today, netWorth: live, estimated: false });

  _nwSeriesCache = out; _nwSeriesSig = sig;
  return out;
}
// Days between points per range.
const NW_STEP_DAYS={'1d':1,'7d':1,'30d':2,'3m':3,'6m':4,'ytd':4,'1y':5,'5y':10};
function nwStepForRange(range,count){
  const fixed=NW_STEP_DAYS[range];
  if(fixed)return fixed;
  // All/custom: aim for about 120 points.
  return Math.max(1,Math.ceil(count/120));
}
// Thin to one point per step, preferring a real reading in each bucket over filler.
// The last point (today) is always kept.
function sampleForRange(arr,n){
  if(n<=1||arr.length<=2)return arr;
  // Today is appended separately so it cannot displace yesterday's reading.
  const body=arr.slice(0,-1),last=arr[arr.length-1];
  const out=[];
  for(let i=0;i<body.length;i+=n){
    const bucket=body.slice(i,i+n);
    let pick=null;
    for(let j=bucket.length-1;j>=0;j--){ if(bucket[j]&&bucket[j].estimated===false){pick=bucket[j];break;} }
    out.push(pick||bucket[bucket.length-1]);
  }
  out.push(last);
  return out;
}
function getFilteredHistory(){
  // 1D is drawn from the two-hourly readings.
  if(currentPnlRange==='1d'){
    const floor=Date.now()-26*3600*1000;
    const intra=(state.intraday||[]).filter(x=>x&&x.t>=floor);
    if(intra.length>=2)return intra.map(x=>({date:new Date(x.t).toISOString(),netWorth:num(x.v),estimated:false,intraday:true}));
  }
  const hist = buildNetWorthSeries();
  if (!hist.length) return [];
  const cut = rangeCutDate(currentPnlRange);
  const win = cut ? hist.filter(p => p.date >= ymdUTC(cut)) : hist;
  // One point is not a line; use the last two readings.
  const pts = win.length>=2 ? win : hist.slice(-2);
  return sampleForRange(pts, nwStepForRange(currentPnlRange, pts.length));
}
// Last real reading before today, corrected for entries typed in since.
function nwYesterday(){if(!state.pnlHistory||state.pnlHistory.length<2)return null;const today=todayStr(),s=buildNetWorthSeries();for(let i=s.length-1;i>=0;i--)if(s[i].date<today&&!s[i].estimated)return s[i].netWorth;return null;}
