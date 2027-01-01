// ENTRIES WITHOUT TYPING: a payment message, a statement file or a photo becomes entries to
// check. Reading happens on this device; only a photo goes to Folio.

// READING A MESSAGE
const PAY_SUM=/(?:\b(?:rs|npr|inr)\b\.?|रु\.?)\s*(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*(?:\.\d{1,2})?)\s*(?:\b(?:rs|npr)\b|रुपैयाँ)/gi;
const PAY_IN=/\b(received|credited|deposited|cash ?back|refund(?:ed)?|has sent you|sent you|loaded|added to your)\b/i;
const PAY_OUT=/\b(paid|debited|spent|sent|transferred|withdrawn|withdrawal|purchased?|payment|deducted|recharged?|top(?:ped)?[ -]?up|charged)\b/i;
// Codes, offers, requests and payments that did not happen.
const PAY_NOT=/\b(otp|verification code|one.time|requested|request(?:ing)? (?:for|money|payment)|due (?:on|date|amount)|is due|failed|unsuccessful|declined|cancell?ed|pending|offer|win|upto|up to|discount|cash ?back of up|limit)\b/i;
const OWN_MOVE=/\b(own account|self transfer|wallet load|load(?:ed)? wallet|load(?:ed)? (?:from|to) (?:bank|wallet|mobile banking)|bank transfer to self)\b/i;
const toNum=v=>{const n=parseFloat(String(v??'').replace(/[^\d.-]/g,''));return isFinite(n)?n:0;};
function payAmount(t){
  for(const m of t.matchAll(PAY_SUM)){
    // What is left in the account is not what was paid.
    if(/(bal(?:ance)?|available|remaining|avl|fee|charge|limit)\W{0,4}(?:is|of|:)?\W{0,3}$/i.test(t.slice(Math.max(0,m.index-24),m.index)))continue;
    const n=toNum(m[1]||m[2]);if(n>0)return n;
  }
  return 0;
}
// What a bank puts around a shop's name: FPAY,DARAZ or Payment to Daraz.
function shopName(s){
  const w=s.replace(/^((fpay|cips|ips|connect ?ips|nps|pos|ecom|qr|mob|mbl|fonepay|fund transfer|ft)[\s,:/|-]+)+/i,'').replace(/^(payment (?:to|for|at)|paid (?:to|for)|received from|sent to|transfer(?:red)? to|top ?up (?:for|of))\s+/i,'').split(/[,|]/)[0].trim();
  return /[a-z\u0900-\u097f]{2}/i.test(w)?w:s;
}
function payWho(t,kind){
  const tidy=s=>{
    s=s.replace(/^(your|the|a\/c|account|ac)\b\s*/i,'').split(/\s+(?:on|via|from|for|using|dated|date|ref|txn|tran\w*|is|has|was|with|at \d|and|available|avl|bal\w*|successful\w*|through|by|in your|to your)\b|[,;()\n]|\.(?:\s|$)|\s-\s|:/i)[0].trim();
    return /[a-z\u0900-\u097f]{2}/i.test(s)&&!/^[x*\d#\s-]+$/i.test(s)&&!/^(e?sewa|khalti|wallet|bank|account|you|rs|npr)$/i.test(s)?s.slice(0,48):'';
  };
  const mark=t.match(/\b(?:remarks?|rmks?|purpose|merchant|description|narration)\s*[:\-]\s*([^\n.;]{2,60})/i);
  if(mark){const w=shopName(mark[1]).split(/\s+(?:avl|available|bal\w*)\b/i)[0].trim();if(/[a-z]{2}/i.test(w))return w.slice(0,48);}
  for(const re of kind==='income'?[/\bfrom\s+([^\n]{2,70})/ig,/^([A-Z][\w .'-]{2,40}?)\s+(?:has )?sent you/g,/\bby\s+([^\n]{2,70})/ig]:[/\bto\s+([^\n]{2,70})/ig,/\bat\s+([^\n]{2,70})/ig,/\bfor\s+([^\n]{2,70})/ig,/\btowards\s+([^\n]{2,70})/ig])
    for(const m of t.matchAll(re)){const w=tidy(m[1]);if(w)return w;}
  return '';
}
// One message as an entry, or null when nothing was paid.
function readPayment(text,at){
  const t=String(text||'').replace(/[ \t]+/g,' ').trim();if(!t||t.length>1200||PAY_NOT.test(t))return null;
  const amount=payAmount(t),i=t.search(PAY_IN),o=t.search(PAY_OUT);
  if(!amount||i<0&&o<0)return null;
  const kind=i>=0&&(o<0||i<=o)?'income':'expense',d=t.match(/\b(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|\d{1,2}[ -][A-Za-z]{3,9}[ -,]+\d{4}|[A-Za-z]{3,9} \d{1,2},? \d{4})\b/);
  const day=d&&dayOf(d[1],'dmy');
  return {kind,amount,note:payWho(t,kind),date:day&&day<=todayStr()?day:at||todayStr(),account:accountIn(t),own:OWN_MOVE.test(t)};
}
// Several messages pasted together are split by blank lines, or by line when each has a sum.
function readMessages(text){
  const whole=String(text||'').trim(),lines=whole.split(/\n+/).filter(l=>l.trim()),sums=lines.filter(l=>payAmount(l)&&readPayment(l));
  const parts=sums.length>1?lines:whole.split(/\n\s*\n/);
  return parts.map(p=>readPayment(p)).filter(Boolean);
}
// The cash account a message or an app is about, by the first word of its name.
function accountIn(text){
  const t=String(text||'').toLowerCase();
  const a=cashAccounts().find(x=>{const w=x.name.toLowerCase().split(/\s+/)[0];return w.length>=3&&!['cash','wallet','bank','savings','my','the'].includes(w)&&t.includes(w);});
  return a?a.id:null;
}

// READING DATES. order says what 03/04/2026 means.
const MONTHS3='janfebmaraprmayjunjulaugsepoctnovdec';
function dayOf(v,order){
  if(typeof v==='number'||/^\d{5}(\.\d+)?$/.test(String(v).trim())){const n=+v;return n>30000&&n<70000?new Date(Math.round((n-25569)*864e5)).toISOString().slice(0,10):'';}   // a spreadsheet's day number
  const s=String(v||'').trim();let m,y,mo,d;
  if((m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)))[y,mo,d]=[+m[1],+m[2],+m[3]];
  else if((m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))){[d,mo,y]=[+m[1],+m[2],+m[3]];if(order==='mdy')[d,mo]=[mo,d];}
  else if((m=s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3})[A-Za-z]*[\s,-]+(\d{2,4})/)))[d,mo,y]=[+m[1],MONTHS3.indexOf(m[2].toLowerCase())/3+1,+m[3]];
  else if((m=s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{2,4})/)))[d,mo,y]=[+m[2],MONTHS3.indexOf(m[1].toLowerCase())/3+1,+m[3]];
  else return '';
  if(y<100)y+=2000;
  const t=new Date(Date.UTC(y,mo-1,d));
  return y>1990&&y<2060&&Number.isInteger(mo)&&t.getUTCMonth()===mo-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):'';
}

