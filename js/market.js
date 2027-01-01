// CURRENCY
// Changing the base rewrites every stored money field; all of them must be listed here.
function convertStoredAmounts(f){
  const m=(o,k)=>{if(o&&o[k]!=null&&o[k]!==''&&!isNaN(o[k]))o[k]=num(o[k])*f;};
  (state.assets||[]).forEach(a=>['buyPrice','currentPrice','value'].forEach(k=>m(a,k)));
  (state.debts||[]).forEach(d=>{
    m(d,'amount');
    if(d.interest)m(d.interest,'flatAmount');
    if(d.shared)m(d.shared,'rate');
    (d.lendHistory||[]).forEach(h=>m(h,'amount'));
    (d.payments||[]).forEach(x=>m(x,'amount'));
  });
  (state.goals||[]).forEach(g=>['target','saved','monthly'].forEach(k=>m(g,k)));
  (state.recurs||[]).forEach(r=>m(r,'amount'));
  (state.spends||[]).forEach(x=>m(x,'amount'));
  // realized is money too.
  (state.transactions||[]).forEach(t=>['amount','perUnit','realized'].forEach(k=>m(t,k)));
  (state.pnlHistory||[]).forEach(x=>m(x,'netWorth'));
  const scaleMap=o=>{const out={};Object.keys(o||{}).forEach(k=>{const v=num(o[k]);if(v)out[k]=v*f;});return out;};
  if(state.settings.budgetDefaults)state.settings.budgetDefaults=scaleMap(state.settings.budgetDefaults);
  if(state.settings.budgets){const b={};Object.keys(state.settings.budgets).forEach(mo=>{b[mo]=scaleMap(state.settings.budgets[mo]);});state.settings.budgets=b;}
}
async function setBaseCurrency(code){
  const from=baseCode();
  if(code===from){closeModal('currencyModal');return;}
  const f=getCurrRate(code);   // units of `code` per 1 unit of the old base
  if(!(f>0)){toast('No rate for '+code+' yet. Refresh prices and try again.','error');return;}
  const ok=await askConfirm({
    title:'Store everything in '+code+'?',
    message:'Every amount you have saved is in '+from+'. They will be converted once, at '
      +'1 '+from+' = '+f.toFixed(f<1?4:2)+' '+code+', and '+code+' becomes what the app stores from now on. '
      +'Nothing is lost, but the numbers will read differently. Export your data first if you want a copy as it stands.',
    confirmText:'Convert to '+code,danger:false});
  if(!ok)return;
  convertStoredAmounts(f);
  // Rescale manual rates to the new base; drop the new base's own.
  const cr=customRates(),next={};
  Object.keys(cr).forEach(k=>{const v=num(cr[k]);if(v>0&&k!==code)next[k]=v*f;});
  state.settings.customRates=next;
  state.settings.baseCurrency=code;
  if(state.settings.currency===from&&!CURRENCIES.some(c=>c.code===from))state.settings.currency=code;
  saveState();invalidateCharts();renderCurrGrid();updateCurrLabels();renderAll();
  haptic('success');toast('Everything is now stored in '+code,'success');
  renderCurrList();closeModal('currencyModal');
}
function setCurrency(code){state.settings.currency=code;currentCurrency=CURRENCIES.find(c=>c.code===code)||CURRENCIES[0];saveState();haptic('tap');invalidateCharts();renderCurrGrid();updateCurrLabels();renderAll();}
function updateCurrLabels(){document.querySelectorAll('.curr-lbl-span').forEach(el=>el.textContent=currentCurrency.code);}
// Units of `code` per 1 base. Overrides are stored as base per unit (1 USD = 153) and inverted here.
function customRates(){return (state.settings&&state.settings.customRates)||{};}
function customRateFor(code){const v=num(customRates()[code]);return v>0?v:null;}
function hasCustomRate(code){return customRateFor(code)!==null;}
// The currency every stored amount is in.
function baseCode(){return (state.settings&&state.settings.baseCurrency)||'NPR';}
// USD per 1 unit of the base, for the fallback when FX has not loaded yet.
function fxOf(code){const v=fxRates[code];return (typeof v==='number'&&v>0)?v:(FX_FALLBACK[code]||0);}
function getCurrRate(code){
  const base=baseCode();
  if(code===base)return 1;
  const manual=customRateFor(code);
  if(manual)return 1/manual;                 // base per unit -> unit per base
  const u=fxOf(base),t=fxOf(code);return (u>0&&t>0)?t/u:1;
}
// Market rate, ignoring overrides.
function liveRateFor(code){
  const base=baseCode();
  if(code===base)return 1;
  const u=fxOf(base),t=fxOf(code);return (u>0&&t>0)?t/u:0;
}
// Base units per 1 `code`.
function basePerUnit(code){const r=liveRateFor(code);return r>0?1/r:null;}
// Lakh/crore only for these; others get K/M/B.
const LAKH_CRORE_CCY=new Set(['NPR','INR','PKR','LKR','BDT']);
function fmt(valNPR){if(state.settings.hideBalance)return currentCurrency.sym+'••••';const r=getCurrRate(currentCurrency.code),v=num(valNPR)*r,sym=currentCurrency.sym,a=Math.abs(v),sign=v<0?'-':'';
  const S=(x,d=2)=>x.toFixed(d).replace(/\.00$/,'');
  if(LAKH_CRORE_CCY.has(currentCurrency.code)){
    if(a>=1e7)return sign+sym+S(a/1e7)+'Cr';
    if(a>=1e5)return sign+sym+S(a/1e5)+'L';
    if(a>=1e3)return sign+sym+S(a/1e3)+'K';
  }else{
    if(a>=1e9)return sign+sym+S(a/1e9)+'B';
    if(a>=1e6)return sign+sym+S(a/1e6)+'M';
    if(a>=1e3)return sign+sym+S(a/1e3)+'K';
  }
  // Under 1000: exact to the paisa, but a whole amount drops the .00.
  const dp=Math.round(a*100)%100===0?0:2;
  return sign+sym+a.toLocaleString(undefined,{minimumFractionDigits:dp,maximumFractionDigits:dp});}
