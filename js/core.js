// Paisafolio app script. A classic script, not a module: inline onclick= handlers need globals.
// Android app bridge; null in browsers.
const NATIVE=(typeof window!=='undefined'&&window.PaisafolioAndroid)||null;
// Monotone curves never overshoot the data (no fake dips before a rise).
function nativeCall(fn,...a){if(!NATIVE||typeof NATIVE[fn]!=='function')return undefined;try{return NATIVE[fn](...a);}catch(e){return undefined;}}
// ICONS
const ICONS={
  chevron:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="9 6 15 12 9 18"/></svg>`,
  check:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  search:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  bitcoin:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11.767 19.089c4.924.868 6.14-6.025 1.216-6.894m-1.216 6.894L5.86 18.047m5.908 1.042-.858 4.873m1.220-11.867c4.924.868 6.140-6.026 1.216-6.894m-1.216 6.894L4.641 9.132m7.126 4.055-.858-4.873"/></svg>`,
  coins:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/></svg>`,
  trending:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`,
  gold:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  home:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  banknote:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>`,
  building:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/></svg>`,
  land:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  car:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 17H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v9a2 2 0 0 1-2 2h-3"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>`,
  laptop:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/></svg>`,
  piggy:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2h0V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><path d="M16 11h0"/></svg>`,
  shield:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  trophy:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>`,
  leaf:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`,
  gift:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 12 20 22 4 22 4 12"/><rect width="20" height="5" x="2" y="7"/><line x1="12" x2="12" y1="22" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`,
  heart:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  rocket:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`,
  diamond:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/></svg>`,
  zap:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  target:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>`,
  briefcase:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  wallet:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>`,
  chartline:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  graduation:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>`,
  sun:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  box:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>`,
  clock:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  alert:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.25"/><line x1="12" y1="7.25" x2="12" y2="13"/><circle cx="12" cy="16.9" r="1.15" fill="currentColor" stroke="none"/></svg>`,
};
const ICON_KEYS=Object.keys(ICONS);
const ASSET_TYPES=[
  {id:'crypto',label:'Crypto',get color(){return cssVar('--c-crypto');},bg:'color-mix(in srgb,var(--c-crypto) 16%,transparent)',svg:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/></svg>`},
  {id:'stock',label:'Stocks',get color(){return cssVar('--c-stock');},bg:'color-mix(in srgb,var(--c-stock) 16%,transparent)',svg:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`},
  {id:'commodity',label:'Commodity',get color(){return cssVar('--c-commodity');},bg:'color-mix(in srgb,var(--c-commodity) 16%,transparent)',svg:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`},
  {id:'liquidity',label:'Liquidity',get color(){return cssVar('--c-liquidity');},bg:'color-mix(in srgb,var(--c-liquidity) 16%,transparent)',svg:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>`},
  {id:'property',label:'Property',get color(){return cssVar('--c-property');},bg:'color-mix(in srgb,var(--c-property) 16%,transparent)',svg:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`},
  {id:'other',label:'Other',get color(){return cssVar('--c-other');},bg:'color-mix(in srgb,var(--c-other) 16%,transparent)',svg:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>`},
];
const PROPERTY_TYPES=[{id:'house',label:'House',icon:'home'},{id:'flat',label:'Flat/Apt',icon:'building'},{id:'land',label:'Land/Plot',icon:'land'},{id:'commercial',label:'Commercial',icon:'briefcase'}];
const COMMODITIES=[
  {id:'gold',label:'Gold',coinGeckoId:'tether-gold',unitOptions:['troy oz','gram','tola','kg'],defaultUnit:'gram'},
  {id:'silver',label:'Silver',coinGeckoId:'silver',unitOptions:['troy oz','gram','tola','kg'],defaultUnit:'gram'},
  {id:'oil',label:'Crude Oil',coinGeckoId:null,unitOptions:['barrel','litre'],defaultUnit:'barrel'},
  {id:'platinum',label:'Platinum',coinGeckoId:'platinum',unitOptions:['troy oz','gram'],defaultUnit:'gram'},
];
const UNIT_LABELS={'troy oz':'TROY OUNCES','gram':'GRAMS','tola':'TOLA','kg':'KILOGRAMS','barrel':'BARRELS','litre':'LITRES'};
function unitQtyLabel(u){return UNIT_LABELS[u]||String(u||'').toUpperCase();}
const UNIT_CONVERSIONS={'barrel':{'barrel':1,'litre':158.987},'litre':{'litre':1,'barrel':1/158.987},'gram':{'troy oz':1/31.1035,'gram':1,'tola':1/11.664,'kg':0.001},'troy oz':{'troy oz':1,'gram':31.1035,'tola':31.1035/11.664,'kg':0.0311035},'tola':{'troy oz':11.664/31.1035,'gram':11.664,'tola':1,'kg':0.011664},'kg':{'troy oz':1000/31.1035,'gram':1000,'tola':1000/11.664,'kg':1}};