// READING A FILE into rows of cells
function csvRows(text){
  const head=text.slice(0,4000),sep=[',',';','\t','|'].map(c=>[c,head.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){if(c!=='"')cell+=c;else if(text[i+1]==='"'){cell+='"';i++;}else q=false;}
    else if(c==='"'&&!cell.trim())q=true;
    else if(c===sep){row.push(cell.trim());cell='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell.trim());cell='';if(row.some(Boolean))rows.push(row);row=[];}
    else cell+=c;
  }
  row.push(cell.trim());if(row.some(Boolean))rows.push(row);
  return rows;
}
function htmlRows(text){
  const d=new DOMParser().parseFromString(text,'text/html');
  return [...d.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.textContent.trim())).filter(r=>r.some(Boolean));
}
// An .xlsx file is a zip of XML: the shared words and the first sheet.
const UNZIP_MAX=40e6;
async function unzip(buf,want){
  const v=new DataView(buf),out={};let end=buf.byteLength-22;
  while(end>=0&&v.getUint32(end,true)!==0x06054b50)end--;
  if(end<0)throw new Error('That file is damaged');
  let p=v.getUint32(end+16,true);
  for(let n=v.getUint16(end+10,true);n>0;n--){
    const how=v.getUint16(p+10,true),size=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),name=new TextDecoder().decode(new Uint8Array(buf,p+46,nl)),at=v.getUint32(p+42,true);
    if(want.test(name)){
      if(v.getUint32(p+24,true)>UNZIP_MAX)throw new Error('That file is too large');
      const from=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true),part=new Blob([new Uint8Array(buf,from,size)]);
      out[name]=await new Response(how===8?part.stream().pipeThrough(new DecompressionStream('deflate-raw')):part).text();
    }
    p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  return out;
}
async function xlsxRows(buf){
  const files=await unzip(buf,/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/),xml=t=>new DOMParser().parseFromString(t||'<x/>','text/xml');
  const words=[...xml(files['xl/sharedStrings.xml']).getElementsByTagName('si')].map(s=>[...s.getElementsByTagName('t')].map(t=>t.textContent).join(''));
  const col=ref=>[...ref.replace(/\d/g,'')].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
  const sheets=Object.keys(files).filter(n=>n.includes('sheets/')).sort((a,b)=>toNum(a)-toNum(b)).map(n=>[...xml(files[n]).getElementsByTagName('row')].map(r=>{
    const out=[];
    [...r.getElementsByTagName('c')].forEach((c,i)=>{
      const v=c.getElementsByTagName('v')[0],t=c.getAttribute('t'),at=c.getAttribute('r')?col(c.getAttribute('r')):i;if(at>200)return;
      out[at]=t==='s'?words[+v?.textContent]||'':t==='inlineStr'?c.textContent:v?v.textContent:'';
    });
    return Array.from(out,x=>String(x??'').trim());
  }).filter(r=>r.some(Boolean)));
  return sheets.sort((a,b)=>b.length-a.length)[0]||[];
}
async function fileRows(file){
  const buf=await file.arrayBuffer(),b=new Uint8Array(buf,0,Math.min(8,buf.byteLength)),sig=String.fromCharCode(...b);
  if(sig.startsWith('%PDF'))throw new Error('PDF statements cannot be read. Download it as Excel or CSV, or send Folio a screenshot.');
  if(b[0]===0xd0&&b[1]===0xcf)throw new Error('That is an old Excel file. Open it and save it as .xlsx or CSV.');
  if(sig.startsWith('PK'))return xlsxRows(buf);
  const text=new TextDecoder(b[0]===0xff&&b[1]===0xfe?'utf-16le':'utf-8').decode(buf).replace(/^\ufeff/,'');
  return /<table|<tr/i.test(text.slice(0,20000))?htmlRows(text):csvRows(text);
}

