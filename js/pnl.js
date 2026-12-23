// DAILY PROFIT AND LOSS
// pnl(day) = value(day) - value(day-1) - (bought - sold). Interest and dividends
// count as earnings. Days without a real reading are absent.
function pnlScopeAssets(scope){
  const all=state.assets||[];
  if(!scope||scope==='all')return all;
  if(scope.indexOf('asset:')===0){const id=scope.slice(6);return all.filter(a=>a&&a.id===id);}
  return all.filter(a=>a&&a.category===scope);
}
function pnlScopeLabel(scope){
  if(!scope||scope==='all')return 'Everything';
  if(scope.indexOf('asset:')===0){
    const a=(state.assets||[]).find(x=>x&&x.id===scope.slice(6));
    return a?stripParens(a.name):'Holding';
  }
  return catLabel(scope);
}
// [{date, pnl, value}] for each pair of consecutive readings, oldest first.
function dailyPnlSeries(scope){
  const list=pnlScopeAssets(scope);
  if(!list.length)return [];
  const ids=new Set(list.map(a=>a.id));
  const isAll=!scope||scope==='all';
  // Older readings have only the net worth. For scope 'all' the holdings are recovered
  // as net worth - owed to you + what you owe, with debts replayed for that day.
  const valOf=p=>{
    if(p.assets){let v=0;ids.forEach(id=>{v+=num(p.assets[id]);});return v;}
    if(!isAll)return null;
    const k=nwDayKey(p.date);
    const t=debtTotalsAsOf(k);
    return num(p.netWorth)-t.owed+t.iowe;
  };
  const hist=(state.pnlHistory||[]).filter(p=>p&&nwDayKey(p.date)&&(p.assets||isAll))
    .slice().sort((a,b)=>a.date<b.date?-1:1);
  if(hist.length<2)return [];
  // Ledger moves for these holdings: dated d, typed in on day c.
  const moves=[];
  (state.transactions||[]).forEach(t=>{
    if(!t||t.txType==='income'||!ids.has(t.assetId))return;
    const d=nwDayKey(t.date);if(!d)return;
    moves.push({a:t.assetId,d,c:txEntryDay(t),v:t.txType==='sell'?-num(t.amount):num(t.amount)});
  });
  const out=[];
  for(let i=1;i<hist.length;i++){
    const cur=hist[i],prv=hist[i-1],k=nwDayKey(cur.date),pk=nwDayKey(prv.date);
    const v=valOf(cur),prev=valOf(prv);
    if(v==null||prev==null)continue;
    if(cur.assets&&prv.assets){
      // A holding changed by entries typed in after the earlier reading has no known
      // move for this day, so it is left out rather than counted as a gain.
      const skip=new Set(),fl={};
      moves.forEach(m=>{
        if(m.d<=pk&&m.c&&m.c>pk)skip.add(m.a);
        else if(m.d>pk&&m.d<=k)fl[m.a]=(fl[m.a]||0)+m.v;
      });
      let pnl=0;
      ids.forEach(id=>{
        if(skip.has(id))return;
        if(!(id in prv.assets)&&!(id in fl))return;
        pnl+=num(cur.assets[id])-num(prv.assets[id])-num(fl[id]);
      });
      out.push({date:k,pnl,value:v});
    }else{
      let fl=0;moves.forEach(m=>{if(m.d>pk&&m.d<=k)fl+=m.v;});
      out.push({date:k,pnl:v-prev-fl,value:v});
    }
  }
  return out;
}
// A month of it, keyed by day, for the calendar.
function pnlByDayMap(series){
  const m=new Map();
  (series||[]).forEach(p=>{if(p&&p.date)m.set(p.date,p);});
  return m;
}
// Compact, symbol-free figure for a ~40px calendar cell.
function pnlCellNum(v){
  if(state.settings.hideBalance)return '••';
  const a=Math.abs(num(v)*getCurrRate(currentCurrency.code));
  if(LAKH_CRORE_CCY.has(currentCurrency.code)){
    if(a>=1e7)return (a/1e7).toFixed(1)+'Cr';
    if(a>=1e5)return (a/1e5).toFixed(1)+'L';
  }else if(a>=1e6)return (a/1e6).toFixed(1)+'M';
  if(a>=1e3)return (a/1e3).toFixed(1)+'K';
  return a<10?a.toFixed(2):a.toFixed(0);
}
// The card: one component, three scopes (all, category, one holding), shown as a
// month calendar or daily bars.
let pnlCalView='cal';        // 'cal' | 'bar'
let pnlCalScope='all';
let pnlCalMonth=null;        // its own anchor, browsing here moves nothing else
let pnlCalPicked=null;
let pnlCalHost=null;         // which card is on screen: 'dash' or an asset id
function pnlCalAnchor(){
  if(!pnlCalMonth){const n=new Date();pnlCalMonth=new Date(n.getFullYear(),n.getMonth(),1);}
  return pnlCalMonth;
}
function setPnlCalView(v){
  pnlCalView=v==='bar'?'bar':'cal';
  try{localStorage.setItem('pf_pnlcal_view',pnlCalView);}catch(e){}
  haptic('tap');renderPnlCal();
}
function setPnlCalScope(sc){pnlCalScope=sc;pnlCalPicked=null;haptic('tap');renderPnlCal();}
function shiftPnlCal(delta){
  const a=pnlCalAnchor();
  pnlCalMonth=new Date(a.getFullYear(),a.getMonth()+delta,1);
  pnlCalPicked=null;haptic('tap');renderPnlCal();
}
function pickPnlDay(key){
  pnlCalPicked=(pnlCalPicked===key)?null:key;
  haptic('tap');renderPnlCal();
}
// Bars follow the page's range pills.
function pnlRangeDays(){
  const r=currentPnlRange||'1M';
  return {'1D':2,'1W':7,'1M':30,'3M':90,'6M':180,'1Y':365,'5Y':1825,'ALL':100000,'all':100000}[r]
    ||{'1d':2,'1w':7,'1m':30,'3m':90,'6m':180,'1y':365,'5y':1825}[String(r).toLowerCase()]||30;
}
// The card is one node moved between the dashboard and an asset sheet.
// Move it back before the sheet rebuilds, or it is destroyed with the markup.
function parkPnlCal(){
  const card=el('pnlCalCard'),home=el('pnlCalHome');
  if(!card||!home)return;
  if(card.parentElement!==home)home.appendChild(card);
  card.classList.remove('ad-pnl-cal');
  if(pnlCalHost!=='dash'){pnlCalHost='dash';pnlCalScope='all';pnlCalPicked=null;}
}
function mountPnlCal(where,assetId){
  const card=el('pnlCalCard');if(!card)return;
  if(where==='asset'){
    const slot=el('adPnlCalSlot');
    if(!slot){card.hidden=true;return;}
    if(card.parentElement!==slot)slot.appendChild(card);
    card.classList.add('ad-pnl-cal');
    if(pnlCalHost!==assetId){pnlCalHost=assetId;pnlCalPicked=null;}
    pnlCalScope='asset:'+assetId;
  }else{
    // Don't pull the card out of an open asset sheet.
    const m=el('assetDetailModal');
    if(m&&m.classList.contains('open')&&card.closest('#adPnlCalSlot'))return;
    parkPnlCal();
  }
  card.hidden=!(state.assets||[]).length;
  if(!card.hidden)renderPnlCal();
}
function renderPnlCal(){
  const card=el('pnlCalCard');if(!card||card.hidden)return;
  const scope=pnlCalScope;
  const series=dailyPnlSeries(scope);
  const byDay=pnlByDayMap(series);

  // Scope chips: everything, then each kind of holding that actually exists.
  const chips=el('pnlCalScopes');
  if(chips){
    const cats=CAT_ORDER.filter(c=>(state.assets||[]).some(a=>a&&a.category===c));
    chips.innerHTML=`<button class="pnl-scope${scope==='all'?' on':''}" onclick="setPnlCalScope('all')">Everything</button>`
      +cats.map(c=>`<button class="pnl-scope${scope===c?' on':''}" onclick="setPnlCalScope('${jsAttr(c)}')">${esc(catLabel(c))}</button>`).join('');
    chips.hidden=pnlCalHost!=='dash';
  }

  const segCal=el('pnlCalSegCal'),segBar=el('pnlCalSegBar');
  if(segCal)segCal.className=pnlCalView==='cal'?'on':'';
  if(segBar)segBar.className=pnlCalView==='bar'?'on':'';

  // The headline: the picked day, or the most recent one there is a reading for.
  const latest=series.length?series[series.length-1]:null;
  const shown=(pnlCalPicked&&byDay.get(pnlCalPicked))||latest;
  const dEl=el('pnlCalDate'),vEl=el('pnlCalVal');
  if(dEl)dEl.textContent=shown?formatDate(shown.date):'—';
  if(vEl){
    vEl.textContent=shown?((shown.pnl>=0?'+':'−')+fmt(Math.abs(shown.pnl))):'—';
    vEl.style.color=!shown?'var(--text3)':shown.pnl>0?'var(--green)':shown.pnl<0?'var(--red)':'var(--text)';
  }

  const cal=pnlCalView==='cal';
  el('pnlCalGrid').hidden=el('pnlCalNav').hidden=!cal;
  el('pnlCalBarWrap').hidden=cal;

  const empty=el('pnlCalEmpty');
  if(!series.length){
    // Four distinct empty states: no history, no per-holding values, only one detailed
    // day, or no movement.
    const days=(state.pnlHistory||[]).length;
    const isAll=!scope||scope==='all';
    // 'all' works from net worth, so only days can be missing.
    const detailed=isAll?days
      :(state.pnlHistory||[]).filter(p=>p&&p.assets&&Object.keys(p.assets).length).length;
    if(empty){empty.hidden=false;
      empty.textContent=days<2
        ? 'Two days of readings and this fills in. One is taken every couple of hours the app is open, and in between if snapshots are set up.'
        : detailed<2
          ? (detailed===1
              ? 'One day so far carries a value for each holding, which is what this is worked out from. Tomorrow gives it something to compare against.'
              : 'This is worked out from a value per holding, which readings only started carrying recently. It fills in once two days have one.')
          : !pnlScopeAssets(scope).length
            ? 'You are not holding anything in '+pnlScopeLabel(scope)+'.'
            : 'Nothing moved in '+pnlScopeLabel(scope)+' on the days recorded so far.';}
    if(dEl)dEl.textContent='';
    if(vEl)vEl.textContent='';
    ['pnlCalGrid','pnlCalNav','pnlCalBarWrap'].forEach(id=>{el(id).hidden=true;});
    el('pnlCalFoot').innerHTML='';
    return;
  }
  if(empty)empty.hidden=true;

  if(pnlCalView==='cal')renderPnlCalGrid(byDay);
  else renderPnlCalBars(series);
}
function renderPnlCalGrid(byDay){
  const grid=el('pnlCalGrid');if(!grid)return;
  const a=pnlCalAnchor(),y=a.getFullYear(),m=a.getMonth();
  const dim=new Date(y,m+1,0).getDate();
  const lead=new Date(y,m,1).getDay();
  const todayKey=todayStr();
  const lbl=el('pnlCalMonth');
  if(lbl)lbl.textContent=a.toLocaleDateString(dfLocale(),{month:'long',year:y===new Date().getFullYear()?undefined:'numeric'});
  const nx=el('pnlCalNext');
  if(nx){const now=new Date();const future=y>now.getFullYear()||(y===now.getFullYear()&&m>=now.getMonth());
    nx.disabled=future;}

  // The month's biggest move sets the colour scale.
  let peak=0;
  for(let d=1;d<=dim;d++){const p=byDay.get(dayKey(new Date(y,m,d)));if(p)peak=Math.max(peak,Math.abs(p.pnl));}

  const DOW=['Su','Mo','Tu','We','Th','Fr','Sa'];
  let html='<div class="hcal-dow">'+DOW.map(d=>`<span>${d}</span>`).join('')+'</div><div class="hcal-days">';
  for(let i=0;i<lead;i++)html+='<div class="hcal-pad"></div>';
  let up=0,down=0,sum=0;
  for(let d=1;d<=dim;d++){
    const key=dayKey(new Date(y,m,d));
    const p=byDay.get(key);
    let cls='hcal-day pnl-day',style='';
    if(p){
      sum+=p.pnl;
      if(p.pnl>0)up++;else if(p.pnl<0)down++;
      const mag=peak>0?Math.min(1,Math.abs(p.pnl)/peak):0;
      if(Math.abs(p.pnl)>=0.005){
        cls+=' has '+(p.pnl>0?'up':'dn');
        style=`--fill:${(0.22+mag*0.78).toFixed(2)}`;
      }else cls+=' flat';
    }else cls+=' nodata';
    if(key===todayKey)cls+=' today';
    if(pnlCalPicked===key)cls+=' picked';
    const amt=p?((p.pnl>=0?'+':'−')+pnlCellNum(p.pnl)):'';
    const label=p?(key+' '+(p.pnl>=0?'up ':'down ')+fmt(Math.abs(p.pnl))):(key+', no reading');
    html+=`<button type="button" class="${cls}" style="${style}" data-key="${key}" ${p?'':'disabled'}
      onclick="pickPnlDay('${jsAttr(key)}')" aria-label="${esc(label)}">
      <span class="hcal-n">${d}</span>
      ${p?`<span class="pnl-d-amt">${esc(amt)}</span>`:''}
    </button>`;
  }
  html+='</div>';
  grid.innerHTML=html;

  const foot=el('pnlCalFoot');
  if(foot){
    const col=sum>0?'var(--green)':sum<0?'var(--red)':'var(--text)';
    foot.innerHTML=`<div class="pnl-foot-cell"><b style="color:${col}">${sum>=0?'+':'−'}${fmt(Math.abs(sum))}</b><span>this month</span></div>`
      +`<div class="pnl-foot-cell"><b style="color:var(--green)">${up}</b><span>up ${up===1?'day':'days'}</span></div>`
      +`<div class="pnl-foot-cell"><b style="color:var(--red)">${down}</b><span>down ${down===1?'day':'days'}</span></div>`;
  }
}
let pnlCalChart=null;
function renderPnlCalBars(series){
  const c=el('pnlCalBarChart');if(!c||!window.Chart)return;
  const days=pnlRangeDays();
  const pts=series.slice(-Math.max(2,days));
  if(pnlCalChart){try{pnlCalChart.destroy();}catch(e){}pnlCalChart=null;}
  const T=chartTheme(),grid=cssVar('--line');
  pnlCalChart=new Chart(c.getContext('2d'),{
    type:'bar',
    data:{labels:pts.map(p=>p.date),
      datasets:[{data:pts.map(p=>p.pnl),
        backgroundColor:pts.map(p=>p.pnl>=0?T.green:T.red),
        borderRadius:4,maxBarThickness:22,barPercentage:.78,categoryPercentage:.92}]},
    options:{responsive:true,maintainAspectRatio:false,animation:{duration:motionOff()?0:420},
      plugins:{legend:{display:false},tooltip:{displayColors:false,
        callbacks:{title:it=>formatDate(it[0].label),
          label:it=>(it.raw>=0?'+':'−')+fmt(Math.abs(it.raw))}}},
      scales:{
        x:{grid:{display:false},border:{display:false},
          ticks:{color:T.text3,maxRotation:0,autoSkip:true,maxTicksLimit:4,
            callback:function(v){return fmtDayShort(this.getLabelForValue(v));}}},
        y:{grid:{color:grid},border:{display:false},
          ticks:{color:T.text3,maxTicksLimit:5,
            callback:v=>compactNum(num(v)*getCurrRate(currentCurrency.code))}}}}
  });
  const foot=el('pnlCalFoot');
  if(foot){
    const sum=pts.reduce((t,p)=>t+p.pnl,0);
    const up=pts.filter(p=>p.pnl>0).length,down=pts.filter(p=>p.pnl<0).length;
    const best=pts.reduce((b,p)=>!b||p.pnl>b.pnl?p:b,null);
    const col=sum>0?'var(--green)':sum<0?'var(--red)':'var(--text)';
    foot.innerHTML=`<div class="pnl-foot-cell"><b style="color:${col}">${sum>=0?'+':'−'}${fmt(Math.abs(sum))}</b><span>over ${plural(pts.length,'day')}</span></div>`
      +`<div class="pnl-foot-cell"><b style="color:var(--green)">${up}</b><span>up</span></div>`
      +`<div class="pnl-foot-cell"><b style="color:var(--red)">${down}</b><span>down</span></div>`
      +(best&&best.pnl>0?`<div class="pnl-foot-cell"><b style="color:var(--green)">+${pnlCellNum(best.pnl)}</b><span>best day</span></div>`:'');
  }
}