// STATE
let state={assets:[],debts:[],goals:[],recurs:[],transactions:[],spends:[],settings:{currency:'NPR',baseCurrency:'NPR',hideBalance:false,theme:'dark',haptics:true,hapticStrength:'medium',reduceMotion:false,onboarded:false},lastUpdated:null,pnlHistory:[]};
const CURRENCIES=[{code:'NPR',sym:'Rs.',name:'Nepali Rupee'},{code:'INR',sym:'₹',name:'Indian Rupee'},{code:'USD',sym:'$',name:'US Dollar'},{code:'EUR',sym:'€',name:'Euro'},{code:'GBP',sym:'£',name:'British Pound'},{code:'AUD',sym:'A$',name:'Australian Dollar'},{code:'CAD',sym:'CA$',name:'Canadian Dollar'},{code:'JPY',sym:'¥',name:'Japanese Yen'},{code:'CNY',sym:'CN¥',name:'Chinese Yuan'},{code:'AED',sym:'AED',name:'UAE Dirham'},{code:'SAR',sym:'SAR',name:'Saudi Riyal'},{code:'QAR',sym:'QAR',name:'Qatari Riyal'},{code:'KWD',sym:'KWD',name:'Kuwaiti Dinar'},{code:'BHD',sym:'BHD',name:'Bahraini Dinar'},{code:'OMR',sym:'OMR',name:'Omani Rial'},{code:'MYR',sym:'RM',name:'Malaysian Ringgit'},{code:'SGD',sym:'S$',name:'Singapore Dollar'},{code:'KRW',sym:'₩',name:'South Korean Won'},{code:'HKD',sym:'HK$',name:'Hong Kong Dollar'},{code:'THB',sym:'฿',name:'Thai Baht'},{code:'CHF',sym:'CHF',name:'Swiss Franc'},{code:'NZD',sym:'NZ$',name:'New Zealand Dollar'},{code:'PKR',sym:'₨',name:'Pakistani Rupee'},{code:'LKR',sym:'Rs',name:'Sri Lankan Rupee'},{code:'BDT',sym:'৳',name:'Bangladeshi Taka'},{code:'CNH',sym:'CNH',name:'Chinese Yuan Offshore'},{code:'ZAR',sym:'R',name:'South African Rand'},{code:'RUB',sym:'₽',name:'Russian Ruble'},{code:'TRY',sym:'₺',name:'Turkish Lira'},{code:'BRL',sym:'R$',name:'Brazilian Real'},];
// Rough units per USD, used only until live rates arrive. INR follows the 1.6 NPR peg.
const FX_FALLBACK={USD:1,NPR:141,INR:88.1,EUR:0.86,GBP:0.75,AUD:1.53,CAD:1.38,JPY:150,CNY:7.1,CNH:7.1,
  AED:3.6725,SAR:3.75,QAR:3.64,KWD:0.307,BHD:0.376,OMR:0.3845,MYR:4.2,SGD:1.3,KRW:1400,HKD:7.78,
  THB:32.5,CHF:0.8,NZD:1.72,PKR:281,LKR:300,BDT:122,ZAR:17.5,RUB:80,TRY:42,BRL:5.4};
