// EXPORT AND IMPORT
const EXPORT_CATS = [
  { key: 'assets', label: 'Assets', sub: 'Holdings, accounts and property' },
  { key: 'transactions', label: 'Entries', sub: 'Every buy, sale, deposit and withdrawal' },
  { key: 'spends', label: 'Spending', sub: 'Expenses and income' },
  { key: 'debts', label: 'Debts', sub: 'Money between you and other people' },
  { key: 'goals', label: 'Goals', sub: 'Targets and what is saved' },
  { key: 'recurs', label: 'Bills and recurring', sub: 'What repeats by itself' },
  { key: 'settings', label: 'Settings', sub: 'Habits, budgets, categories and choices' },
];
function exportData(){ openExportWizard(); }
function openExportWizard() {
  el('exportWizardBody').innerHTML = `<p class="sheet-note">One file with everything you tick. Open a line to choose single things. Import reads the file back, here or on another device.</p>
    <div id="exportPick"></div><button class="submit-btn" id="exportNextBtn" onclick="runExportWizard()">Save the file</button>`;
  openModal('exportWizardModal');
  pick.mode = '';
  pickStart(el('exportPick'), backupSnapshot(), () => {
    const n = pickTotal(), b = el('exportNextBtn'); b.disabled = !n; b.textContent = n ? 'Save ' + plural(n, 'item') : 'Nothing ticked';
  });
}
function runExportWizard() {
  const n = pickTotal(), payload = { ...pickedData(), exportedAt: new Date().toISOString(), appVersion: 'Paisafolio ' + BUILD_ID };
  saveFile('paisafolio-backup-' + todayStr() + '.json', JSON.stringify(payload, null, 2), 'application/json');
  closeModal('exportWizardModal');
  toast(plural(n, 'item') + ' saved to a file', 'success');
}
// Text that a spreadsheet would run as a formula gets a leading apostrophe; plain numbers stay numbers.
function csvEscape(v){if(v==null)return'';let s=String(v);
  if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s))s="'"+s;
  return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}
function exportTransactionsCSV(){
  const rate=getCurrRate(currentCurrency.code),cur=currentCurrency.code;
  const rows=[['Date','Asset','Category','Type','Quantity','Unit','Price Per Unit','Amount ('+cur+')','Realized P&L ('+cur+')']];
  (state.transactions||[]).slice().sort((a,b)=>new Date(a.date)-new Date(b.date)).forEach(t=>{
    rows.push([
      t.date?dayKey(parseDay(t.date)):'',
      txDisplayName(t),catLabel(t.category||''),txTypeLabel(t),
      t.enteredQty!=null?t.enteredQty:(t.qty!=null?t.qty:''),
      t.enteredUnit||'',
      t.perUnit!=null?(t.perUnit*rate).toFixed(4):'',
      t.amount!=null?(t.amount*rate).toFixed(2):'',
      t.realized!=null?(t.realized*rate).toFixed(2):''
    ]);
  });
  if(rows.length===1){toast('No transactions to export yet','error');return;}
  downloadCSV('paisafolio-transactions-'+todayStr()+'.csv',rows);
}
// Settings' Import Data row.
function importData(){ openImportWizard(); }
function openImportWizard(){
  _importPendingData = null;
  const inp = el('importFileInput'); if (inp) inp.value = '';
  renderImportWizardStep1();
  openModal('importWizardModal');
}
function renderImportWizardStep1() {
  el('importWizardBody').innerHTML = `<p class="sheet-note">Pick a file saved with Export or downloaded from Backups. You see what is in it before anything changes.</p>
    <button class="submit-btn" onclick="el('importFileInput').click()">Choose a file</button>`;
}
let _importPendingData = null;
// IMPORT VALIDATION
// Backups are untrusted: every field is type-checked and coerced.
const IMPORT_LIMITS = { assets:5000, spends:50000, debts:5000, goals:2000, recurs:2000, transactions:50000 };

// Ids end up in onclick="fn('${jsAttr(id)}')"; restrict the charset.
function safeId(v){
  const s = String(v == null ? '' : v).trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(s) ? s : null;
}
function safeStr(v, max = 200){
  if (v == null) return '';
  return String(v).replace(/[\u0000-\u001F\u007F]/g, '').slice(0, max);
}
function safeNum(v){
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
}
// Only real, parseable dates.
function safeDate(v){
  if (!v) return null;
  const s = String(v).slice(0, 40);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : s;
}

