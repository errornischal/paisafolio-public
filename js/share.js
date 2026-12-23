// SHARING. A holding, one debt or everyone at once, as a picture in the app's own look.
// A holding can also be saved as a spreadsheet or as a text table.
let share=null;
const fileSlug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'paisafolio';
function saveFile(name,data,type){
  const a=document.createElement('a'),url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);haptic('success');
}
const plusMinus=(v,s=fmt(Math.abs(v)))=>(v>0?'+':v<0?'\u2212':'')+s;
const toneOf=v=>v>0?'green':v<0?'red':'';

// WHAT GOES IN. Amounts stay in the base currency; fmt() converts when they are written.
// A fact is [label, amount in base or text, kind]: 'money', 'gain', 'pct' or 'text'.
function shareFacts(a,txs){
  const sum=(k,f)=>txs.reduce((n,t)=>n+(k(t)?f(t):0),0),amt=t=>t.amount||0;
  const buy=t=>t.txType!=='sell'&&t.txType!=='income',sell=t=>t.txType==='sell',inc=t=>t.txType==='income';
  const paid=sum(buy,amt),out=sum(sell,amt),income=sum(inc,amt),made=sum(sell,t=>t.realized||0),pnl=getAssetPnL(a),pct=getAssetPnLPct(a);
  if(assetIsCash(a))return [['Paid in',paid,'money'],['Taken out',out,'money'],['Interest and income',income+liqInterestTotal(a),'money']];
  const f=assetNoQty(a)?[['Paid in',paid,'money']]
    :[['You hold',qtyWithUnit(a)||'None','text'],['Price now',getAssetCurrentPrice(a)||a.buyPrice||0,'money'],['Average cost',a.buyPrice||0,'money'],['Bought in all',qtyWithUnit(a,sum(buy,t=>txQtyInBase(t,a))),'text']];
  if(pnl!=null&&assetUnits(a)>0)f.push(['Profit',pnl,'gain'],['Return',pct||0,'pct']);
  if(txs.some(sell))f.push(['Sold for',out,'money'],['Made on sales',made,'gain']);
  if(income)f.push(['Income',income,'money']);
  return f;
}
const factText=([,v,k])=>k==='text'?v:k==='pct'?plusMinus(v,Math.abs(v).toFixed(2)+'%'):k==='gain'?plusMinus(v):fmt(v);
function openAssetShare(id){
  const a=byId(id),txs=a?ledgerTxs(a):[];
  if(!txs.length){toast('No entries to share yet','error');return;}
  const cash=assetIsCash(a),whole=assetNoQty(a),type=ASSET_TYPES.find(t=>t.id===a.category)||{},facts=shareFacts(a,txs);
  openShare({asset:a,txs,facts,file:fileSlug(a.name),title:shortName(a),sub:type.label||'',
    lead:[cash?'Balance':'Worth now',fmt(getAssetCurrentValue(a)),''],
    stats:facts.map(f=>[f[0],factText(f),f[2]==='gain'||f[2]==='pct'?toneOf(f[1]):'']),
    groups:[{title:'Entries',rows:txs.slice().reverse().map(t=>{
      const out=t.txType==='sell',q=t.enteredQty!=null?t.enteredQty:t.qty,u=t.enteredUnit||a.unit||'';
      return {name:txTypeWord(t)+(!whole&&q?' '+fmtQty(q,a)+(u?' '+u:''):''),
        sub:[formatDate(t.date),!whole&&q&&t.amount?'at '+fmt(t.amount/q):'',t.notes].filter(Boolean).join(' \u00b7 '),
        amt:cash?plusMinus(out?-1:1,fmt(t.amount||0)):fmt(t.amount||0),tone:cash?(out?'red':'green'):'',
        amtSub:t.realized!=null?plusMinus(t.realized):'',subTone:toneOf(t.realized)};})}]});
}
// One debt: every movement oldest first, with what was left after it.
function debtShareData(d){
  const lends=(d.lendHistory&&d.lendHistory.length?d.lendHistory:[{amount:d.amount,date:d.lentDate||d.date,note:d.note}]).filter(h=>h&&num(h.amount)>0);
  const pays=d.payments||[],sum=l=>l.reduce((n,x)=>n+num(x.amount),0);
  const rows=[...lends.map(h=>({...h,kind:'lend'})),...pays.map(h=>({...h,kind:'pay'}))].sort((x,y)=>parseDay(x.date)-parseDay(y.date));
  let run=0;rows.forEach(r=>{run+=(r.kind==='lend'?1:-1)*num(r.amount);r.left=Math.max(0,run);});
  const lent=sum(lends),paid=sum(pays),interest=calcAccrued(d)||0,left=Math.max(0,lent+interest-paid);
  if(interest>.005)rows.push({kind:'interest',amount:interest,date:todayStr(),note:accruedBasis(d)||'',left});
  return {d,rows,lent,paid,interest,left,cleared:left<=.005,late:!!(d.due&&left>.005&&parseDay(d.due)<new Date().setHours(0,0,0,0))};
}
function openDebtShare(id){
  const d=(state.debts||[]).find(x=>x.id===id);if(!d)return;
  const s=debtShareData(d),owed=d.type==='owed',word={lend:owed?'Lent':'Borrowed',pay:'Paid back',interest:'Interest so far'};
  openShare({file:fileSlug(d.name),title:d.name||'Someone',sub:owed?'Owes me':'I owe them',
    lead:s.cleared?['Nothing left','All settled','green']:[s.late?'Overdue':owed?'Still to come':'Still to pay',fmt(s.left),s.late?'red':'',d.due?(s.late?'Was due ':'Due ')+formatDate(d.due):''],
    stats:[[owed?'Lent':'Borrowed',fmt(s.lent),''],['Paid back',fmt(s.paid),s.paid?'green':''],...(s.interest>.005?[['Interest',fmt(s.interest),''],['Left',fmt(s.left),'']]:[])],
    groups:[{title:'History',rows:s.rows.map(r=>({name:word[r.kind],sub:[formatDate(r.date),r.note].filter(Boolean).join(' \u00b7 '),amt:(r.kind==='pay'?'\u2212':'+')+fmt(num(r.amount)),tone:r.kind==='pay'?'green':'',amtSub:fmt(r.left)+' left'}))}]});
}
function openAllDebtsShare(){
  const all=(state.debts||[]).filter(Boolean).map(debtShareData).filter(s=>s.lent>0);
  if(!all.length){toast('No debts to share yet','error');return;}
  const sum=l=>l.reduce((n,s)=>n+s.left,0),owed=all.filter(s=>s.d.type==='owed'&&!s.cleared),owe=all.filter(s=>s.d.type!=='owed'&&!s.cleared),done=all.filter(s=>s.cleared),net=sum(owed)-sum(owe);
  const row=s=>({name:s.d.name||'Someone',sub:s.cleared?'':s.d.due?(s.late?'Was due ':'Due ')+formatDate(s.d.due):'No due date',subTone2:s.late?'red':'',amt:s.cleared?'Settled':fmt(s.left)});
  openShare({file:'debts',title:'Money between people',sub:plural(all.length,'person','people'),
    lead:[net>=0?'Comes to me, all in all':'I owe, all in all',fmt(Math.abs(net)),net>=0?'green':'red'],
    stats:[['Owed to me',fmt(sum(owed)),'green'],['I owe',fmt(sum(owe)),'red']],
    groups:[['Owed to me',owed],['I owe',owe],['Settled',done]].filter(g=>g[1].length).map(([title,l])=>({title,rows:l.map(row)}))});
}