// A STATEMENT: find the heading row, then read each line under it.
const COLS={
  date:[/^(?!.*(\bbs\b|miti|value)).*date/i,/date|time/i],
  out:[/^(debit|withdraw\w*|money out|paid out|dr\.?|sent)\b(?!.*cr)/i,/\b(debit|withdraw\w*)\b(?!.*credit)/i],
  in:[/^(credit|deposit\w*|money in|received|cr\.?)\b(?!.*dr)/i,/\b(credit|deposit\w*)\b(?!.*debit)/i],
  sum:[/^(transaction |txn )?amount/i,/amount|^total$/i],
  type:[/^(dr ?\/ ?cr|debit ?\/ ?credit|cr ?\/ ?dr|type|transaction type|txn type)/i],
  note:[/^(description|particulars?|narration|remarks?|details?|purpose|service|merchant)/i,/description|particular|narration|remark|detail|service|merchant|name/i],
  state:[/status/i],
};
function findCols(row){
  const at={},used=new Set();
  for(const [k,res] of Object.entries(COLS))for(const re of res){const i=row.findIndex((c,j)=>!used.has(j)&&c&&c.length<40&&!/balance/i.test(c)&&re.test(c));if(i>=0){at[k]=i;used.add(i);break;}}
  return at.date!==undefined&&(at.out!==undefined&&at.in!==undefined||at.sum!==undefined)?at:null;
}
function readStatement(rows){
  let at=null,head=0;
  for(;head<Math.min(rows.length,40)&&!at;head++)at=findCols(rows[head]);
  if(!at)return null;
  const body=rows.slice(head),days=body.map(r=>String(r[at.date]||'')),first=days.map(d=>d.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d/)).filter(Boolean);
  const order=first.some(m=>+m[2]>12)&&!first.some(m=>+m[1]>12)?'mdy':'dmy',out=[];
  let odd=0;
  for(const r of body){
    const raw=r[at.date];if(!raw)continue;
    const date=dayOf(raw,order),cell=k=>at[k]===undefined?'':r[at[k]]||'';
    if(!date){odd++;continue;}
    if(/fail|cancel|pending|revers|declin/i.test(cell('state')))continue;
    let amount=0,kind='expense';
    const o=Math.abs(toNum(cell('out'))),n=Math.abs(toNum(cell('in')));
    if(o||n){amount=o||n;kind=o?'expense':'income';}
    else{
      const v=toNum(cell('sum')),hint=cell('type')+' '+(String(cell('sum')).match(/\b(cr|dr)\b/i)||[''])[0];amount=Math.abs(v);
      kind=/\b(cr|credit|in|received|deposit|refund|cash ?back)\b/i.test(hint)?'income':/\b(dr|debit|out|paid|sent|payment|withdraw\w*)\b/i.test(hint)||v<0?'expense':PAY_IN.test(cell('note'))?'income':'expense';
    }
    if(!(amount>0))continue;
    const said=cell('note').replace(/\s+/g,' ').trim(),note=shopName(said);
    out.push({kind,amount,date,note:note.slice(0,120),own:OWN_MOVE.test(said)});
  }
  return {rows:out,odd};
}