function sanitizeImportedItem(kind, raw){
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = safeId(raw.id) || uid();          // mint a fresh id rather than drop the row
  const out = { ...raw, id };

  // Strings that get rendered
  ['name','note','notes','ticker','person','institution','account','category','type','unit',
   'commodityId','coinId','propertyType','icon','color','freq','currency'].forEach(k=>{
    if (k in out) out[k] = safeStr(out[k], (k === 'notes' || k === 'note') ? 2000 : 200);
  });
  // coinImage is put into an <img src>. Only allow plain http(s) URLs.
  if (out.coinImage != null){
    const u = String(out.coinImage);
    out.coinImage = /^https?:\/\//i.test(u) ? u.slice(0, 500) : '';
  }
  // Numbers
  ['qty','buyPrice','currentPrice','value','amount','target','saved','interest','interestEarned','price'].forEach(k=>{
    if (k in out){ const n = safeNum(out[k]); if (n === null) delete out[k]; else out[k] = n; }
  });
  // Dates
  ['date','deadline','dueDate','lentDate','interestSince','nextRun','occurredAt'].forEach(k=>{
    if (k in out){ const d = safeDate(out[k]); if (d === null) delete out[k]; else out[k] = d; }
  });

  // Per-kind required shape
  if (kind === 'assets'){
    if (!out.category) out.category = 'other';
    if (out.category === 'cash') out.category = 'liquidity';
  }
  if (kind === 'debts'){
    // Anything outside the known set breaks the DB check constraint on push.
    if (out.type !== 'owed' && out.type !== 'iowe') out.type = 'owed';
    if (Array.isArray(out.payments)){
      out.payments = out.payments
        .filter(p => p && typeof p === 'object')
        .map(p => ({ ...p, id: safeId(p.id) || uid(), amount: safeNum(p.amount) ?? 0, date: safeDate(p.date) }))
        .slice(0, 1000);
    } else if ('payments' in out) out.payments = [];
    if (Array.isArray(out.lendHistory)){
      out.lendHistory = out.lendHistory
        .filter(h => h && typeof h === 'object')
        .map(h => ({ ...h, id: safeId(h.id) || uid(), amount: safeNum(h.amount) ?? 0, date: safeDate(h.date), note: safeStr(h.note, 500) }))
        .slice(0, 1000);
    } else if ('lendHistory' in out) out.lendHistory = [];
    // Who a debt is shared with is on the server, which adds it again by itself.
    delete out.shared;
  }
  if (kind === 'goals'){
    if (Array.isArray(out.linkedAssetIds)){
      out.linkedAssetIds = out.linkedAssetIds.map(safeId).filter(Boolean).slice(0, 200);
    }
  }
  if (kind === 'transactions'){
    if (out.assetId != null) out.assetId = safeId(out.assetId);
    if (out.linkId != null) out.linkId = safeId(out.linkId);
  }
  if (kind === 'spends'){
    // Only expense or income.
    out.kind = (out.kind === 'income') ? 'income' : 'expense';
    if (!out.category) out.category = 'other';
    out.amount = safeNum(out.amount) ?? 0;
    // These are ids rows are looked up by, not free text.
    ['account','linkId','recurId'].forEach(k=>{ if (out[k] != null) out[k] = safeId(out[k]); });
  }
  if (kind === 'recurs'){
    if (out.kind !== 'bill') out.kind = 'invest';
    if (out.account != null) out.account = safeId(out.account);
  }
  return out;
}