let livePrices={},fxRates={...FX_FALLBACK},currentCurrency=CURRENCIES[0];
let activeDebtTab='owed',activeCat='all';
let pnlChartInst=null,anCatChart=null,anAssetChart=null,anMonthChart=null,anForecastChart=null;
let selectedAssetType='crypto',selectedDebtType='owed',selectedGoalIcon='target',selGoalColor='acc';
let selectedCoinId=null,selectedCoinName=null,selectedCoinImage=null;
let selectedCommodityId='gold',selectedCommodityUnit='gram';
let selectedStockSym=null,selectedStockName=null,selectedStockIsNepse=false,selectedPropertyType='house';
let selectedLiquidityType='savings';
let recurFreqValue='monthly',recurCatValue='crypto';
let editingRecurId=null,recurCoinId=null,recurCoinName=null,recurCoinImage=null,recurActiveVal=true;
let interestEnabled=false,intType='flat',intFreq='month',intCompound=false;
let currentPnlRange='30d',customFromDate=null,customToDate=null;
let assetQuery='',assetSort='value',debtQuery='',debtSort='amount',allocMode='cat',assetView='cards';
// LOAD/SAVE
let _storageWarned=false;
// DEVICE PREFERENCES
// Theme, hidden balances, haptics, motion, fonts and view choices belong to the device,
// not the account. They get their own key, written in any sign-in state; index.html reads
// it before CSS so first paint is right.
// TYPEFACE CHOICE
// Self-hosted, unicode-range scoped; a face downloads only once selected.
const FONT_CHOICES = [
  { id:'anek',     label:'Anek Latin',     stack:"'Anek Latin','Anek Fallback',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif", note:'Default, drawn with Devanagari in mind' },
  { id:'poppins',  label:'Poppins',        stack:"'Poppins',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",                    note:'Geometric' },
  { id:'inter',    label:'Inter',          stack:"'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",                      note:'Neutral, very legible' },
  { id:'plex',     label:'IBM Plex Sans',  stack:"'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",              note:'Warm, slightly technical' },
  { id:'grotesk',  label:'Space Grotesk',  stack:"'Space Grotesk',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",              note:'Distinctive, wide' },
  { id:'mono',     label:'JetBrains Mono', stack:"'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace",                      note:'Monospaced, every digit aligns' },
  { id:'system',   label:'System',         stack:"system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif",       note:'Whatever your device uses' },
];
function fontStack(id){
  const f = FONT_CHOICES.find(x => x.id === id);
  return f ? f.stack : FONT_CHOICES[0].stack;
}
function applyFonts(){
  const root = document.documentElement;
  const site = typeof siteLook === 'object' ? siteLook : {};
  const textId = (state.settings && state.settings.fontText) || site.font || 'anek';
  const numId  = (state.settings && state.settings.fontNum)  || (state.settings && state.settings.fontText ? '' : site.numFont) || '';
  _cssVarCache={};
  root.style.setProperty('--font', fontStack(textId));
  nativeCall('setFont', textId);
  // Empty means "same as text", which is the default and needs no override.
  if (numId) root.style.setProperty('--font-num', fontStack(numId));
  else root.style.removeProperty('--font-num');
}
function setFontChoice(which, id){
  state.settings[which === 'num' ? 'fontNum' : 'fontText'] = id || null;
  saveState(); applyFonts(); invalidateCharts(); haptic('tap');
  renderFontOptions();
  // Chart.js bakes the font into its own canvas text, so rebuild after a change.
  requestAnimationFrame(() => requestAnimationFrame(() => { try { renderAll(); } catch (e) {} }));
}
const DEVICE_PREFS_KEY = 'paisafolio_device_prefs';
// Device-only prefs. `currency` is the display currency; `baseCurrency` (what stored
// numbers mean) stays synced.
const DEVICE_PREF_KEYS = ['theme', 'hideBalance', 'haptics', 'hapticStrength', 'reduceMotion', 'fontText', 'fontNum',
  'currency',
  'assetView', 'assetSort', 'activeCat', 'assetGroups', 'activeDebtTab', 'debtSort', 'goalSort'];
