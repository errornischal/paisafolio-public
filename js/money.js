// PRICING
function getAssetCurrentPrice(a){
  if(a.coinId&&livePrices[a.coinId]){
    const lp=livePrices[a.coinId];
    // Nepal retail rates, which are the right mark only for an NPR ledger.
    if(a.category==='commodity'&&lp.nepalTolaNpr&&baseCode()==='NPR'){
      const u=a.unit||'troy oz';
      if(u==='tola')return lp.nepalTolaNpr;
      if(u==='gram')return lp.nepalGramNpr||lp.nepalTolaNpr/TOLA_IN_GRAMS;
      if(u==='troy oz')return lp.nepalTolaNpr/TOLA_IN_GRAMS*31.1035;
      if(u==='kg')return(lp.nepalGramNpr||lp.nepalTolaNpr/TOLA_IN_GRAMS)*1000;
    }
    // Standard path: convert USD into the base currency.
    let p=lp.usd;
    if(a.category==='commodity'&&a.unit&&a.unit!=='troy oz'){
      const u=a.unit;
      if(u==='gram')p=p/31.1035;
      else if(u==='tola')p=p/31.1035*TOLA_IN_GRAMS;
      else if(u==='kg')p=p/31.1035*1000;
    }
    return usdToNpr(p);
  }
  // Quoted in NPR.
  {const q=nepseQuote(a);if(q&&q.price>0)return nprToBase(q.price);}
  if(a.currentPrice!=null&&a.currentPrice!==''&&!isNaN(a.currentPrice))return a.currentPrice;return null;
}
// Live price-per-unit in the base currency for an asset and unit (handles commodity unit conversion)
function getLivePricePerUnitNPR(a, unit){
  const u = unit || a.unit || 'troy oz';
  if(a.coinId && livePrices[a.coinId]){
    const lp = livePrices[a.coinId];
    if(a.category === 'commodity' && lp.nepalTolaNpr && baseCode()==='NPR'){
      if(u === 'tola') return lp.nepalTolaNpr;
      if(u === 'gram') return lp.nepalGramNpr || lp.nepalTolaNpr / TOLA_IN_GRAMS;
      if(u === 'troy oz') return lp.nepalTolaNpr / TOLA_IN_GRAMS * 31.1035;
      if(u === 'kg') return (lp.nepalGramNpr || lp.nepalTolaNpr / TOLA_IN_GRAMS) * 1000;
    }
    let p = lp.usd;
    if(a.category === 'commodity'){
      if(u === 'gram') p = p / 31.1035;
      else if(u === 'tola') p = p / 31.1035 * TOLA_IN_GRAMS;
      else if(u === 'kg') p = p / 31.1035 * 1000;
    }
    return usdToNpr(p);
  }
  if(a.currentPrice != null && !isNaN(a.currentPrice)){
    // currentPrice is stored per asset's base unit; convert if needed
    const base = a.unit || 'troy oz';
    if(u === base) return a.currentPrice;
    const conv = UNIT_CONVERSIONS[u] && UNIT_CONVERSIONS[u][base];
    return conv ? a.currentPrice * conv : a.currentPrice;
  }
  return null;
}
// Before a balance changes, credit the interest earned so far, so later interest
// accrues only on money that was actually there.
function creditInterest(a){
  const acc=calcLiquidityAccrued(a);if(!(acc>0))return;
  a.value=(a.value||0)+acc;a.interestEarned=(a.interestEarned||0)+acc;a.interestSince=new Date().toISOString();
}
// Interest credited so far plus what is accruing now.
function liqInterestTotal(a){return (a.interestEarned||0)+calcLiquidityAccrued(a);}
function calcLiquidityAccrued(a){
  if(a.category!=='liquidity'||!a.interest||!a.interestSince)return 0;
  const rate=parseFloat(a.interest);if(!rate||rate<=0)return 0;
  const since=new Date(a.interestSince);const now=new Date();if(now<=since)return 0;
  const days=(now-since)/864e5;
  const principal=a.value||0;
  return principal*(Math.pow(1+rate/100/365,days)-1);
}
// qty null = no unit count (value in buyPrice, one unit); qty 0 = sold out, worth nothing.
function assetUnits(a){return (a&&a.qty==null)?1:num(a&&a.qty);}
// Decimals worth showing: until the last digit is worth about one rupee. Also hides float noise.
function qtyDecimals(pricePerUnit){
  const p=Math.abs(num(pricePerUnit));
  if(!(p>0))return 4;                       // nothing to reason from yet
  return Math.min(8,Math.max(0,Math.ceil(Math.log10(p))));
}
function fmtQty(qty,asset){
  const q=num(qty);
  if(!isFinite(q))return '0';
  if(q===0)return '0';
  const price=asset?(getAssetCurrentPrice(asset)||asset.buyPrice||0):0;
  let dp=qtyDecimals(price);
  // Tiny holdings keep enough places to stay within 0.5%.
  while(dp<8&&Math.abs(q-+q.toFixed(dp))>Math.abs(q)*0.005)dp++;
  let out=q.toFixed(dp);
  if(out.indexOf('.')>=0)out=out.replace(/0+$/,'').replace(/\.$/,'');
  return out;
}
// Quantity with its unit, shared by the list and the detail sheet.
function qtyWithUnit(a,qty){
  if(!a)return '';
  const q=qty==null?a.qty:qty;
  if(q==null)return '';
  const txt=fmtQty(q,a);
  const unit=a.unit?' '+a.unit:(a.ticker?' '+a.ticker:(+txt===1?' unit':' units'));
  return txt+unit;
}
function getAssetCurrentValue(a){if(a.category==='liquidity')return(a.value||0)+calcLiquidityAccrued(a);const cp=getAssetCurrentPrice(a),q=assetUnits(a);if(cp!==null)return cp*q;return(a.buyPrice||0)*q;}
// A bank balance's cost is the balance; its profit is the interest.
function assetCost(a){
  if(!a)return 0;
  if(a.category==='liquidity')return num(a.value);
  return num(a.buyPrice)*assetUnits(a);
}
function getAssetPnL(a){
  if(a.category==='liquidity'){
    // The deposit is not a gain; accrued interest is.
    const acc=liqInterestTotal(a);
    return acc>0?acc:null;
  }
  const cp=getAssetCurrentPrice(a);if(cp===null)return null;
  const q=assetUnits(a);return(cp*q)-(num(a.buyPrice)*q);
}
// Portfolio P&L: current value vs cost, plus realised gains. Not tied to a date range,
// unlike the net-worth change.
function portfolioPnL(){
  let invested=0,current=0;
  (state.assets||[]).forEach(a=>{invested+=assetCost(a);current+=getAssetCurrentValue(a);});
  let realized=0;
  (state.transactions||[]).forEach(t=>{if(t&&t.txType==='sell'&&t.realized!=null)realized+=num(t.realized);});
  const pnl=(current-invested)+realized;
  return {invested,current,realized,pnl,pct:invested>0?(pnl/invested)*100:0};
}
function getAssetPnLPct(a){const cp=getAssetCurrentPrice(a);if(cp===null||!a.buyPrice)return null;return((cp-a.buyPrice)/a.buyPrice)*100;}
function debtRemaining(d){if(!d)return 0;const acc=num(calcAccrued(d)),paid=(d.payments||[]).reduce((s,p)=>s+num(p&&p.amount),0);return Math.max(0,num(d.amount)+acc-paid);}
// Debt remaining as of a past day, replayed from dated lends and repayments.
// Edits to a debt's amount rewrite its past.
function debtRemainingAsOf(d,key){
  if(!d)return 0;
  const cut=parseDay(key);
  if(isNaN(cut))return debtRemaining(d);
  const lentD=d.lentDate?parseDay(d.lentDate):new Date(d.date);
  // Same rule as calcAccrued: lendHistory counts only if it sums to the total.
  const lends=(d.lendHistory||[]).filter(h=>h&&num(h.amount)>0)
    .map(h=>({t:h.date?parseDay(h.date):lentD,amt:num(h.amount)}))
    .filter(h=>!isNaN(h.t));
  const lendSum=lends.reduce((x,h)=>x+h.amt,0);
  let principal;
  if(lends.length&&Math.abs(lendSum-num(d.amount))<0.01){
    principal=lends.filter(h=>h.t<=cut).reduce((x,h)=>x+h.amt,0);
  }else{
    principal=(!isNaN(lentD)&&lentD>cut)?0:num(d.amount);
  }
  if(principal<=0)return 0;
  const paid=(d.payments||[]).filter(pm=>{
    if(!pm||!(num(pm.amount)>0))return false;
    const t=pm.date?parseDay(pm.date):lentD;
    return !isNaN(t)&&t<=cut;
  }).reduce((x,pm)=>x+num(pm.amount),0);
  return Math.max(0,principal+num(calcAccrued(d,cut))-paid);
}
// What was owed to you and what you owed, on a given day.
function debtTotalsAsOf(key){
  let owed=0,iowe=0;
  (state.debts||[]).forEach(d=>{
    if(!d)return;
    const r=debtRemainingAsOf(d,key);
    if(d.type==='owed')owed+=r;else iowe+=r;
  });
  return {owed,iowe};
}
// Finite number or 0, so one bad field cannot turn a total into NaN.
function num(v){const n=typeof v==='number'?v:parseFloat(v);return Number.isFinite(n)?n:0;}
function calcNetWorth(){const ta=state.assets.reduce((s,a)=>s+getAssetCurrentValue(a),0),to=state.debts.filter(d=>d.type==='owed').reduce((s,d)=>s+debtRemaining(d),0),ti=state.debts.filter(d=>d.type==='iowe').reduce((s,d)=>s+debtRemaining(d),0);return ta+to-ti;}