// Merge a list into a local one by id. Nothing local goes, unless `exact` asks for the list
// just as it was in the backup.
function mergeList(kind, localList, importedList, stats, {exact, trusted} = {}){
  if (!Array.isArray(importedList)) return localList;
  const here = new Map((localList || []).map(x => [x && x.id, x])), byId = exact ? new Map() : new Map(here);
  const opened = new Set(kind === 'transactions' && !exact ? (localList || []).filter(t => t && t.opening).map(t => t.assetId) : []);
  let count = 0;
  for (const raw of importedList){
    if (count++ >= (IMPORT_LIMITS[kind] || 5000)) break;
    const item = trusted ? raw : sanitizeImportedItem(kind, raw);
    if (!item){ stats.skipped++; continue; }
    const was = here.get(item.id);
    // A shared debt is what two people agreed on; a file does not change it. A holding
    // keeps its one opening balance.
    if (!exact && ((kind === 'debts' && was && was.shared) || (!was && item.opening && opened.has(item.assetId)))) { stats.skipped++; continue; }
    byId.set(item.id, was && !trusted ? { ...was, ...item } : item);
    stats[was ? 'updated' : 'added']++;
  }
  return [...byId.values()];
}
// A file in another main currency: its amounts are turned into this account's, or an empty
// account takes over the file's currency. A list not in the file is left alone.
function matchBaseCurrency(data){
  const from = data.baseCurrency, empty = !KIND_NAMES.some(k => (state[k] || []).length);
  if (!from || from === baseCode() || !CURRENCIES.some(c => c.code === from)) return data;
  if (empty) { state.settings.baseCurrency = from; return data; }
  const rate = basePerUnit(from); if (!(rate > 0)) throw new Error('No exchange rate for ' + from + ' right now. Try again when you are online.');
  const copy = JSON.parse(JSON.stringify(data)), mine = state;
  try { state = { ...copy, settings: copy.settings || {} }; convertStoredAmounts(rate); } finally { state = mine; }
  return copy;
}
// exact: the kinds that go back to precisely what the file holds.
function mergeImportedData(raw, {exact = new Set(), trusted} = {}){
  const stats = { added:0, updated:0, skipped:0 }, data = matchBaseCurrency(raw);
  const had = new Set((state.assets || []).map(a => a.id));
  ['assets','spends','debts','goals','recurs','transactions'].forEach(kind=>{
    state[kind] = mergeList(kind, state[kind] || [], data[kind], stats, {exact: exact.has(kind), trusted});
  });
  // A holding follows its entries: one that was here counts old and new ones together, a new
  // one gets an opening balance for what the file's entries do not explain.
  if (!(exact.has('assets') && exact.has('transactions'))) {
    const touched = new Set([...(data.assets || []).map(a => a && a.id), ...(data.transactions || []).map(t => t && t.assetId)]);
    state.assets.filter(a => touched.has(a.id)).forEach(a => had.has(a.id) ? recalcAssetFromTransactions(a) : reconcileLedger(a));
  }

  // Merge by date, local wins.
  if (Array.isArray(data.pnlHistory)){
    const byDate = new Map();
    data.pnlHistory.forEach(p=>{
      const d = safeDate(p && p.date), n = safeNum(p && p.netWorth);
      if (d === null || n === null) return;
      const pt = { date:d, netWorth:n };
      // Keep per-holding values.
      const av = p && p.assets;
      if (av && typeof av === 'object' && !Array.isArray(av)){
        const clean = {};
        Object.keys(av).forEach(k=>{ const v = safeNum(av[k]); if (v !== null) clean[k] = v; });
        if (Object.keys(clean).length) pt.assets = clean;
      }
      const ld = safeNum(p && p.led);
      if (ld !== null) pt.led = ld;
      byDate.set(d, pt);
    });
    if (!exact.has('pnlHistory')) (state.pnlHistory || []).forEach(p=>{ if (p && p.date) byDate.set(p.date, p); });
    state.pnlHistory = [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-PNL_HIST_DAYS);
  }

  // Never import the lock or device display choices.
  if (data.settings && typeof data.settings === 'object'){
    const incoming = { ...data.settings };
    BK_DEVICE_ONLY.forEach(k=>{ delete incoming[k]; });
    // The main currency is settled above, and the username belongs to the account.
    delete incoming.baseCurrency; if (supabaseUser) delete incoming.username;
    if (Array.isArray(incoming.habits) && !exact.has('settings')) {
      const mine = state.settings.habits || [], ids = new Set(incoming.habits.map(h => h && h.id)), log = { ...state.settings.habitLog };
      incoming.habits = [...mine.filter(h => !ids.has(h.id)), ...incoming.habits.filter(h => h && safeId(h.id))];
      Object.entries(incoming.habitLog || {}).forEach(([id, days]) => { if (days && typeof days === 'object') log[id] = { ...log[id], ...days }; });
      incoming.habitLog = log;
    }
    // Keep only values shaped like ours: same type, short strings, code-like currencies.
    if (!trusted) Object.keys(incoming).forEach(k=>{
      const v = incoming[k], cur = state.settings[k];
      if (cur !== undefined && cur !== null && typeof v !== typeof cur) delete incoming[k];
      else if (typeof v === 'string' && v.length > 64) delete incoming[k];
      else if (k === 'currency' && !/^[A-Za-z0-9]{2,8}$/.test(String(v))) delete incoming[k];
    });
    state.settings = { ...state.settings, ...incoming, onboarded:true };
  }
  state.lastUpdated = new Date().toISOString();
  return stats;
}