// CHECKING WHAT WAS FOUND
const auto={rows:[],name:'',account:CASH_NONE};
const AUTO_MAX=1000,AUTO_EACH='each';   // each: the account its own message names
// Each entry already here answers for one found row: same kind and sum, at most a day apart.
function markKnown(rows){
  const left=(state.spends||[]).map(s=>({kind:s.kind==='income'?'income':'expense',a:num(s.amount),t:parseDay(dayKey(new Date(s.date))).getTime()}));
  rows.forEach(r=>{
    const t=parseDay(r.date).getTime(),near=left.filter(s=>s.kind===r.kind&&Math.abs(s.a-r.amount)<Math.max(.011,r.amount*1e-6)&&Math.abs(s.t-t)<=90e6).sort((x,y)=>Math.abs(x.t-t)-Math.abs(y.t-t))[0];
    if(near)left.splice(left.indexOf(near),1);
    r.known=!!near;r.on=!near&&!r.own;
  });
}
function prepareFound(rows){
  rows.forEach(r=>{
    r.amount=+nprToBase(r.amount).toFixed(2);
    const g=guessCategoryRule(r.note,r.kind);r.cat=g?g.cat:catsOfKind(r.kind).some(c=>c.id==='other')?'other':catsOfKind(r.kind).slice(-1)[0].id;
  });
  markKnown(rows);return rows;
}
// One payment opens the add sheet filled in; several open a list to tick.
function openFound(rows,name,from){
  rows=prepareFound(rows);
  if(rows.length===1)return openFoundOne(rows[0],from);
  Object.assign(auto,{rows:rows.slice(0,AUTO_MAX),name,account:from||CASH_NONE,pays:false,more:Math.max(0,rows.length-AUTO_MAX)});
  drawFound();if(!el('autoModal').classList.contains('open'))openModal('autoModal');
}
function openFoundOne(r,from){
  closeModal('autoModal');goPage('spend');
  setTimeout(()=>{
    openSpendSheet(null,r.kind,r.ids?r:null);
    setMoneyField('spendAmount',r.amount);el('spendNote').value=r.note;el('spendDate').value=r.date;
    const acct=from||r.account;if(acct){spendAccountChoice=acct;buildSpendAccountSelect();}
    // The category comes from this device; the note is not sent to be read.
    _catSettled=true;showSpendCat(r.cat);syncSpendForm();
    if(r.known)toast('This may already be here: same amount, same day','');
  },260);
}
function drawFound(){
  const on=auto.rows.filter(r=>r.on),known=auto.rows.filter(r=>r.known).length,sum=k=>on.filter(r=>r.kind===k).reduce((t,r)=>t+r.amount,0);
  el('autoTitle').textContent='Check and add';
  el('autoBody').innerHTML=`<p class="sheet-note"><b>${esc(auto.name)}</b><br>${plural(auto.rows.length,'payment')} found${known?', '+known+' already here':''}${auto.more?'. The first '+AUTO_MAX+' are shown':''}.</p>`
    +`<div class="form-row"><span class="form-lbl">Change a balance too</span><div class="custom-select-wrap" id="autoAccountWrap"></div><p class="form-hint">If the account already shows the right balance, leave this as it is.</p></div>`
    +`<div class="lbl-row auto-top"><span class="form-lbl" id="autoCount"></span><span class="auto-tools"><button type="button" class="text-btn" onclick="tickFound(true)">All new</button><button type="button" class="text-btn" onclick="tickFound(false)">None</button></span></div>`
    +`<div class="panel auto-list" id="autoRows">${auto.rows.map(foundRow).join('')}</div><button type="button" class="submit-btn" id="autoGo" onclick="saveFound()"></button>`;
  buildCustomSelect('autoAccountWrap',[...(auto.pays?[{value:AUTO_EACH,label:'The account each message names'}]:[]),{value:CASH_NONE,label:'No, only add the entries'},...cashAccounts().map(a=>({value:a.id,label:a.name,sub:fmt(a.value||0)}))],auto.account,v=>{auto.account=v;syncFound();});
  syncFound();
}
function foundRow(r,i){
  const cats=catsOfKind(r.kind);
  return `<label class="pk-row auto-row${r.known?' known':''}"><span class="s-item-info"><span class="s-item-name">${esc(r.note||catIn(r.kind,r.cat).label)}</span><span class="auto-sub"><span>${esc(fmtDayShort(r.date))}${r.known?', already here':r.own?', your own money moving?':''}</span><select class="auto-cat" aria-label="Category" onchange="setFoundCat(${i},this.value)">${cats.map(c=>`<option value="${esc(c.id)}"${c.id===r.cat?' selected':''}>${esc(c.label)}</option>`).join('')}</select></span></span>`
    +`<span class="num${r.kind==='income'?' green':''}">${r.kind==='income'?'+':''}${esc(fmt(r.amount))}</span><input type="checkbox" class="tick" ${r.on?'checked':''} onchange="auto.rows[${i}].on=this.checked;syncFound()"/></label>`;
}
// A category changed once goes to every row with the same note that was not changed by hand.
function setFoundCat(i,cat){
  const r=auto.rows[i];r.cat=cat;r.picked=true;
  const boxes=el('autoRows').querySelectorAll('.auto-cat');
  auto.rows.forEach((x,j)=>{if(x!==r&&!x.picked&&x.kind===r.kind&&noteKey(x.note)&&noteKey(x.note)===noteKey(r.note)){x.cat=cat;boxes[j].value=cat;}});
}
function tickFound(all){auto.rows.forEach(r=>{r.on=all&&!r.known;});el('autoRows').querySelectorAll('.tick').forEach((t,i)=>{t.checked=auto.rows[i].on;});haptic('tap');syncFound();}
function syncFound(){
  const on=auto.rows.filter(r=>r.on),sum=k=>on.filter(r=>r.kind===k).reduce((t,r)=>t+r.amount,0),out=sum('expense'),inn=sum('income'),b=el('autoGo');
  el('autoCount').textContent=[out&&fmt(out)+' out',inn&&fmt(inn)+' in'].filter(Boolean).join(', ')||'Nothing ticked';
  b.disabled=!on.length;b.textContent=on.length?'Add '+plural(on.length,'entry','entries'):'Nothing ticked';
}
function addFound(r,acct){
  const rec={id:uid(),kind:r.kind,amount:r.amount,category:r.cat,note:r.note||null,date:dayToISO(r.date),account:acct?acct.id:null,linkId:acct?uid():null};
  (state.spends=state.spends||[]).push(rec);applySpendCash(rec);
  if(r.picked)learnCategory(r.note,r.cat,r.kind);
}
function saveFound(){
  const on=auto.rows.filter(r=>r.on);if(!on.length)return;
  const acctOf=r=>{const id=auto.account===AUTO_EACH?r.account:auto.account;return cashAccounts().find(a=>a.id===id)||null;};
  const short=cashAccounts().find(a=>num(a.value)+on.filter(r=>acctOf(r)===a).reduce((t,r)=>t+signedCash(r),0)<Math.min(0,num(a.value))-1e-9);
  if(short){toast(short.name+' only has '+fmt(short.value||0),'error');haptic('error');return;}
  withUndo(plural(on.length,'entry','entries')+' added',['spends','assets','transactions'],()=>{
    on.slice().sort((a,b)=>a.date<b.date?-1:1).forEach(r=>addFound(r,acctOf(r)));saveState();
  });
  if(auto.pays){payDone(auto.rows.flatMap(r=>r.ids));payRows=[];renderPays();}
  closeModal('autoModal');haptic('success');
  spendMonth=monthKey(on.map(r=>r.date).sort().pop());goPage('spend');renderAll();
}

