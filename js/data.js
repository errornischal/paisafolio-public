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
let exportSelected = {};
function exportData(){ openExportWizard(); }
function openExportWizard() {
  exportSelected = {}; EXPORT_CATS.forEach(c => exportSelected[c.key] = true);
  renderExportWizardStep1();
  openModal('exportWizardModal');
}
function exportCount(key) {
  if (key === 'settings') return 1;
  return (state[key] || []).length;
}
function renderExportWizardStep1() {
  el('exportWizardBody').innerHTML = `<p class="sheet-note">One file with everything you tick. Keep it somewhere safe: Import reads it back, here or on another device.</p>
    <div class="panel">${EXPORT_CATS.map(c => `<label class="s-item"><span class="s-item-info"><span class="s-item-name">${c.label}</span><span class="s-item-sub">${c.sub}</span></span>${c.key==='settings'?'':`<span class="s-item-value num">${exportCount(c.key)}</span>`}<input type="checkbox" class="tick" ${exportSelected[c.key]?'checked':''} onchange="exportSelected['${c.key}']=this.checked;el('exportNextBtn').disabled=!Object.values(exportSelected).some(Boolean)"/></label>`).join('')}</div>
    <button class="submit-btn" id="exportNextBtn" onclick="runExportWizard()">Save the file</button>`;
}
function runExportWizard() {
  const chosen = EXPORT_CATS.filter(c => exportSelected[c.key]), payload = {};
  chosen.forEach(c => { payload[c.key] = backupPart(c.key); });
  if (payload.assets) payload.pnlHistory = backupPart('pnlHistory');
  payload.exportedAt = new Date().toISOString();
  payload.appVersion = 'Paisafolio ' + BUILD_ID;
  saveFile('paisafolio-backup-' + todayStr() + '.json', JSON.stringify(payload, null, 2), 'application/json');
  closeModal('exportWizardModal');
  toast(plural(chosen.reduce((n, c) => n + (c.key === 'settings' ? 0 : exportCount(c.key)), 0), 'item') + ' saved to a file', 'success');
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

// Merge an imported list into a local list by id. Never removes a local item.
function mergeList(kind, localList, importedList, stats){
  if (!Array.isArray(importedList)) return localList;
  const byId = new Map((localList || []).map(x => [x && x.id, x]));
  let count = 0;
  for (const raw of importedList){
    if (count++ >= (IMPORT_LIMITS[kind] || 5000)) break;
    const item = sanitizeImportedItem(kind, raw);
    if (!item){ stats.skipped++; continue; }
    if (byId.has(item.id)){
      // Same id already here, treat the file as newer and update in place.
      byId.set(item.id, { ...byId.get(item.id), ...item });
      stats.updated++;
    } else {
      byId.set(item.id, item);
      stats.added++;
    }
  }
  return [...byId.values()];
}

function mergeImportedData(data){
  const stats = { added:0, updated:0, skipped:0 };
  ['assets','spends','debts','goals','recurs','transactions'].forEach(kind=>{
    state[kind] = mergeList(kind, state[kind] || [], data[kind], stats);
  });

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
    (state.pnlHistory || []).forEach(p=>{ if (p && p.date) byDate.set(p.date, p); });
    state.pnlHistory = [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-365);
  }

  // Never import the lock or device display choices.
  if (data.settings && typeof data.settings === 'object'){
    const incoming = { ...data.settings };
    BK_DEVICE_ONLY.forEach(k=>{ delete incoming[k]; });
    // Keep only values shaped like ours: same type, short strings, code-like currencies.
    Object.keys(incoming).forEach(k=>{
      const v = incoming[k], cur = state.settings[k];
      if (cur !== undefined && cur !== null && typeof v !== typeof cur) delete incoming[k];
      else if (typeof v === 'string' && v.length > 64) delete incoming[k];
      else if ((k === 'currency' || k === 'baseCurrency') && !/^[A-Za-z0-9]{2,8}$/.test(String(v))) delete incoming[k];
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
      if (!lists.some(k => Array.isArray(data[k]) && data[k].length)) {
        toast('Nothing to import, this backup is empty', 'error'); return;
      }
      _importPendingData = data;
      renderImportPreview(data, file.name);
    } catch (err) { toast('Failed to read file', 'error'); }
  };
  r.readAsText(file);
  e.target.value = '';
}
function renderImportPreview(data, filename) {
  const rows = EXPORT_CATS.filter(c => c.key !== 'settings' && (data[c.key] || []).length);
  el('importWizardBody').innerHTML = `<p class="sheet-note"><b>${esc(filename)}</b>${data.exportedAt ? '<br>Saved ' + esc(formatDate(data.exportedAt)) : ''}</p>
    <div class="panel">${rows.map(c => `<div class="s-item s-item-static"><span class="s-item-info"><span class="s-item-name">${c.label}</span></span><span class="s-item-value num">${data[c.key].length}</span></div>`).join('')}</div>
    <p class="sheet-note">These are added to what is here now. An item that is in both is replaced by the one in the file. Nothing is deleted.</p>
    <div class="btn-pair"><button class="ghost-btn" onclick="el('importFileInput').click()">Another file</button><button class="submit-btn" onclick="runImportWizard()">Add to this device</button></div>`;
}
function runImportWizard() {
  if (!_importPendingData) return;
  const m = mergeImportedData(_importPendingData);_importPendingData = null;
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