function usdToBase(usd){const b=fxOf(baseCode());return usd*(b>0?b:1);}
// Legacy name: into the base currency.
const usdToNpr=usdToBase;
// NEPSE quotes rupees, not dollars, so it needs the other direction.
function nprToBase(npr){const r=fxOf('NPR');return r>0?usdToBase(npr/r):npr;}
// APIS
// /api/* (Vercel) first; if it is not there, call public APIs from the browser.
const CG_PROXY='/api/crypto';
const TOLA_IN_GRAMS=11.6638;

// Remember for the session once /api/* is known to be missing.
let _vercelApiDown=false;

async function fetchFxRates(){try{const d=await fetchJSON('https://open.er-api.com/v6/latest/USD');if(d&&d.rates){
  const was=JSON.stringify(fxRates);fxRates={...FX_FALLBACK,...d.rates,USD:1};fxFailCount=0;persistPrices();
  if(JSON.stringify(fxRates)!==was){invalidateCharts();renderAll();}
}}catch(e){fxFailCount++;}}

// Direct-from-browser fallbacks (no Node/Vercel involved)
const CG_DIRECT='https://api.coingecko.com/api/v3';
async function directCryptoPrices(ids){return await fetchJSON(`${CG_DIRECT}/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true`,1);}
async function directCryptoSearch(q){return await fetchJSON(`${CG_DIRECT}/search?query=${encodeURIComponent(q)}`,1);}
async function directCryptoOHLC(id,days){return await fetchJSON(`${CG_DIRECT}/coins/${encodeURIComponent(id)}/ohlc?vs_currency=usd&days=${days}`,1);}
async function directCryptoChart(id,days,interval){return await fetchJSON(`${CG_DIRECT}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}${interval==='daily'?'&interval=daily':''}`,1);}
// Browser fallback for api/metals.js; the scrape usually fails on CORS, then spot × FX.
async function directMetals(){
  const fx=await fetchJSON('https://open.er-api.com/v6/latest/USD',1);
  const nprPerUsd=fx?.rates?.NPR;
  if(!nprPerUsd)throw new Error('NPR rate missing');
  const [gold,silver,plat]=await Promise.all([
    fetchJSON('https://api.gold-api.com/price/XAU',1).catch(()=>null),
    fetchJSON('https://api.gold-api.com/price/XAG',1).catch(()=>null),
    fetchJSON('https://api.gold-api.com/price/XPT',1).catch(()=>null),
  ]);
  const goldUsd=gold?.price,silverUsd=silver?.price;
  if(!goldUsd||!silverUsd)throw new Error('Metal prices missing');
  const usdOzToNprTola=usdPerOz=>(usdPerOz/31.1035)*TOLA_IN_GRAMS*nprPerUsd;
  return{
    gold_tola_npr:Math.round(usdOzToNprTola(goldUsd)),
    silver_tola_npr:Math.round(usdOzToNprTola(silverUsd)),
    gold_gram_npr:(goldUsd/31.1035)*nprPerUsd,
    silver_gram_npr:(silverUsd/31.1035)*nprPerUsd,
    platinum_tola_npr:plat?.price?Math.round(usdOzToNprTola(plat.price)):null,
    platinum_gram_npr:plat?.price?(plat.price/31.1035)*nprPerUsd:null,
    usd_npr:nprPerUsd,source:'gold-api.com + open.er-api.com (direct browser fallback)',
  };
}
// Nepal NPR metal rates via /api/metals, falling back to the browser.
async function fetchMetals(){
  let d=null;
  if(!_vercelApiDown){
    try{ d=await fetchJSON('/api/metals',1); }
    catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; }
  }
  if(!d){
    try{ d=await directMetals(); }
    catch(e){ if(!window._metalsWarnShown){console.warn('fetchMetals:',e.message,'(further failures suppressed)');window._metalsWarnShown=true;} return; }
  }
  if(!d||!d.gold_tola_npr)return;
  const npr=fxRates['NPR']||FX_FALLBACK.NPR;
  const tolaToOz=31.1035/TOLA_IN_GRAMS;
  const goldUsdOz=(d.gold_tola_npr/npr)*tolaToOz;
  const silverUsdOz=(d.silver_tola_npr/npr)*tolaToOz;
  livePrices['tether-gold']={usd:goldUsdOz,change24h:livePrices['tether-gold']?.change24h||0,nepalTolaNpr:d.gold_tola_npr,nepalGramNpr:d.gold_gram_npr};
  livePrices['silver']={usd:silverUsdOz,change24h:livePrices['silver']?.change24h||0,nepalTolaNpr:d.silver_tola_npr,nepalGramNpr:d.silver_gram_npr};
  livePrices['kinesis-gold']={...livePrices['tether-gold']};
  livePrices['kinesis-silver']={...livePrices['silver']};
  if(d.platinum_tola_npr){const platUsdOz=(d.platinum_tola_npr/npr)*tolaToOz;livePrices['platinum']={usd:platUsdOz,change24h:livePrices['platinum']?.change24h||0};}
}
// NEPSE
// No NEPSE source allows browser reads, so this goes through /api/nepse. Failures are
// silent: the typed price stays.
const NEPSE_PROXY='/api/nepse';
let nepsePrices={},nepseAsOf=null,nepseStale=false,_nepseOff=false;
// Ticker, or the name for older holdings.
function nepseSym(a){return String((a&&(a.ticker||a.name))||'').trim().toUpperCase();}
// Listed means quoted by today's feed; the stored flag is not rewritten.
function isNepseListed(a){
  if(!a||a.category!=='stock'||!a.isNepse)return false;
  // Feed down: trust the flag.
  if(!Object.keys(nepsePrices).length)return true;
  return nepseKnows(a.ticker)||nepseKnows(a.name);
}
function nepseQuote(a){
  if(!a||a.category!=='stock'||!a.isNepse)return null;
  return nepsePrices[nepseSym(a)]||null;
}
async function fetchNepse(force){
  if(_nepseOff)return;
  // Skip when no NEPSE shares are held; `force` is for the search box.
  if(!force&&!(state.assets||[]).some(a=>a&&a.category==='stock'&&a.isNepse))return;
  try{
    const d=await fetchJSON(NEPSE_PROXY,1);
    // No /api here; stop asking.
    if(!d||typeof d!=='object'){_nepseOff=true;return;}
    if(d.prices&&Object.keys(d.prices).length){
      nepsePrices=d.prices;nepseAsOf=d.asOf||null;nepseStale=!!d.stale;
    }
  }catch(e){ if(isVercelUnreachable(e))_nepseOff=true; }
}
// US SHARES. Priced in dollars like a coin, so one is kept as a coin id: 'us.AAPL'.
const US_PROXY='/api/stocks';
const usSym=id=>/^us\.[A-Z.]{1,8}$/.test(id||'')?id.slice(3):null;
const marketTag=a=>isNepseListed(a)?', NEPSE':a.category==='stock'&&usSym(a.coinId)?', US':'';
function keepUsQuote(sym,q){if(q&&q.usd>0)livePrices['us.'+sym]={usd:q.usd,change24h:num(q.change24h)};}
async function fetchUsQuotes(syms){
  for(let i=0;i<syms.length;i+=40)try{
    const d=await fetchJSON(`${US_PROXY}?action=quotes&symbols=${syms.slice(i,i+40).sort().join(',')}`,1);
    Object.entries(d||{}).forEach(([s,q])=>keepUsQuote(s,q));
  }catch(e){}
}
async function searchUsShares(q){
  try{const d=await fetchJSON(`${US_PROXY}?action=search&query=${encodeURIComponent(q)}`,1);return Array.isArray(d)?d:[];}catch(e){return [];}
}
// Candles of one size. A day of minutes, or ten years of days.
async function fetchUsBars(sym,size){
  const key='us_'+sym+'_'+size;if(csCache[key])return csCache[key];
  const d=await fetchJSON(`${US_PROXY}?action=bars&symbol=${sym}&size=${size}`,1).catch(()=>null);
  if(Array.isArray(d)&&d.length)csCache[key]=d;
  return csCache[key]||[];
}
async function fetchPrices(manual){const ids=new Set(['bitcoin','ethereum','binancecoin','solana','tether-gold','silver','kinesis-silver','kinesis-gold','ripple','cardano','platinum','polkadot']);const us=new Set();state.assets.forEach(a=>{const s=usSym(a.coinId);if(s)us.add(s);else if(a.coinId)ids.add(a.coinId);});
  let cgOk=false;
  let data=null;
  if(!_vercelApiDown){
    try{ data=await fetchJSON(`${CG_PROXY}?action=prices&ids=${[...ids].join(',')}`); }
    catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; }
  }
  if(!data && _vercelApiDown){
    try{ data=await directCryptoPrices([...ids].join(',')); }catch(e){}
  }
  if(data&&Object.keys(data).length){Object.entries(data).forEach(([id,v])=>{if(v&&typeof v.usd==='number')livePrices[id]={usd:v.usd,change24h:v.usd_24h_change||0};});cgOk=true;}
  // Always overlay accurate metal spot prices (works even if CoinGecko is down)
  await Promise.all([fetchMetals(),fetchNepse(),fetchUsQuotes([...us])]);
  if(cgOk||Object.keys(livePrices).length){state.lastUpdated=new Date().toISOString();lastPriceTs=Date.now();priceFailCount=0;persistPrices();trackPnLHistory();savePriceState();renderAll();updateSyncLabel();if(manual)toast('Prices updated','success');}
  else{priceFailCount++;updateSyncLabel();if(manual){toast('Price service busy, will retry shortly','error');}else if(priceFailCount<=4){clearTimeout(window._priceRetry);window._priceRetry=setTimeout(()=>fetchPrices(false),Math.min(30000,4000*priceFailCount));}}}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}