function doImport(e){
  const file = e.target.files[0]; if (!file) return;
  // Anything this big would freeze the tab.
  if (file.size > 25 * 1024 * 1024){
    toast('That file is too large to be a Paisafolio backup', 'error');
    e.target.value = ''; return;
  }
  const r = new FileReader();
  r.onerror = () => toast('Couldn\u2019t read that file', 'error');
  r.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        toast('That file isn\u2019t a Paisafolio backup', 'error'); return;
      }
      // Lists must really be arrays.
      const lists = ['assets','spends','debts','goals','recurs','transactions'];
      for (const k of lists){
        if (k in data && !Array.isArray(data[k])){
          toast(`Backup is malformed: "${k}" should be a list`, 'error'); return;
        }
      }
      if (!lists.some(k => Array.isArray(data[k]) && data[k].length) && !(data.settings && typeof data.settings === 'object')) {
        toast('Nothing to import, this backup is empty', 'error'); return;
      }
      _importPendingData = data;
      // Broken rows are left out before they are listed.
      lists.forEach(k => { if (data[k]) data[k] = data[k].filter(x => x && typeof x === 'object' && !Array.isArray(x)).map(x => x.id == null ? { ...x, id: uid() } : x); });
      renderImportPreview(data, file.name);
    } catch (err) { toast('Failed to read file', 'error'); }
  };
  r.readAsText(file);
  e.target.value = '';
}
function renderImportPreview(data, filename) {
  el('importWizardBody').innerHTML = `<p class="sheet-note"><b>${esc(filename)}</b>${data.exportedAt ? '<br>Saved ' + esc(formatDate(data.exportedAt)) : ''}. Open a line to choose single things.</p>
    <div id="importPick"></div>
    <p class="sheet-note">These are added to what is here now. Something that is in both is replaced by the one in the file. Nothing is deleted.</p>
    <div class="btn-pair"><button class="ghost-btn" onclick="el('importFileInput').click()">Another file</button><button class="submit-btn" id="importGoBtn" onclick="runImportWizard()">Add</button></div>`;
  pick.mode = '';
  pickStart(el('importPick'), data, () => { const n = pickTotal(), b = el('importGoBtn'); b.disabled = !n; b.textContent = n ? 'Add ' + plural(n, 'item') : 'Nothing ticked'; });
}
function runImportWizard() {
  if (!_importPendingData) return;
  let m;
  try { m = mergeImportedData(pickedData()); } catch (e) { toast(e.message, 'error'); return; }
  _importPendingData = null;
  state.settings = Object.assign({currency:'NPR',hideBalance:false,theme:'dark',haptics:true,hapticStrength:'medium',reduceMotion:false,onboarded:true}, state.settings || {});
  saveState();adoptViewPrefs();
  applyTheme(state.settings.theme);updateCurrLabels();invalidateCharts();renderAll();renderSettings();
  closeModal('importWizardModal');haptic('success');
  toast([plural(m.added, 'item') + ' added', m.updated && m.updated + ' updated', m.skipped && m.skipped + ' could not be read'].filter(Boolean).join(', '), 'success');
}
async function clearAllData(){if(!await askConfirm({title:'Delete everything?',message:'Every asset, entry, expense, debt, goal, bill and habit '+(supabaseUser?'in your account goes, on all your devices':'on this device goes')+'. Export a file first if you might want any of it back.',confirmText:'Delete everything'}))return;
  // Keep device prefs and base currency; spends must be an array.
  const keep={theme:state.settings.theme,haptics:state.settings.haptics,hapticStrength:state.settings.hapticStrength,reduceMotion:state.settings.reduceMotion,baseCurrency:baseCode(),onboarded:true};state={assets:[],debts:[],goals:[],recurs:[],transactions:[],spends:[],settings:Object.assign({currency:'NPR',hideBalance:false},keep),lastUpdated:null,pnlHistory:[]};completedGoals=new Set();saveState();renderAll();renderSettings();haptic('tap');
  if(supabaseUser)pushToCloud(true);
  toast('All data cleared');}