// Captured for the sync layer to re-apply after it replaces state.
function captureDevicePrefs(){
  const out={};
  DEVICE_PREF_KEYS.forEach(k=>{ if(state.settings[k]!==undefined) out[k]=state.settings[k]; });
  return out;
}
if(typeof window!=='undefined'){window.captureDevicePrefs=captureDevicePrefs;window.DEVICE_PREF_KEYS=DEVICE_PREF_KEYS;}
function saveDevicePrefs(){
  try {
    const out = {};
    DEVICE_PREF_KEYS.forEach(k => { if (state.settings[k] !== undefined) out[k] = state.settings[k]; });
    localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(out));
  } catch (e) { /* storage full or blocked, the in-memory setting still applies */ }
}
// Re-read view choices whenever state is replaced (boot reads the guest copy first).
function adoptViewPrefs(){
  const st=(state&&state.settings)||{};
  // Every formatter reads this; keep it in step with state.
  currentCurrency=CURRENCIES.find(c=>c.code===st.currency)||CURRENCIES[0];
  assetSort=st.assetSort||'value';
  assetView=st.assetView||'cards';
  activeCat=st.activeCat||'all';
  assetGroups=(st.assetGroups&&typeof st.assetGroups==='object')?st.assetGroups:null;
  activeDebtTab=st.activeDebtTab||'owed';
  debtSort=st.debtSort||'amount';
  goalSort=st.goalSort||'progress';
  selectedAssetType=st.lastAssetType||'crypto';
  selectedCommodityId=st.lastCommodityId||'gold';
  selectedCommodityUnit=st.lastCommodityUnit||'gram';
  selectedLiquidityType=st.lastLiquidityType||'savings';
  const cb=el('viewCardsBtn'),tb=el('viewTableBtn');
  if(cb)cb.classList.toggle('on',assetView==='cards');
  if(tb)tb.classList.toggle('on',assetView==='table');
  document.querySelectorAll('#catBar .cat-pill').forEach(p=>
    p.classList.toggle('active',p.dataset.cat===activeCat));
  const dO=el('dTabOwed'),dI=el('dTabIOwe');
  if(dO)dO.classList.toggle('active',activeDebtTab==='owed');
  if(dI)dI.classList.toggle('active',activeDebtTab==='iowe');
}
if(typeof window!=='undefined')window.adoptViewPrefs=adoptViewPrefs;
function loadDevicePrefs(){
  let prefs = null;
  try { const raw = localStorage.getItem(DEVICE_PREFS_KEY); if (raw) prefs = JSON.parse(raw); } catch (e) {}
  // No key yet (older install): adopt current values and save.
  if (!prefs || typeof prefs !== 'object') { saveDevicePrefs(); return; }
  DEVICE_PREF_KEYS.forEach(k => { if (prefs[k] !== undefined) state.settings[k] = prefs[k]; });
}
// Saves coalesce to the next idle moment; every page exit and any storage read flushes first.
let _saveTimer=null,_savePending=false;
const SAVE_DEBOUNCE_MS=250;
function saveState(){
  _stateRev++;
  _savePending=true;
  if(_saveTimer)return;
  _saveTimer=setTimeout(()=>{_saveTimer=null;flushSave();},SAVE_DEBOUNCE_MS);
  schedulePush();
}
// Price refreshes save locally every time but push at most every 10 minutes;
// they only move today's net worth, which the server job also records.
let _pricePushAt=0;
function savePriceState(){
  if(Date.now()-_pricePushAt>=600000){_pricePushAt=Date.now();saveState();return;}
  _savePending=true;
  if(!_saveTimer)_saveTimer=setTimeout(()=>{_saveTimer=null;flushSave();},SAVE_DEBOUNCE_MS);
}
// Write now, whatever is pending. Safe to call when nothing is.
function flushSave(){
  if(!_savePending)return;
  _savePending=false;
  if(_saveTimer){clearTimeout(_saveTimer);_saveTimer=null;}
  writeStateNow();
}
if(typeof window!=='undefined'){
  // pagehide covers the iOS back-forward cache, where unload never fires.
  window.addEventListener('pagehide',flushSave);
  window.addEventListener('beforeunload',flushSave);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushSave();});
}
function writeStateNow(){
  try {
    if(supabaseUser){
      // Signed in: write ONLY to per-user cloud cache; never touch paisafolio_local
      localStorage.setItem(cloudKey(supabaseUser.id),JSON.stringify({...state,syncBase:baseline}));
    } else {
      // Not signed in: write ONLY to local key; cloud keys are untouched
      localStorage.setItem(STORE_KEY,JSON.stringify(state));
    }
    saveDevicePrefs();
    _storageWarned=false;
  } catch(e) {
    // A failed save loses data on refresh; say so once.
    console.error('[storage] Save failed:',e);
    if(!_storageWarned){
      _storageWarned=true;
      const quota=e&&(e.name==='QuotaExceededError'||e.name==='NS_ERROR_DOM_QUOTA_REACHED'||e.code===22);
      try{
        toast(quota?'Storage full, changes are NOT being saved. Export a backup, then clear old data.'
                   :'Couldn\u2019t save to this device. In private browsing, changes are lost when you close the tab.','error');
      }catch(_){}
    }
  }
}
function loadState(){
  // Always load from the local key on startup, auth switching handled separately
  try{const s=localStorage.getItem(STORE_KEY);if(s)state={...state,...JSON.parse(s)};}catch(e){}
  state.settings=Object.assign({currency:'NPR',baseCurrency:'NPR',hideBalance:false,theme:'dark',haptics:true,hapticStrength:'medium',reduceMotion:false,onboarded:false,lastPage:'dash',lastAssetType:'crypto',lastCommodityId:'gold',lastCommodityUnit:'gram',lastLiquidityType:'savings',lastTxUnit:{},assetSort:'value',assetView:'cards',activeCat:'all',activeDebtTab:'owed',debtSort:'amount',goalSort:'progress',autoLockDelay:'5min'},state.settings||{});
  // Every list must be an array before anything iterates it.
  ['assets','debts','goals','recurs','transactions','pnlHistory'].forEach(k=>{
    if(!Array.isArray(state[k]))state[k]=[];
  });
  state.assets.forEach(a=>{if(a.category==='cash')a.category='liquidity';// Migrate old proxy coinImage URLs to direct URLs
    if(a.coinImage&&a.coinImage.startsWith('/api/coinimage?url=')){try{a.coinImage=decodeURIComponent(a.coinImage.replace('/api/coinimage?url=',''));}catch(e){}}
  });
  migrateDuplicateCommodityAssets();
  migrateTransactionAssetIds();
  migratePropertyTxQty();
  migrateDebtLedgers();
  state.transactions.forEach(t=>{if(t.coinImage&&t.coinImage.startsWith('/api/coinimage?url=')){try{t.coinImage=decodeURIComponent(t.coinImage.replace('/api/coinimage?url=',''));}catch(e){}}});
  if(!state.pnlHistory)state.pnlHistory=[];if(!state.transactions)state.transactions=[];
  state.goals.forEach(g=>{if((g.target>0)&&(g.saved||0)>=g.target)completedGoals.add(g.id);});
}
// Properties have no quantity; old entries recorded 1, which broke the ledger replay.
function migratePropertyTxQty(){
  const props=new Set((state.assets||[]).filter(a=>a.category==='property').map(a=>a.id));
  if(!props.size)return;
  (state.transactions||[]).forEach(t=>{
    if(t.transfer)return;
    if(!(props.has(t.assetId)||t.category==='property'))return;
    if(t.qty==null&&t.perUnit==null&&t.enteredQty==null)return;
    t.qty=null;t.perUnit=null;t.enteredQty=null;t.enteredUnit=null;
  });
}
// One-time: merge duplicate commodity holdings (same commodityId) into the oldest one's unit.
function migrateDuplicateCommodityAssets(){
  const byCommodity={};
  state.assets.forEach(a=>{if(a.category!=='commodity'||!a.commodityId)return;(byCommodity[a.commodityId]=byCommodity[a.commodityId]||[]).push(a);});
  Object.values(byCommodity).forEach(group=>{
    if(group.length<2)return;
    group.sort((a,b)=>new Date(a.date||0)-new Date(b.date||0));
    const keep=group[0],dupes=group.slice(1);
    dupes.forEach(dupe=>{
      const fromUnit=dupe.unit||keep.unit,toUnit=keep.unit||dupe.unit;
      const convQty=convertUnit(dupe.qty||0,fromUnit,toUnit);
      const convPerUnitCost=convQty?((dupe.buyPrice||0)*(dupe.qty||0))/convQty:dupe.buyPrice;
      const oldQty=keep.qty||0,oldCost=oldQty*(keep.buyPrice||0);
      const newQty=oldQty+convQty;
      keep.buyPrice=newQty>0?(oldCost+(convPerUnitCost||0)*convQty)/newQty:keep.buyPrice;
      keep.qty=newQty;
      if(dupe.currentPrice!=null&&keep.currentPrice==null)keep.currentPrice=dupe.currentPrice;
      state.assets=state.assets.filter(a=>a.id!==dupe.id);
    });
  });
}
// One-time: backfill assetId on transactions that were linked by name+category.
function migrateTransactionAssetIds(){
  let changed=false;
  (state.transactions||[]).forEach(t=>{
    if(t.assetId)return; // already linked
    const match=state.assets.find(a=>a.name===t.name&&a.category===t.category);
    if(match){t.assetId=match.id;changed=true;}
  });
  if(changed)saveState();
}
// Wording per asset kind: a bank buy is a deposit. Stored txType stays buy/sell.
function txTypeLabel(t){
  if(!t)return 'BUY';
  if(t.txType==='income'||t.incomeKind)return incomeKindLabel(t.incomeKind).toUpperCase();
  const isCash=t.category==='liquidity';
  if(t.transfer){
    if(!isCash)return t.txType==='buy'?'MONEY IN':'MONEY OUT';
    return t.txType==='buy'?'DEPOSIT':'WITHDRAW';
  }
  if(isCash)return t.txType==='sell'?'WITHDRAW':'DEPOSIT';
  return (t.txType||'buy').toUpperCase();
}
// All user-facing wording goes through these.
const TX_PAST={BUY:'Bought',SELL:'Sold',DEPOSIT:'Deposited into',WITHDRAW:'Withdrew from',
  'MONEY IN':'Money into','MONEY OUT':'Money out of'};
