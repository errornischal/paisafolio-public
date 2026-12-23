// THE LEDGER
// Every buy, sale, deposit and payment: the list of all of them, the ones behind one
// holding, the replay that turns them into a quantity and a cost, and the edit form.
let ledgerFilter='all';
const LEDGER_KINDS=[['all','All'],['buy','Buys'],['sell','Sales'],['income','Income'],['crypto','Crypto'],['stock','Stocks'],['commodity','Commodity'],['liquidity','Liquidity'],['property','Property'],['other','Other']];
const ledgerHas=(t,f)=>f==='all'||t.txType===f||t.category===f;
const newestFirst=txs=>txs.slice().reverse().sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
function openLedger(){ledgerFilter='all';el('ledgerSearch').value='';renderLedger();openModal('ledgerModal');}
function setLedgerFilter(f){ledgerFilter=f;haptic('tap');renderLedger();el('ledgerList').closest('.modal-body').scrollTop=0;}
function renderLedger(){
  const all=state.transactions||[],q=el('ledgerSearch').value.trim().toLowerCase();
  setHtml(el('ledgerFilterRow'),LEDGER_KINDS.filter(([f])=>f===ledgerFilter||all.some(t=>ledgerHas(t,f))).map(([f,label])=>`<button class="pnl-scope${f===ledgerFilter?' on':''}" aria-pressed="${f===ledgerFilter}" onclick="setLedgerFilter('${f}')">${label}</button>`).join(''));
  const txs=newestFirst(all.filter(t=>ledgerHas(t,ledgerFilter)&&(!q||(txDisplayName(t)+' '+(t.notes||'')).toLowerCase().includes(q))));
  el('ledgerSummary').innerHTML=txs.length?ledgerFigures(txs):'';
  let day='',html='';
  txs.forEach(t=>{
    const d=formatDate(t.date);
    if(d!==day){html+=(day?'</section>':'')+`<section class="day"><h3>${esc(d||'No date')}</h3>`;day=d;}
    html+=ledgerRow(t);
  });
  el('ledgerList').innerHTML=html?html+'</section>':`<div class="empty-state"><p>${all.length?'No entry matches. Try another word or type.':'Buys, sales and deposits are listed here once you record one.'}</p></div>`;
  bindScrollHints(el('ledgerModal'));
}
// Deposits are not trades, so they are totalled apart; a trade's own cash legs are not totalled at all.
function ledgerFigures(txs){
  const real=txs.filter(t=>!t.transfer),of=(type,cash)=>real.filter(t=>t.txType===type&&(t.category==='liquidity')===cash);
  const sum=l=>l.reduce((s,t)=>s+num(t.amount),0),out=[[String(txs.length),txs.length===1?'entry':'entries']];
  const add=(l,one)=>{if(l.length)out.push([fmt(sum(l)),plural(l.length,one)]);};
  const sales=of('sell',false),made=sales.reduce((s,t)=>s+num(t.realized),0);
  add(of('buy',false),'purchase');add(sales,'sale');
  if(sales.length)out.push([signed(made),'made on sales',made>0?'green':made<0?'red':'']);
  add(of('buy',true),'deposit');add(of('sell',true),'withdrawal');add(real.filter(t=>t.txType==='income'),'payment');
  return out.map(([v,l,c])=>`<div><b class="num${c?' '+c:''}">${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
}
// A buy takes money from you, a sale brings it back; an account reads the other way round.
function moneyIn(t){return t.transfer||t.category==='liquidity'?t.txType!=='sell':t.txType!=='buy';}
function entryQty(t,a){
  if(t.category==='liquidity'||t.category==='property'||assetNoQty(a))return '';
  const q=t.enteredQty!=null?t.enteredQty:t.qty;if(q==null)return '';
  const unit=t.enteredUnit||(a?a.unit||a.ticker:t.unit)||'';
  return fmtQty(q,a)+(unit?' '+unit:'');
}
// 'Bought 0.015 BTC', 'Deposit', 'Dividend'.
function entryTitle(t,a){
  if(t.opening)return 'Opening balance';
  const q=entryQty(t,a),cash=t.category==='liquidity';
  if(UNIT_INCOME.has(t.incomeKind))return txTypeWord(t)+' '+q;
  if(cash||t.transfer||(t.txType!=='buy'&&t.txType!=='sell'))return txTypeWord(t);
  return (t.txType==='sell'?'Sold':'Bought')+(q?' '+q:'');
}
function entryAmount(t,plain){
  if(UNIT_INCOME.has(t.incomeKind))return 'Free';
  return plain?fmt(t.amount):signed(num(t.amount)*(moneyIn(t)?1:-1));
}
function ledgerRow(t){
  const a=(state.assets||[]).find(x=>x.id===t.assetId),sold=t.txType==='sell'&&!t.transfer&&t.category!=='liquidity';
  return `<button type="button" class="entry${t.transfer?' leg':''}" onclick="openEditTx('${jsAttr(t.id)}')">${assetIcon(a||t)}`
    +`<span class="entry-main"><b>${esc(txDisplayName(t))}</b><span>${esc(entryTitle(t,a))}</span>${t.notes&&!t.opening?`<span class="entry-note">${esc(t.notes)}</span>`:''}</span>`
    +`<span class="entry-side"><b class="num${moneyIn(t)&&!t.transfer&&num(t.amount)?' green':''}">${esc(entryAmount(t))}</b>${sold?gainHtml(t.realized==null?null:num(t.realized)):''}</span></button>`;
}

// THE ENTRIES OF ONE HOLDING
const TX_ROWS_CAP=100;let _txShowAllFor=null;
function showAllTxRows(id){_txShowAllFor=id;openAssetDetail(id);}
function entryTotals(txs){
  const s={paid:0,bought:0,got:0,sold:0,made:0,income:0,sales:0};
  txs.forEach(t=>{
    const q=t.qty||0,v=num(t.amount);
    if(t.txType==='income')s.income+=v;
    else if(t.txType==='sell'){s.got+=v;s.sold+=q;s.sales++;s.made+=num(t.realized);}
    else{s.paid+=v;s.bought+=q;}
  });
  return s;
}
// What was left after each entry (newest first), worked back from what is held now.
// Null when the ledger does not explain it: interest added on the way, or a balance typed over.
function heldAfter(txs,a){
  const cash=assetIsCash(a);
  if(cash?num(a.interestEarned)>0:assetNoQty(a)||a.qty==null)return null;
  let left=num(cash?a.value:a.qty);const tiny=1e-6*Math.max(1,left),out=[];
  for(const t of txs){out.push(left);left-=cash?cashEffect(t):t.txType==='income'?0:(t.txType==='sell'?-1:1)*txQtyInBase(t,a);if(left<-tiny)return null;}
  return out;
}
function entriesHtml(txs,a){
  const cap=_txShowAllFor===a.id?Infinity:TX_ROWS_CAP,left=heldAfter(txs,a);
  return txs.slice(0,cap).map((t,i)=>entryRow(t,a,left&&left[i])).join('')
    +(txs.length>cap?`<button class="entry-more" onclick="showAllTxRows('${jsAttr(a.id)}')">Show all ${txs.length.toLocaleString('en')}</button>`:'');
}
function entryRow(t,a,left){
  const cash=assetIsCash(a),sell=t.txType==='sell',qty=entryQty(t,a),n=num(t.enteredQty!=null?t.enteredQty:t.qty);
  const free=UNIT_INCOME.has(t.incomeKind),unit=t.enteredUnit||a.unit;
  const trade=t.txType==='buy'||sell,each=qty&&n&&!free&&trade?' · '+fmt(num(t.amount)/n)+(unit?' a '+unit:' each'):'';
  const basis=sell&&!cash&&t.realized!=null&&t.qty?', bought at '+fmt((num(t.amount)-t.realized)/t.qty):'';
  return `<button type="button" class="entry${t.transfer?' leg':''}" onclick="openEditTx('${jsAttr(t.id)}')"><span class="entry-ico">${lineIcon(!trade||free?'coin':sell?'out':'in',18)}</span>`
    +`<span class="entry-main"><b>${esc(entryTitle(t,a))}</b><span>${esc(formatDate(t.date)+each)}</span>`
    +(sell&&!cash&&t.realized!=null?`<span>${gainHtml(num(t.realized))||'No gain'}${esc(basis)}</span>`:'')
    +(t.notes&&!t.opening?`<span class="entry-note">${esc(t.notes)}</span>`:'')+'</span>'
    +`<span class="entry-side"><b class="num${cash&&!sell?' green':''}">${esc(entryAmount(t,!cash))}</b>${left==null?'':`<span>${esc(cash?'Balance '+fmt(left):fmtQty(left,a)+' held')}</span>`}</span></button>`;
}

// REPLAY
// Recompute an asset's qty/buyPrice from its transactions. Quantities are read from
// enteredQty/enteredUnit so changing the holding's unit cannot rescale history.
// Bank accounts and property have no quantity: amounts only.
function assetNoQty(a){return !!(a&&(a.category==='liquidity'||a.category==='property'));}
// Cash specifically: deposit/withdraw wording and colours.
function assetIsCash(a){return !!(a&&a.category==='liquidity');}
function txQtyInBase(t,asset){
  const u=asset&&asset.unit;
  if(u&&t.enteredUnit&&t.enteredQty!=null){
    if(t.enteredUnit===u)return t.enteredQty;
    const c=convertUnit(t.enteredQty,t.enteredUnit,u);
    if(c!=null&&isFinite(c))return c;
  }
  return t.qty||0;
}
// `opts.emptied`: the last transaction was just deleted, so zero is correct (unlike a
// holding that never had any).
function ledgerTxs(asset){
  return txsForAsset(asset).map((t,i)=>({t,i})).sort((a,b)=>(new Date(a.t.date)-new Date(b.t.date))||(a.i-b.i)).map(x=>x.t);
}
// Average-cost replay of a holding's ledger. `open` is an optional lot placed first.
function replayLedger(asset,txs,open){
  let qty=open?open.qty:0,avg=open&&open.qty>0?open.cost/open.qty:0;
  const realized=[];
  txs.forEach(t=>{
    if(t.txType==='income')return;
    const q=txQtyInBase(t,asset);
    if(t.txType==='sell'){
      realized.push([t,(t.amount||0)-avg*q]);
      qty=Math.max(0,qty-q);
    }else{
      const newQty=qty+q;
      avg=newQty>0?((avg*qty)+(t.amount||0))/newQty:avg;
      qty=newQty;
    }
  });
  return {qty,avg,realized};
}
// A holding typed in by hand has no ledger behind it, so replaying the ledger alone
// would forget it. Before anything replays, record whatever the ledger does not explain
// as an opening entry dated before the first transaction.
function reconcileLedger(asset){
  if(!asset||asset.category==='liquidity')return;
  const txs=ledgerTxs(asset);
  const first=txs.length?new Date(new Date(txs[0].date).getTime()-1000).toISOString():null;
  const date=(asset.date&&(!first||new Date(asset.date)<new Date(first)))?asset.date:(first||asset.date||new Date().toISOString());
  const base={id:uid(),assetId:asset.id,name:asset.name,category:asset.category,icon:asset.icon,
    coinImage:asset.coinImage||null,txType:'buy',opening:true,notes:'Opening balance',date};
  if(!assetNoQty(asset)&&asset.qty!=null){
    const held=num(asset.qty);
    let net=0;
    txs.forEach(t=>{if(t.txType==='income')return;const q=txQtyInBase(t,asset);net+=t.txType==='sell'?-q:q;});
    const q0=held-net;
    if(!(q0>1e-9*Math.max(1,held)))return;
    // Final cost is linear in the opening lot's cost, so two replays pin it exactly.
    const r0=replayLedger(asset,txs,{qty:q0,cost:0}),r1=replayLedger(asset,txs,{qty:q0,cost:1});
    const c0=r0.avg*r0.qty,slope=r1.avg*r1.qty-c0;
    let cost=slope>1e-12?(held*num(asset.buyPrice)-c0)/slope:q0*num(asset.buyPrice);
    if(!(cost>=0))cost=q0*num(asset.buyPrice);
    q0&&state.transactions.push({...base,qty:+q0.toFixed(10),enteredQty:+q0.toFixed(10),enteredUnit:asset.unit||null,
      perUnit:cost/q0,amount:cost});
    return;
  }
  if(txs.some(t=>t.txType==='sell'))return;
  const held=num(asset.buyPrice)*assetUnits(asset);
  const paid=txs.reduce((sum,t)=>sum+(t.txType==='buy'?(t.amount||0):0),0);
  if(held-paid>0.005)state.transactions.push({...base,qty:null,enteredQty:null,enteredUnit:null,perUnit:null,amount:held-paid});
}
// `opts.emptied`: nothing but income is left because the caller just deleted the rest,
// so zero is correct (unlike a holding that never had any).
function recalcAssetFromTransactions(asset,opts){
  if(asset.category==='liquidity')return;
  const txs=ledgerTxs(asset);
  const anyQty=txs.some(t=>t.txType!=='income'&&txQtyInBase(t,asset)>0);
  if(!anyQty){
    if(!txs.some(t=>t.txType!=='income')){
      if(opts&&opts.emptied){
        if(asset.qty!=null)asset.qty=0;
        asset.buyPrice=0;
      }
      return;
    }
    // No quantity anywhere: cost is the money put in.
    let cost=0,was=0,sold=false;
    txs.forEach(t=>{
      if(t.txType==='income')return;
      if(t.txType==='sell'){t.realized=(t.amount||0)-cost;was=cost||was;cost=0;sold=true;}
      else{cost+=t.amount||0;sold=false;}
    });
    asset.buyPrice=sold?was:cost;
    // Held or sold, derived from the ledger so undoing a sale restores it.
    if(asset.category==='property'&&(sold||asset.qty!=null))asset.qty=sold?0:1;
    return;
  }
  const r=replayLedger(asset,txs);
  r.realized.forEach(([t,v])=>{t.realized=v;});
  // Round at the source: exports and sync see this value.
  asset.qty=+r.qty.toFixed(10);asset.buyPrice=r.avg;
}
// What an entry did to a bank or cash balance.
function cashEffect(t){return t.txType==='sell'?-(t.amount||0):t.txType==='income'?0:(t.amount||0);}

let editingTxId=null;
// Keep a trade's cash leg equal to the trade. Returns an error string if it cannot.
function resyncCashLegs(t,newTotalNPR){
  if(!t||!t.linkId)return null;
  const legs=(state.transactions||[]).filter(x=>x.linkId===t.linkId&&x.transfer);
  if(!legs.length)return null;
  const plan=[];
  for(const leg of legs){
    const acct=(state.assets||[]).find(x=>x.id===leg.assetId);
    if(!acct)continue;
    const out=leg.txType==='sell'; // money leaving that account
    if(isStablecoin(acct)){
      const per=getAssetCurrentPrice(acct)||leg.perUnit||0;
      if(!(per>0))return 'No price for '+(acct.ticker||acct.name)+' right now, so this cannot be corrected yet';
      const units=+(newTotalNPR/per).toFixed(8);
      if(out){
        const after=(acct.qty||0)-units+(leg.qty||0);
        if(after<-1e-9)return (acct.ticker||acct.name)+' does not hold enough for that';
      }
      plan.push({leg,acct,units,per});
    }else{
      if(out){
        const after=(acct.value||0)+(leg.amount||0)-newTotalNPR;
        if(after<-1e-9)return acct.name+' only has '+fmt((acct.value||0)+(leg.amount||0));
      }
      plan.push({leg,acct});
    }
  }
  const replay=[];
  plan.forEach(({acct,units})=>{if(units!==undefined)reconcileLedger(acct);});
  plan.forEach(({leg,acct,units,per})=>{
    const out=leg.txType==='sell';
    if(units!==undefined){
      leg.qty=units;leg.enteredQty=units;leg.perUnit=per;leg.amount=newTotalNPR;
      if(replay.indexOf(acct)<0)replay.push(acct);
    }else{
      creditInterest(acct);
      acct.value=(acct.value||0)+(out?1:-1)*(leg.amount||0);   // take the old movement back out
      acct.value=(acct.value||0)+(out?-1:1)*newTotalNPR;       // and put the corrected one in
      leg.amount=newTotalNPR;leg.perUnit=newTotalNPR;
    }
    leg.date=t.date;
  });
  replay.forEach(acct=>recalcAssetFromTransactions(acct));
  return null;
}
async function deleteEditTx(){
  const t=state.transactions.find(x=>x.id===editingTxId);if(!t)return;
  // A trade and the cash legs it moved are one event: deleting any part deletes all of it.
  const group=t.linkId?state.transactions.filter(x=>x.linkId===t.linkId):[t];
  const assetOf=x=>state.assets.find(a=>a.id===x.assetId)||state.assets.find(a=>a.name===x.name&&a.category===x.category);
  const main=group.find(x=>!x.transfer),mainAcct=main&&assetOf(main);
  const parts=[],overdrawn=[];
  if(t.transfer&&main)parts.push('This also deletes the '+txTypeNoun(main).toLowerCase()+' of '+txDisplayName(main)+' it belongs to.');
  if(mainAcct&&mainAcct.category!=='liquidity')parts.push(stripParens(mainAcct.name)+'’s quantity and average cost will be worked out again from the entries that are left.');
  group.forEach(x=>{
    const acct=assetOf(x);if(!acct)return;
    if(acct.category==='liquidity'){
      const after=(acct.value||0)-cashEffect(x);
      if(after<-1e-9)overdrawn.push(acct.name+' would go to '+fmt(after));
      else parts.push(acct.name+' goes back to '+fmt(after)+'.');
    }else if(x.transfer&&isStablecoin(acct)){
      const after=(acct.qty||0)-(x.txType==='buy'?1:-1)*(x.qty||0),sym=acct.ticker||acct.name;
      if(after<-1e-9)overdrawn.push(sym+' would go to '+(+after.toFixed(4))+' units');
      else parts.push(sym+' goes back to '+(+after.toFixed(4))+'.');
    }
  });
  if(overdrawn.length)parts.push(overdrawn.join(', ')+', because that money has already been spent.');
  const msg=parts.join(' ')||'This entry will be removed.';
  if(!await askConfirm({title:'Delete this entry?',message:msg,confirmText:'Delete'}))return;
  // Undoable: deleting a transaction rewrites the asset's cost basis.
  const label=(txDisplayName(t)?txDisplayName(t)+' ':'')+txTypeNoun(t)+' deleted';
  withUndo(label,['transactions','assets'],()=>{
    const holdings=new Set();
    group.forEach(x=>{const acct=assetOf(x);if(acct&&acct.category!=='liquidity')holdings.add(acct);});
    holdings.forEach(reconcileLedger);
    group.forEach(x=>{const acct=assetOf(x);if(acct&&acct.category==='liquidity'){creditInterest(acct);acct.value=(acct.value||0)-cashEffect(x);}});
    const ids=new Set(group.map(x=>x.id));
    state.transactions=state.transactions.filter(x=>!ids.has(x.id));
    holdings.forEach(acct=>recalcAssetFromTransactions(acct,{emptied:!txsForAsset(acct).some(x=>x.txType!=='income')}));
    trackPnLHistory();saveState();
  });
  closeModal('editTxModal');renderAll();haptic('tap');
}
async function deleteAllPickerTx(){
  const a=state.assets.find(x=>x.id===ctxAssetId);if(!a)return;
  const txs=txsForAsset(a);if(!txs.length){toast('There is nothing to delete');return;}
  if(!await askConfirm({title:'Delete all entries?',message:'All '+plural(txs.length,'entry','entries')+' for '+a.name+' will be removed. The holding stays, at zero.',confirmText:'Delete all'}))return;
  const ids=new Set(txs.map(t=>t.id));
  withUndo(plural(txs.length,'entry','entries')+' deleted',['transactions','assets'],()=>{
    state.transactions=(state.transactions||[]).filter(t=>!ids.has(t.id));
    recalcAssetFromTransactions(a,{emptied:!txsForAsset(a).some(x=>x.txType!=='income')});
    trackPnLHistory();saveState();
  });
  closeModal('assetEditPickerModal');renderAll();haptic('tap');
}
