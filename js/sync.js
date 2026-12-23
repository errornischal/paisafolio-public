// SYNC CONFIRM MODAL
// One dialog for every local-vs-cloud decision; resolves with the chosen string or 'cancel'.
let _syncConfirmResolve = null;
function syncConfirmRespond(choice) {
  const r = _syncConfirmResolve; _syncConfirmResolve = null;
  closeModal('syncConfirmModal');
  if (r) r(choice);
}
function openSyncConfirm(kind, resolve) {
  _syncConfirmResolve = resolve;
  const titleEl = el('syncConfirmTitle'), bodyEl = el('syncConfirmBody'), actEl = el('syncConfirmActions');
  flushSave();
  const localRaw = (() => { try { const s = localStorage.getItem(STORE_KEY); return s ? JSON.parse(s) : null; } catch(e){ return null; } })();
  const count = d => d ? [['assets','asset'],['transactions','entry','entries'],['spends','spend'],['debts','debt'],['goals','goal'],['recurs','bill']]
    .filter(([k]) => d[k] && d[k].length).map(([k, one, many]) => plural(d[k].length, one, many)).join(', ') || 'nothing' : 'nothing';
  const ask = kind === 'import-to-empty-cloud'
    ? ['Bring your records along?', `This account is empty. This device has <b>${esc(count(localRaw))}</b>. Copy them into the account? They also stay on this device, apart from the account.`, 'import', 'Copy into my account', 'Start empty']
    : ['Keep a copy on this device?', `Your account has <b>${esc(count(state))}</b>. A copy on this device stays there after you sign out.`, 'copy', 'Keep a copy', 'Not now'];
  titleEl.textContent = ask[0];
  bodyEl.innerHTML = `<p class="sheet-note">${ask[1]}</p>`;
  actEl.innerHTML = `<button class="submit-btn" onclick="syncConfirmRespond('${ask[2]}')">${ask[3]}</button><button class="ghost-btn" onclick="syncConfirmRespond('cancel')">${ask[4]}</button>`;
  openModal('syncConfirmModal');
}

// THE SYNC SHEET
function manualSyncFromCenter() {
  const btn = el('syncCenterSyncBtn');
  if (btn) btn.classList.add('ico-spin');
  manualSync().finally(() => { if (btn) btn.classList.remove('ico-spin'); renderSyncCenter(); });
}
// Counts things the user changed, not rows written. The badge markup lives in cloudsync.js.
function pendingBadge(){return window.PENDING_BADGE||'';}
function pendingChangeCount(){
  if(typeof pendingSyncIds!=='object'||!pendingSyncIds)return 0;
  let n=0,folded=0;
  Object.keys(pendingSyncIds).forEach(k=>{n+=pendingSyncIds[k].size;});
  (pendingSyncIds.transactions?[...pendingSyncIds.transactions]:[]).forEach(id=>{
    const t=(state.transactions||[]).find(x=>x.id===id);
    if(t&&t.assetId&&pendingSyncIds.assets&&pendingSyncIds.assets.has(t.assetId))folded++;
  });
  return Math.max(0,n-folded);
}
const SYNC_KINDS = { assets: 'Assets', debts: 'Debts', goals: 'Goals', recurs: 'Bills and recurring', spends: 'Spending', transactions: 'Entries' };
function renderSyncCenter() {
  const body = el('syncCenterBody'), line = el('syncCenterStatusLine');
  const waiting = pendingSyncCount(), n = pendingChangeCount(), bad = syncStatus === 'error';
  line.className = 'sync-state ' + (bad ? 'red' : waiting ? 'amber' : 'green');
  line.innerHTML = `<b>${bad ? 'The last sync failed' : syncStatus === 'syncing' ? 'Syncing' : waiting ? plural(n, 'change') + ' waiting' : 'Everything is saved'}</b><span>${esc(bad ? lastSyncError || 'Check your connection and try again.'
    : waiting ? (navigator.onLine ? 'Going up in a moment.' : 'Goes up when you are online again. It is safe on this device.') : 'This device and your account match.')}</span>`;
  // An entry whose holding is also waiting is counted with it.
  const withAsset = id => { const t = (state.transactions || []).find(x => x.id === id); return t && t.assetId && pendingSyncIds.assets && pendingSyncIds.assets.has(t.assetId); };
  const nameOf = (kind, id) => { const x = (state[kind] || []).find(i => i.id === id); return x ? x.name || x.note || SYNC_KINDS[kind] : 'Something deleted'; };
  const groups = Object.keys(SYNC_KINDS).map(k => [k, [...(pendingSyncIds[k] || [])].filter(id => k !== 'transactions' || !withAsset(id))]).filter(g => g[1].length);
  const at = state.cronSeenAt ? Date.parse(state.cronSeenAt) : NaN;
  body.innerHTML = (groups.length ? `<h3 class="sheet-section-lbl">Waiting</h3><div class="panel">${groups.map(([k, ids]) => `<div class="s-item s-item-static"><span class="s-item-info"><span class="s-item-name">${SYNC_KINDS[k]}</span><span class="s-item-sub">${esc(ids.slice(0, 4).map(id => nameOf(k, id)).join(', '))}${ids.length > 4 ? ' and ' + (ids.length - 4) + ' more' : ''}</span></span><span class="s-item-value num">${ids.length}</span></div>`).join('')}</div>` : '')
    + (Number.isFinite(at) ? `<p class="sheet-note">${Date.now() - at < 216e5 ? 'Your net worth is also noted every two hours while the app is closed. Last time' : 'Your net worth was last noted while the app was closed'} ${esc(relTime(at))}.</p>` : '');
}