const TX_NOUN={BUY:'purchase',SELL:'sale',DEPOSIT:'deposit',WITHDRAW:'withdrawal',
  'MONEY IN':'transfer in','MONEY OUT':'transfer out'};
function titleWord(s){return s.charAt(0)+s.slice(1).toLowerCase();}
// 'Deposit', 'Withdraw', 'Buy', sentence case, for a label in a row.
function txTypeWord(t){return titleWord(txTypeLabel(t));}
// 'Bought Bitcoin', 'Deposited into Nabil Savings'.
function txTypePhrase(t){
  const lbl=txTypeLabel(t), name=txDisplayName(t);
  if(t&&(t.txType==='income'||t.incomeKind))return titleWord(lbl)+' from '+name;
  return (TX_PAST[lbl]||titleWord(lbl))+' '+name;
}
// 'purchase', 'deposit', for 'Bitcoin purchase deleted'.
function txTypeNoun(t){
  const lbl=txTypeLabel(t);
  if(t&&(t.txType==='income'||t.incomeKind))return lbl.toLowerCase();
  return TX_NOUN[lbl]||lbl.toLowerCase();
}
// Live asset name wins; the stored name is the fallback.
function txDisplayName(t){
  if(!t)return '';
  const a=t.assetId?(state.assets||[]).find(x=>x.id===t.assetId):null;
  return (a&&a.name)||t.name||'';
}
function txsForAsset(asset){
  if(!asset)return[];
  return (state.transactions||[]).filter(t=>t.assetId?t.assetId===asset.id:(t.name===asset.name&&t.category===asset.category));
}