// THE SHEET
function openShare(s){
  share={theme:document.documentElement.dataset.theme==='light'?'light':'dark',...s};
  el('shareBody').innerHTML=`<div class="seg-2" role="group" aria-label="Picture"><button class="seg-2-btn" data-t="dark" onclick="setShareTheme('dark')">Dark</button><button class="seg-2-btn" data-t="light" onclick="setShareTheme('light')">Light</button></div>
    <canvas id="shareCanvas" class="share-pic" role="img" aria-label="${esc(share.title)}, as a picture"></canvas>
    <div class="btn-pair"><button class="ghost-btn" onclick="copyShare()">Copy</button><button class="submit-btn" onclick="saveShare()">Save picture</button></div>
    ${share.asset?`<h3 class="sheet-section-lbl">Or as a table</h3><div class="panel"><button class="s-item" onclick="saveShareCSV()"><span class="s-item-info"><span class="s-item-name">Spreadsheet</span><span class="s-item-sub">CSV, for Excel or Google Sheets</span></span></button><button class="s-item" onclick="copyShareText()"><span class="s-item-info"><span class="s-item-name">Copy as text</span><span class="s-item-sub">A Markdown table to paste anywhere</span></span></button><button class="s-item" onclick="saveShareText()"><span class="s-item-info"><span class="s-item-name">Save as text</span><span class="s-item-sub">The same table, as an .md file</span></span></button></div>`:''}`;
  setShareTheme(share.theme);openModal('shareModal');
}
function setShareTheme(t){
  share.theme=t;document.querySelectorAll('#shareBody [data-t]').forEach(b=>{const on=b.dataset.t===t;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  const font=getComputedStyle(document.body).fontFamily,draw=()=>{const c=el('shareCanvas');if(c&&share)paintShare(c,share);};
  // The weights the picture uses may not have been needed on a page yet.
  Promise.all(document.fonts?[400,500,600].map(w=>document.fonts.load(w+' 16px '+font)):[]).then(draw,draw);
}
const shareName=x=>'paisafolio-'+share.file+'-'+todayStr()+'.'+x;
function saveShare(){el('shareCanvas').toBlob(b=>{if(!b)return toast('Could not make the picture','error');saveFile(shareName('png'),b);toast('Picture saved','success');});}
function copyShare(){
  const no=()=>toast('This browser cannot copy pictures. Save it instead.','error');
  if(!navigator.clipboard||!window.ClipboardItem)return no();
  el('shareCanvas').toBlob(b=>navigator.clipboard.write([new ClipboardItem({'image/png':b})]).then(()=>{haptic('success');toast('Copied. Paste it anywhere.','success');},no));
}

// THE TABLES. Plain numbers in the currency on screen.
function shareTable(){
  const {asset:a,txs}=share,r=getCurrRate(currentCurrency.code),c=currentCurrency.code,whole=assetNoQty(a),cash=assetIsCash(a),m=(v,dp=2)=>v==null?'':(v*r).toFixed(dp);
  const head=whole?['Date','Type',`Amount (${c})`,'Note']:['Date','Type','Quantity','Unit',`Price each (${c})`,`Amount (${c})`,`Profit (${c})`,'Note'];
  const rows=txs.map(t=>{
    const q=t.enteredQty!=null?t.enteredQty:t.qty,first=[t.date?dayKey(parseDay(t.date)):'',txTypeWord(t)],amt=m(cash&&t.txType==='sell'?-(t.amount||0):t.amount||0);
    return whole?[...first,amt,t.notes||'']:[...first,q==null?'':String(q),t.enteredUnit||a.unit||'',q?m((t.amount||0)/q,4):'',amt,m(t.realized),t.notes||''];
  });
  const facts=[[cash?'Balance':'Worth now',getAssetCurrentValue(a),'money'],...share.facts].map(([l,v,k])=>[l+(k==='money'||k==='gain'?` (${c})`:k==='pct'?' (%)':''),k==='text'?v:k==='pct'?v.toFixed(2):m(v)]);
  return {head,rows,facts};
}
function saveShareCSV(){
  const {head,rows,facts}=shareTable(),lines=[['Name',share.asset.name],['Type',catLabel(share.asset.category)],...facts,['Saved',todayStr()],[],head,...rows];
  saveFile(shareName('csv'),'\uFEFF'+lines.map(l=>l.map(csvEscape).join(',')).join('\r\n'),'text/csv;charset=utf-8');toast('Spreadsheet saved','success');
}
function shareText(){
  const {head,rows,facts}=shareTable(),cell=v=>String(v).replace(/\|/g,'\\|').replace(/\r?\n/g,' '),line=l=>'| '+l.map(cell).join(' | ')+' |';
  const table=(h,l)=>[line(h),line(h.map(()=>'---')),...l.map(line)].join('\n');
  return `# ${share.asset.name}\n\n${table(['What','Figure'],facts)}\n\n## Entries\n\n${table(head,rows)}\n\nFrom Paisafolio, ${formatDate(todayStr())}\n`;
}
function saveShareText(){saveFile(shareName('md'),shareText(),'text/markdown;charset=utf-8');toast('Text saved','success');}
function copyShareText(){navigator.clipboard.writeText(shareText()).then(()=>{haptic('success');toast('Copied. Paste it anywhere.','success');},()=>toast('Could not copy. Save it instead.','error'));}

// THE PICTURE: the ridge from Home with the main figure in the sky, then facts and rows.
function themeColours(theme){
  const h=document.documentElement,was=h.dataset.theme;h.dataset.theme=theme;
  const cs=getComputedStyle(h),out={};
  ['bg','card','line','text','text2','text3','green','red','accent-fill','sky1','sky2','sky3','mid'].forEach(k=>{out[k]=cs.getPropertyValue('--'+k).trim();});
  h.dataset.theme=was;return out;
}
function paintShare(cv,s){
  const W=420,P=18,SKY=148,ROW=44,MAX=150,C=themeColours(s.theme),F=getComputedStyle(document.body).fontFamily;
  const statRows=Math.ceil(s.stats.length/2),groups=s.groups.map(g=>({...g,more:Math.max(0,g.rows.length-MAX),rows:g.rows.slice(0,MAX)}));
  const H=SKY+(statRows?statRows*42+22:0)+groups.reduce((n,g)=>n+38+g.rows.length*ROW+(g.more?24:0),0)+40,k=Math.min(3,16000/H);
  cv.width=Math.round(W*k);cv.height=Math.round(H*k);
  const x=cv.getContext('2d');x.scale(k,k);x.textBaseline='alphabetic';
  // Returns the width drawn; text that is too long ends in dots.
  const text=(str,px,py,{size=13,w=400,c=C.text,right,max=W-P*2}={})=>{
    x.font=`${w} ${size}px ${F}`;x.fillStyle=c;let t=String(str);
    if(x.measureText(t).width>max){while(t.length>1&&x.measureText(t+'\u2026').width>max)t=t.slice(0,-1);t=t.trimEnd()+'\u2026';}
    x.textAlign=right?'right':'left';x.fillText(t,px,py);return x.measureText(t).width;
  };
  const rule=y=>{x.fillStyle=C.line;x.fillRect(P,y,W-P*2,1);},tone=(t,d)=>C[t]||d;
  x.fillStyle=C.bg;x.fillRect(0,0,W,H);
  const g=x.createLinearGradient(0,0,0,SKY);g.addColorStop(0,C.sky1);g.addColorStop(.6,C.sky2);g.addColorStop(1,C.sky3);
  x.fillStyle=g;x.fillRect(0,0,W,SKY);
  const hill=(path,sx,sy,dx,dy,fill,line)=>{x.save();x.beginPath();x.rect(0,0,W,SKY+1);x.clip();x.translate(dx,dy);x.scale(sx,sy);const p=new Path2D(path);x.fillStyle=fill;x.fill(p);x.restore();
    if(line){x.save();x.translate(dx,dy);const q=new Path2D();q.addPath(new Path2D(line),new DOMMatrix([sx,0,0,sy,0,0]));x.beginPath();x.rect(-dx,-dy,W,SKY);x.clip();x.strokeStyle=C['accent-fill'];x.lineWidth=2;x.lineJoin='round';x.stroke(q);x.restore();}};
  hill(RIDGES.mid.sil,.62,.36,-150,SKY-104,C.mid);
  hill(FRONT_RIDGE+'V140H-1400z',.42,.5,150,SKY-54,C.bg,FRONT_RIDGE);
  text('Paisafolio',W-P,29,{size:12,w:600,c:C.text2,right:true});
  text(s.title,P,30,{size:17,w:600,max:W-P*2-80});text(s.sub+(s.sub?' \u00b7 ':'')+formatDate(todayStr()),P,47,{size:12,c:C.text2});
  text(s.lead[0],P,78,{size:12,c:C.text2});const lw=text(s.lead[1],P,104,{size:27,w:600,c:tone(s.lead[2],C.text)});
  if(s.lead[3])text(s.lead[3],P+lw+10,104,{size:12,c:C.text2});
  let y=SKY+8;
  s.stats.forEach(([l,v,t],i)=>{const cx=P+i%2*(W/2-P/2),cy=y+Math.floor(i/2)*42;if(i>1&&i%2===0)rule(cy);
    text(l,cx,cy+17,{size:11.5,c:C.text3});text(v,cx,cy+34,{size:14,w:600,c:tone(t,C.text),max:W/2-P*1.5});});
  if(statRows)y+=statRows*42+14;
  groups.forEach(gr=>{
    text(gr.title,P,y+24,{size:14,w:600});y+=36;
    gr.rows.forEach((r,i)=>{
      if(i)rule(y);
      const two=!!r.sub,aw=Math.max(text(r.amt,W-P,y+(r.amtSub?18:26),{size:13.5,w:600,c:tone(r.tone,C.text),right:true}),r.amtSub?text(r.amtSub,W-P,y+34,{size:11.5,c:tone(r.subTone,C.text3),right:true}):0),max=W-P*2-aw-12;
      text(r.name,P,y+(two?18:26),{size:13.5,w:500,max});if(two)text(r.sub,P,y+34,{size:11.5,c:tone(r.subTone2,C.text3),max});
      y+=ROW;
    });
    if(gr.more){text('and '+gr.more+' earlier',P,y+16,{size:11.5,c:C.text3});y+=24;}
    y+=2;
  });
}