// Fall back only when the function is missing (404/405, HTML, network), not on upstream errors.
function isVercelUnreachable(e){
  const msg=(e&&e.message)||'';
  return msg==='HTTP 404'||msg==='HTTP 405'||msg==='NOT_JSON'||/Failed to fetch|NetworkError|Load failed/i.test(msg);
}
const FETCH_TIMEOUT_MS=12000;
async function fetchJSON(url,retries=2){let err;for(let i=0;i<=retries;i++){try{
  // A stalled socket never rejects without a timeout.
  const ctrl=new AbortController();
  const tid=setTimeout(()=>ctrl.abort(),FETCH_TIMEOUT_MS);
  let r;
  try{ r=await fetch(url,{headers:{accept:'application/json'},signal:ctrl.signal}); }
  finally{ clearTimeout(tid); }
  if(r.status===429){await sleep(900*(i+1));err=new Error('429');continue;}
  if(!r.ok)throw new Error('HTTP '+r.status);
  // Static hosts answer 200 with HTML; detect it explicitly.
  const text=await r.text();
  try{return JSON.parse(text);}catch(parseErr){throw new Error('NOT_JSON');}
}catch(e){err=e;if(i<retries)await sleep(500*(i+1));}}throw err;}
function persistPrices(){try{localStorage.setItem(PRICE_KEY,JSON.stringify({livePrices,fxRates,nepsePrices,nepseAsOf,ts:lastPriceTs||Date.now()}));}catch(e){}}
function loadPriceCache(){try{const s=localStorage.getItem(PRICE_KEY);if(s){const d=JSON.parse(s);if(d.livePrices&&Object.keys(d.livePrices).length)livePrices=d.livePrices;if(d.fxRates&&Object.keys(d.fxRates).length)fxRates={...FX_FALLBACK,...d.fxRates};if(d.nepsePrices&&Object.keys(d.nepsePrices).length){nepsePrices=d.nepsePrices;nepseAsOf=d.nepseAsOf||null;}lastPriceTs=d.ts||null;}}catch(e){}}
function relTime(ts){if(!ts)return'never';const s=Math.floor((Date.now()-ts)/1000);if(s<8)return'just now';if(s<60)return s+'s ago';const m=Math.floor(s/60);if(m<60)return m+'m ago';const h=Math.floor(m/60);if(h<24)return h+'h ago';return Math.floor(h/24)+'d ago';}
function updateSyncLabel(){const lu=el('lastUpdated');if(lu)lu.textContent=lastPriceTs?'Synced '+relTime(lastPriceTs):(priceFailCount?'Service busy, retrying…':'Connecting…');const dot=document.querySelector('.live-dot');if(dot){const stale=!lastPriceTs||(Date.now()-lastPriceTs)>180000;dot.style.background=stale?'var(--text3)':'var(--green)';dot.title=lastPriceTs?'Live prices · synced '+relTime(lastPriceTs):'Connecting to live prices…';}updateConnBanner();}
function updateConnBanner(){
  const banner=el('connBanner');if(!banner)return;
  const icoBox=banner.querySelector('.notice-ico'),msg=el('connBannerMsg'),retryBtn=el('connBannerRetry');
  if(!navigator.onLine){
    banner.hidden=false;banner.className='notice offline';
    icoBox.innerHTML=svgIcon('alert',20);
    msg.textContent="You're offline, showing last saved data. Prices won't update until you're back online.";
    retryBtn.hidden=true;
    return;
  }
  const staleMs=lastPriceTs?Date.now()-lastPriceTs:Infinity;
  const reallyStale=staleMs>600000||priceFailCount>=3; // 10 min stale or repeated failures
  if(reallyStale&&(state.assets||[]).some(a=>a.coinId)){
    banner.hidden=false;banner.className='notice stale';
    icoBox.innerHTML=svgIcon('clock',20);
    msg.textContent=lastPriceTs?'Live prices last updated '+relTime(lastPriceTs)+', values may be outdated.':'Couldn\u2019t reach the price service yet.';
    retryBtn.hidden=false;
    return;
  }
  banner.hidden=true;
}
function proxyImg(url){
  if(!url)return'';
  // Direct URL - /api/coinimage proxy breaks on static hosting
  return url;
}
async function searchCryptoWithImages(q){
  try{
    let d;
    if(!_vercelApiDown){ try{ d=await fetchJSON(`${CG_PROXY}?action=search&query=${encodeURIComponent(q)}`,1); }catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; else throw e; } }
    if(!d && _vercelApiDown) d=await directCryptoSearch(q);
    return(d.coins||[]).slice(0,12).map(c=>({id:c.id,name:c.name,symbol:c.symbol,image:proxyImg(c.thumb||c.large||'')}));
  }catch(e){return[];}
}
async function fetchCoinPrice(id){
  const us=usSym(id);if(us){await fetchUsQuotes([us]);persistPrices();return livePrices[id]?livePrices[id].usd:null;}
  try{
    let d;
    if(!_vercelApiDown){ try{ d=await fetchJSON(`${CG_PROXY}?action=coin&id=${id}`,1); }catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; else throw e; } }
    if(!d && _vercelApiDown) d=await directCryptoPrices(id);
    const p=d[id];if(p){livePrices[id]={usd:p.usd,change24h:p.usd_24h_change||0};persistPrices();}return p?p.usd:null;
  }catch(e){return null;}
}
async function fetchOHLC(id,days){
  const key=id+'_'+days;if(csCache[key])return csCache[key];
  try{
    let d;
    if(!_vercelApiDown){ try{ d=await fetchJSON(`${CG_PROXY}?action=ohlc&id=${id}&days=${days}`,1); }catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; else throw e; } }
    if(!d && _vercelApiDown) d=await directCryptoOHLC(id,days);
    if(Array.isArray(d)&&d.length)csCache[key]=d;return csCache[key]||null;
  }catch(e){return null;}
}
// market_chart reaches far further back than /ohlc; candles are built from it here.
async function fetchChartSeries(id,days,interval){
  const key='mc_'+id+'_'+days+'_'+(interval||'auto');
  if(csCache[key])return csCache[key];
  try{
    let d;
    if(!_vercelApiDown){ try{ d=await fetchJSON(`${CG_PROXY}?action=chart&id=${id}&days=${days}${interval?'&interval='+interval:''}`,1); }catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; else throw e; } }
    if(!d && _vercelApiDown) d=await directCryptoChart(id,days,interval);
    const pr=d&&Array.isArray(d.prices)?d.prices:null;
    if(pr&&pr.length)csCache[key]=pr;
    return csCache[key]||null;
  }catch(e){return null;}
}
// Binance klines: keyless, real OHLC, pageable backwards. CoinGecko is the fallback.
const CS_PAIRS={bitcoin:'BTC',ethereum:'ETH',binancecoin:'BNB',solana:'SOL',
  ripple:'XRP',cardano:'ADA',polkadot:'DOT',dogecoin:'DOGE',tron:'TRX',
  'avalanche-2':'AVAX',chainlink:'LINK',litecoin:'LTC','matic-network':'MATIC',
  'shiba-inu':'SHIB',uniswap:'UNI',stellar:'XLM','bitcoin-cash':'BCH',
  'near':'NEAR',aptos:'APT',arbitrum:'ARB',optimism:'OP',cosmos:'ATOM',
  filecoin:'FIL',injective:'INJ',sui:'SUI','tether-gold':'PAXG'};