// The in-app switch or the system's reduce-motion setting.
const _osReduce=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null;
function motionOff(){return !!(state.settings.reduceMotion||(typeof siteLook==='object'&&siteLook.motion==='off')||(_osReduce&&_osReduce.matches));}
// Cached per theme: reading computed style forces a style recalc.
let _cssVarCache={},_cssVarTheme=null;
function cssVar(n){
  const t=document.documentElement.dataset.theme;
  if(t!==_cssVarTheme){_cssVarCache={};_cssVarTheme=t;}
  if(!(n in _cssVarCache))_cssVarCache[n]=getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  return _cssVarCache[n];
}
// Darken or lighten a palette colour until it meets contrast on the current theme.
let _inkCache={};
function readableInk(hex,min){
  const m=/^#?([0-9a-fA-F]{6})$/.exec(String(hex||'').trim());
  if(!m)return hex||'currentColor';
  const light=resolveTheme(state.settings.theme)==='light';
  // Slightly above 4.5 for translucent grounds.
  const need=min||4.7;
  const key=(light?'L':'D')+m[1].toLowerCase()+need;
  if(_inkCache[key])return _inkCache[key];
  const lin=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};
  const lum=c=>0.2126*lin(c[0])+0.7152*lin(c[1])+0.0722*lin(c[2]);
  const bgL=light?1:lum([24,24,24]);
  const ratio=c=>{const a=Math.max(lum(c),bgL),b=Math.min(lum(c),bgL);return (a+0.05)/(b+0.05);};
  let out=[parseInt(m[1].slice(0,2),16),parseInt(m[1].slice(2,4),16),parseInt(m[1].slice(4,6),16)];
  let guard=0;
  while(ratio(out)<need&&guard++<40){
    out=out.map(v=>light?Math.max(0,Math.round(v*0.9)):Math.min(255,Math.round(v+(255-v)*0.12)));
  }
  const res='#'+out.map(v=>v.toString(16).padStart(2,'0')).join('');
  _inkCache[key]=res;
  return res;
}
function themeColors(){return{accent:cssVar('--accent'),red:cssVar('--red'),green:cssVar('--green'),text:cssVar('--text'),text2:cssVar('--text2'),text3:cssVar('--text3'),border:cssVar('--line2'),card:cssVar('--card')};}
function resolveTheme(t){if(t==='auto')return(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';return t;}
function applyTheme(t){
  const now=resolveTheme(t),dark=now==='dark';_inkCache={};
  document.documentElement.dataset.theme=now;
  const b=el('themeToggle');
  if(b){
    // The icon shows what a tap gives, and the label says it.
    b.innerHTML=dark?ICONS.sun:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.8 6.8 0 0 0 10 10z"/></svg>';
    const l=dark?'Switch to light':'Switch to dark';b.setAttribute('aria-label',l);b.title=l;
  }
  syncBarColor();
  ['Auto','Dark','Light'].forEach(n=>{const o=el('themeOpt'+n);if(o)o.classList.toggle('active',t===n.toLowerCase());});
}
function setTheme(t,from){
  state.settings.theme=t;state.settings.themePicked=true;saveState();haptic('tap');
  const paint=()=>{applyTheme(t);invalidateCharts();renderSettings();if(!document.hidden)renderAllNow();};
  const turns=resolveTheme(t)!==document.documentElement.dataset.theme;
  // The new theme opens as a circle from the button that asked for it.
  if(turns&&document.startViewTransition&&!motionOff()){
    const r=(from||el('themeToggle')).getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,R=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    document.startViewTransition(paint).ready.then(()=>document.documentElement.animate(
      {clipPath:[`circle(0 at ${x}px ${y}px)`,`circle(${R}px at ${x}px ${y}px)`]},
      {duration:520,easing:'cubic-bezier(.22,1,.36,1)',pseudoElement:'::view-transition-new(root)'})).catch(()=>{});
  }else paint();
  announce(t==='auto'?'Auto theme':t==='dark'?'Dark theme':'Light theme');
}
function toggleTheme(){setTheme(resolveTheme(state.settings.theme)==='dark'?'light':'dark');}
if(window.matchMedia){window.matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if(state.settings&&state.settings.theme==='auto')applyTheme('auto');});}
// Shared category colours for every report.
// Read from the tokens, so they follow the theme.
const CAT_COLORS={};
['crypto','stock','commodity','liquidity','property','other'].forEach(c=>Object.defineProperty(CAT_COLORS,c,{enumerable:true,get:()=>cssVar('--c-'+c)}));
const CAT_ORDER = ['crypto','stock','commodity','liquidity','property','other'];