// THE WAYS IN
function openPaste(text){
  closeModal('spendModal');
  el('autoTitle').textContent='Payment message';
  el('autoBody').innerHTML='<p class="sheet-note">Paste a payment message from eSewa, Khalti or your bank. Several at once is fine. It is read on this device and not sent anywhere.</p>'
    +'<label class="sr-only" for="autoText">Message</label><textarea class="form-input auto-text" id="autoText" rows="5" placeholder="Rs. 500 paid to Bhatbhateni on 01 Jan 2027" oninput="syncPaste()"></textarea><p class="form-hint" id="autoSaw" role="status"></p><button type="button" class="submit-btn" id="autoGo" onclick="readPaste()">Read it</button>';
  el('autoText').value=text||'';syncPaste();openModal('autoModal');
  if(!text)setTimeout(()=>el('autoText')?.focus(),200);
}
function syncPaste(){
  const t=el('autoText').value.trim(),n=t?readMessages(t):[],b=el('autoGo');b.disabled=!n.length;
  el('autoSaw').textContent=!t?'':!n.length?'No payment found in this yet.':n.length>1?plural(n.length,'payment')+' found':(n[0].kind==='income'?'Received ':'Paid ')+fmt(nprToBase(n[0].amount))+(n[0].note?(n[0].kind==='income'?' from ':' to ')+n[0].note:'');
}
function readPaste(){const n=readMessages(el('autoText').value);if(n.length)openFound(n,'Pasted messages');}
function pickStatement(){const f=el('statementFile');f.value='';f.click();}
async function onStatement(inp){
  const file=inp.files&&inp.files[0];if(!file)return;
  setTimeout(()=>{inp.value='';});   // the same file can be chosen again
  if(file.size>15e6){toast('That file is too large','error');return;}
  try{
    const got=readStatement(await fileRows(file));
    if(!got)throw new Error('No table with dates and amounts in that file');
    if(!got.rows.length)throw new Error(got.odd?'The dates in that file could not be read. Nepali (BS) dates do not work yet.':'No payments in that file');
    closeModal('spendModal');openFound(got.rows,file.name,accountIn(file.name));
  }catch(e){toast(e.message||'That file could not be read','error');haptic('error');}
}
// Folio reads a photo of a receipt and offers the entry.
function photoEntry(){closeModal('spendModal');openAI();aiPickImage(true);}