const _csPairCache={};
// Unknown coins: look up the ticker via CoinGecko search.
async function csPairFor(coinId){
  if(!coinId)return null;
  if(coinId in _csPairCache)return _csPairCache[coinId];
  let sym=CS_PAIRS[coinId]||null;
  if(!sym){
    try{
      const hits=await searchCryptoWithImages(coinId);
      const hit=hits.find(c=>c.id===coinId);
      if(hit&&hit.symbol)sym=String(hit.symbol).toUpperCase();
    }catch(e){}
  }
  const pair=sym&&/^[A-Z0-9]{2,15}$/.test(sym)?sym+'USDT':null;
  _csPairCache[coinId]=pair;
  return pair;
}
// One page of candles; endTime walks backwards. Returns [ts,o,h,l,c].
async function fetchKlines(pair,interval,limit,endTime){
  const key='kl_'+pair+'_'+interval+'_'+(limit||1000)+'_'+(endTime||'now');
  if(csCache[key])return csCache[key];
  let raw=null;
  const qs=`${CG_PROXY}?action=klines&symbol=${encodeURIComponent(pair)}`
    +`&interval=${encodeURIComponent(interval)}&limit=${limit||1000}`
    +(endTime?`&endTime=${endTime}`:'');
  try{ raw=await fetchJSON(qs,1); }
  catch(e){ if(isVercelUnreachable(e)) _vercelApiDown=true; return null; }
  if(!Array.isArray(raw)||!raw.length)return null;
  const out=[];
  for(const k of raw){
    const t=+k[0],o=+k[1],h=+k[2],l=+k[3],c=+k[4];
    if(!isFinite(t)||!isFinite(o)||!isFinite(c))continue;
    out.push([t,o,h,l,c]);
  }
  if(out.length)csCache[key]=out;
  return out.length?out:null;
}
// Series to candles on a fixed grid. Open is the previous close, so one-sample buckets
// (daily data) are not flat dojis.
function csCandlesFromSeries(series,bucketMs){
  if(!series||!series.length||!(bucketMs>0))return[];
  const out=[];let cur=null,curT=-1,prevClose=null;
  for(const pt of series){
    const t=+pt[0],v=+pt[1];
    if(!isFinite(t)||!isFinite(v))continue;
    const b=Math.floor(t/bucketMs)*bucketMs;
    if(b!==curT){
      if(cur){out.push(cur);prevClose=cur[4];}
      curT=b;
      const o=prevClose==null?v:prevClose;
      cur=[b,o,Math.max(o,v),Math.min(o,v),v];
      continue;
    }
    if(v>cur[2])cur[2]=v;
    if(v<cur[3])cur[3]=v;
    cur[4]=v;
  }
  if(cur)out.push(cur);
  return out;
}
// REFRESH
let _refreshInFlight=false;
async function refreshAll(){if(_refreshInFlight)return;_refreshInFlight=true;const icon=el('refreshIcon');if(icon)icon.classList.add('spinning');haptic('tap');csCache={};
  try{
    const tasks=[fetchPrices(true),fetchFxRates()];
    if(supabaseUser)tasks.push(pullFromCloud());
    await Promise.all(tasks);
    await runDueRecurs(true);
    trackPnLHistory();renderAll();
    toast('Refreshed','success');
  }finally{setTimeout(()=>{if(icon)icon.classList.remove('spinning');},600);_refreshInFlight=false;}
}
function refreshPrices(){return refreshAll();}