// PAYMENTS FROM THE PHONE (Android app 2.7+). The app keeps payment messages from the apps
// the person ticked; they wait here to be added or passed over, and go nowhere else.
const canReadPays=()=>!!NATIVE&&typeof NATIVE.payQueue==='function';
const payJson=fn=>{try{const a=JSON.parse(nativeCall(fn)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}};
const payDone=ids=>{if(ids.length)nativeCall('payDone',JSON.stringify(ids));};
let payRows=[];
// The account picked for that app, or the one the message names.
function payAccountOf(app,guess){const v=(state.settings.payAccounts||{})[app];return v==='none'?null:cashAccounts().some(a=>a.id===v)?v:guess;}
function loadPays(){
  if(!canReadPays())return;
  const rows=[],gone=[];
  payJson('payQueue').sort((a,b)=>a.at-b.at).forEach(m=>{
    if(m.app==='paytest'){gone.push(m.id);endPayTest(Math.max(1,Date.now()-payTest));return;}
    const r=readPayment(m.text,dayKey(new Date(m.at)));
    // The bank and the wallet often both tell of one payment; the better named one stays.
    const twin=r&&rows.find(x=>x.app!==m.app&&x.kind===r.kind&&x.amount===r.amount&&Math.abs(x.at-m.at)<5*6e4);
    if(!r)gone.push(m.id);
    else if(twin){twin.ids.push(m.id);if(!twin.note&&r.note)twin.note=r.note;}
    else rows.push({...r,ids:[m.id],app:m.app,from:String(m.name||''),at:m.at,account:payAccountOf(m.app,r.account||accountIn(m.name))});
  });
  prepareFound(rows);
  // Typed in by hand already.
  rows.filter(r=>r.known).forEach(r=>gone.push(...r.ids));payDone(gone);
  payRows=rows.filter(r=>!r.known).reverse();
}
function renderPays(){
  const box=el('payAsks');if(!box)return;
  box.hidden=!payRows.length;if(!payRows.length){box.innerHTML='';return;}
  const many=payRows.length>1;
  box.innerHTML=`<div class="sec-head"><h2>From your phone <small>${payRows.length}</small></h2>${many?`<button class="link-btn" onclick="openPays()">Check all</button>`:''}</div><div class="panel">`
    +payRows.slice(0,3).map((r,i)=>{const c=catIn(r.kind,r.cat);return `<div class="pay-row"><button type="button" class="pay-open" onclick="editPay(${i})">${catIcon(c)}<span class="s-item-info"><span class="s-item-name">${esc(r.note||c.label)}</span><span class="s-item-sub">${esc(c.label+', '+r.from+', '+relTime(r.at))}</span></span><span class="num${r.kind==='income'?' green':''}">${r.kind==='income'?'+':''}${esc(fmt(r.amount))}</span></button>`
      +`<button type="button" class="preset-btn" onclick="addPay(${i})">Add</button><button type="button" class="pay-no" onclick="dropPay(${i})" aria-label="Not this one">${svgIcon('x',16)}</button></div>`;}).join('')+'</div>';
}
function payGone(r){payRows=payRows.filter(x=>x!==r);payDone(r.ids);renderPays();}
function dropPay(i){const r=payRows[i];if(!r)return;haptic('tap');payGone(r);}
// One tap: into the category and account it points to.
function addPay(i){
  const r=payRows[i];if(!r)return;
  const a=(state.assets||[]).find(x=>x.id===r.account);
  if(a&&num(a.value)+signedCash(r)<-1e-9)return editPay(i);
  withUndo((r.note||catIn(r.kind,r.cat).label)+' added',['spends','assets','transactions'],()=>{addFound(r,a);saveState();});
  payGone(r);haptic('success');renderAll();
}
let payOpen=null;
function editPay(i){const r=payRows[i];if(r)openFoundOne(r,r.account);}
function openPays(){
  if(!payRows.length){toast('Nothing waiting from your phone','');return;}
  if(payRows.length===1)return editPay(0);
  Object.assign(auto,{rows:payRows.slice(),name:'From your phone',account:AUTO_EACH,more:0,pays:true});drawFound();openModal('autoModal');
}
function refreshPays(){if(!canReadPays())return;loadPays();renderPays();if(currentPage==='dash')renderNeedsAttention();}

// THE SHEET: which apps to read, Android's own permission, and whether it works.
let payApps=null,payFind='',payTest=0,payTested=0,payTimer=0;
const payIcons=new Map();
const MONEY_APP=/e-?sewa|khalti|ime ?pay|bank|wallet|fonepay|connect ?ips|prabhu|cellpay|moru|namaste ?pay|mobile money|smart (?:app|banking)|messag|\bsms\b|binance|paypal|google pay|phonepe|paytm/i;
function payHealth(){
  let h={};try{h=JSON.parse(nativeCall('payHealth')||'{}');}catch(e){}
  return h.allowed===undefined?{allowed:nativeCall('payAllowed')===true,apps:payJson('payApps').filter(a=>a.on).length,stats:{},old:true}:{stats:{},...h};
}
function openPaySetup(){
  payFind='';payTested=payTest=0;
  const load=typeof NATIVE.loadPayApps==='function';
  if(!load)takePayApps();
  drawPaySetup();openModal('payModal');if(load)nativeCall('loadPayApps');
}
// Ticked apps first, then the likely ones. The order holds while the sheet is open.
function takePayApps(){
  payApps=payJson('payApps').sort((a,b)=>a.name.localeCompare(b.name)).map(a=>({...a,group:a.on?0:MONEY_APP.test(a.name)?1:2}));
  if(el('payModal').classList.contains('open'))drawPayApps();
}
function drawPaySetup(){
  const h=payHealth(),ok=h.allowed,live=ok&&!h.paused&&h.apps>0,last=Object.values(h.stats).reduce((m,x)=>Math.max(m,x.last||0),0);
  const say=!ok?['Android has not allowed it yet','Needed once. Turn on Paisafolio in the list Android opens.']:h.paused?['Paused','Nothing is read until you turn it back on.']:!h.apps?['Tick at least one app','Start with the ones you pay with.']
    :['On',plural(h.apps,'app')+' read'+(last?', last payment '+relTime(last):'')];
  el('payBody').innerHTML=`<p class="sheet-note">When a ticked app shows a payment, Paisafolio offers it as an entry. Only messages that look like a payment are kept, on this phone, until you add or drop them.</p>
    <div class="pay-state"><div class="sync-state ${live?'green':'amber'}"><b>${say[0]}</b><small>${say[1]}</small></div>${ok&&!h.old?`<button type="button" class="toggle${h.paused?'':' on'}" role="switch" aria-checked="${!h.paused}" aria-label="Read payments" onclick="pausePays(${!h.paused})"></button>`:''}</div>`
    +(ok?h.old?'':`<button type="button" class="pay-try" onclick="tryPays()" ${h.paused||payTest?'disabled':''}>${svgIcon(payTested>0?'check':'bell',18)}<span class="s-item-info"><span class="s-item-name">${payTest?'Waiting for it to come back':payTested>0?'It works':payTested<0?'Nothing came back':'Send a test payment'}</span><span class="s-item-sub">${payTest?'A test notification is on its way':payTested>0?'The test went out and was read in '+(payTested/1000).toFixed(1)+' s':payTested<0?'See “If payments stop arriving” at the end':'No money moves. Checks that reading works'}</span></span></button>`
      :`<button type="button" class="submit-btn" onclick="nativeCall('askPay')">Allow in Android</button><details class="pay-help"><summary>Android says it is a restricted setting</summary><p>That is usual for apps from outside the Play Store. Open the app settings, tap the three dots at the top, choose Allow restricted settings, then come back and try again. Some phones show it at the bottom of that page.</p><button type="button" class="ghost-btn" onclick="nativeCall('appSettings')">Open app settings</button></details>`)
    +`<div class="pay-find"><input class="form-input" id="payFind" type="search" placeholder="Search apps" aria-label="Search apps" value="${esc(payFind)}" oninput="payFind=this.value;drawPayApps()"/></div><div id="payAppList"></div>`
    +(h.old?'':`<details class="pay-help pay-keep"><summary>If payments stop arriving</summary><p>Some phones close apps in the background. Let Paisafolio start by itself, and set its battery use to no restrictions.</p><div class="pay-btns"><button type="button" class="ghost-btn" onclick="nativeCall('payKeep')">${/xiaomi|redmi|poco/.test(h.maker)?'Open Autostart':'Open app settings'}</button>${/xiaomi|redmi|poco/.test(h.maker)?`<button type="button" class="ghost-btn" onclick="nativeCall('appSettings')">Battery use</button>`:''}</div><p>Also check that the other app shows a notification when you pay. Paisafolio can only read what your phone shows.</p></details>`);
  drawPayApps();
}
function drawPayApps(){
  const box=el('payAppList');if(!box)return;
  if(!payApps){box.innerHTML='<div class="panel">'+'<div class="pk-row pay-app"><i class="pay-ico skel"></i><span class="skel pay-sk"></span></div>'.repeat(7)+'</div>';return;}
  const q=payFind.trim().toLowerCase(),stats=payHealth().stats,pick=(state.settings.payAccounts||{}),accts=cashAccounts();
  const row=a=>{const s=stats[a.id],ic=payIcons.get(a.id);return `<div class="pk-row pay-app"><label><i class="pay-ico" data-app="${esc(a.id)}">${ic?`<img src="${ic}" alt="">`:esc(a.name.trim().charAt(0).toUpperCase())}</i><span class="s-item-info"><span class="s-item-name">${esc(a.name)}</span>${s?`<span class="s-item-sub">${plural(s.n,'payment')}, last ${relTime(s.last)}</span>`:''}</span><input type="checkbox" class="tick" ${a.on?'checked':''} onchange="tickPayApp('${jsAttr(a.id)}',this.checked)"/></label>`
    +(a.on&&accts.length?`<div class="auto-sub pay-from"><span>Account</span><select class="auto-cat" aria-label="Account for ${esc(a.name)}" onchange="setPayAccount('${jsAttr(a.id)}',this.value)">${[['','The one it names'],['none','None, only the entry'],...accts.map(x=>[x.id,x.name])].map(([v,l])=>`<option value="${esc(v)}"${(pick[a.id]||'')===v?' selected':''}>${esc(l)}</option>`).join('')}</select></div>`:'')+'</div>';};
  const part=(name,rows,extra='')=>rows.length?`<div class="lbl-row pay-top"><span class="form-lbl">${name} <small>${rows.length}</small></span>${extra}</div><div class="panel">${rows.map(row).join('')}</div>`:'';
  const g=n=>payApps.filter(a=>a.group===n);
  box.innerHTML=q?part('Found',payApps.filter(a=>a.name.toLowerCase().includes(q)))||'<p class="form-hint pick-none">No app by that name</p>'
    :part('Reading',g(0))+part('Likely to show payments',g(1),g(1).some(a=>!a.on)?'<button type="button" class="link-btn" onclick="tickLikely()">Tick all</button>':'')+part('All other apps',g(2));
  loadPayIcons();
}
// Icons come one by one as their rows come into view; each takes the phone a few milliseconds.
let payEye=null;
function loadPayIcons(){
  if(typeof NATIVE.payIcon!=='function')return;
  if(payEye)payEye.disconnect();
  const wait=[];let busy=false;
  const next=()=>{const n=wait.shift();if(!n){busy=false;return;}
    if(n.isConnected){const id=n.dataset.app;if(!payIcons.has(id))payIcons.set(id,nativeCall('payIcon',id)||'');
      if(payIcons.get(id))n.innerHTML=`<img src="${payIcons.get(id)}" alt="">`;}
    requestAnimationFrame(next);};
  payEye=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){payEye.unobserve(e.target);wait.push(e.target);}});if(!busy&&wait.length){busy=true;requestAnimationFrame(next);}},{root:el('payBody'),rootMargin:'200px 0px'});
  el('payAppList').querySelectorAll('.pay-ico[data-app]').forEach(n=>{if(!payIcons.get(n.dataset.app))payEye.observe(n);});
}
function keepPayPlace(draw){const b=el('payBody'),at=b.scrollTop;draw();b.scrollTop=at;}
function savePayApps(){nativeCall('setPayApps',JSON.stringify(payApps.filter(x=>x.on).map(x=>x.id)));keepPayPlace(drawPaySetup);syncPayRow();}
function tickPayApp(id,on){const a=payApps.find(x=>x.id===id);if(!a)return;a.on=on;haptic('tap');savePayApps();}
function tickLikely(){payApps.forEach(a=>{if(a.group===1)a.on=true;});haptic('success');savePayApps();}
function setPayAccount(app,id){const m=state.settings.payAccounts||(state.settings.payAccounts={});if(id)m[app]=id;else delete m[app];saveState();haptic('tap');refreshPays();}
function pausePays(off){nativeCall('setPayPaused',off);haptic('tap');keepPayPlace(drawPaySetup);syncPayRow();}
function tryPays(){
  if(!payHealth().notif){nativeCall('askNotif');toast('Allow notifications for Paisafolio first, then try again','');return;}
  payTest=Date.now();payTested=0;haptic('tap');nativeCall('payTest');keepPayPlace(drawPaySetup);
  clearTimeout(payTimer);payTimer=setTimeout(()=>endPayTest(-1),8000);
}
function endPayTest(ms){if(!payTest)return;clearTimeout(payTimer);payTest=0;payTested=ms;haptic(ms>0?'success':'error');if(el('payModal').classList.contains('open'))keepPayPlace(drawPaySetup);}
function syncPayRow(){const r=el('payRow');if(!r)return;r.hidden=!canReadPays();if(r.hidden)return;const h=payHealth();el('payVal').textContent=!h.apps?'Off':!h.allowed?'Not allowed yet':h.paused?'Paused':'On';}
// What the app tells the page: back on screen, a payment arrived, the app list is ready.
function onPayEvent(t){
  if(t==='payapps')return takePayApps();
  refreshPays();syncPayRow();if(t==='resume'&&el('payModal').classList.contains('open'))keepPayPlace(drawPaySetup);
}
