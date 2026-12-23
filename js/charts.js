// CHART HELPERS shared by every Chart.js chart.
if(window.Chart){const d=Chart.defaults;d.elements.line.cubicInterpolationMode='monotone';d.font.size=12;d.maintainAspectRatio=false;}
// Canvas text needs real values, so read the tokens when a chart is drawn.
function chartTheme(){Chart.defaults.font.family=getComputedStyle(document.body).fontFamily;Chart.defaults.color=cssVar('--text3');return themeColors();}
// Hairline under the finger or pointer.
const sharedCrosshairPlugin={id:'crosshair',afterDraw(chart){if(chart._hoverX==null)return;const{ctx,chartArea:{top,bottom}}=chart;ctx.save();ctx.globalAlpha=.4;ctx.strokeStyle=cssVar('--text');ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(chart._hoverX,top);ctx.lineTo(chart._hoverX,bottom);ctx.stroke();ctx.restore();}};
// Fit the axis to the data with padding (sparklines only; bars keep zero).
function paddedYRange(values,padRatio){
  const nums=(values||[]).filter(Number.isFinite);
  if(!nums.length)return {};
  const min=Math.min(...nums),max=Math.max(...nums);
  // A flat line still needs somewhere to sit: centre it.
  const pad=min===max?Math.abs(min)*.05||1:(max-min)*(padRatio||.18);
  return {min:min-pad,max:max+pad};
}
function fmtTipDate(iso,withTime){
  const d=new Date(iso);
  if(isNaN(d))return String(iso||'');
  const day=d.toLocaleDateString(dfLocale(),{month:'short',day:'numeric',year:'numeric'});
  return withTime?day+' · '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):day;
}
// '12 Nov', or '12 Nov 2025' when the year is not this one.
function fmtDayShort(iso,year){
  const d=new Date(String(iso).length===10?iso+'T12:00:00':iso);if(isNaN(d))return String(iso||'');
  return d.toLocaleDateString(dfLocale(),{day:'numeric',month:'short',year:year||d.getFullYear()!==new Date().getFullYear()?'numeric':undefined});
}
// Exact chart amount, masked when balances are hidden.
function tipAmt(x,d){return state.settings.hideBalance?'••••':x.toFixed(d);}
// Axis amounts: same units as fmt(), trailing zeros dropped (80L, 1.32Cr).
function compactNum(v){
  if(state.settings.hideBalance)return '••';
  const a=Math.abs(v),s=v<0?'-':'',S=(x,d=2)=>s+String(+x.toFixed(d));
  if(LAKH_CRORE_CCY.has(currentCurrency.code)){if(a>=1e7)return S(a/1e7)+'Cr';if(a>=1e5)return S(a/1e5)+'L';}
  else{if(a>=1e9)return S(a/1e9)+'B';if(a>=1e6)return S(a/1e6)+'M';}
  return a>=1e3?S(a/1e3,1)+'K':s+a.toFixed(0);
}
// Read-out for a Chart.js tooltip: the value, its date, and the change that day and since the start.
function buildHoverTooltip(ctx,tooltipElId,labelForIndex,opts){
  const t=el(tooltipElId);if(!t)return;
  const m=ctx.tooltip,p=m.dataPoints;
  if(m.opacity===0){t.classList.remove('show');return;}
  if(!p||!p.length)return;
  const o=opts||{},i=p[0].dataIndex,val=p[0].parsed.y,raw=labelForIndex(i)||'',series=o.series||[];
  // Time of day only on 1D.
  const withTime=o.withTime!==undefined?o.withTime:currentPnlRange==='1d';
  const change=(label,from)=>{
    if(!Number.isFinite(from))return '';
    const d=val-from;
    if(Math.abs(d)<.005)return '';
    const pct=from!==0?` (${signedPct(d/Math.abs(from)*100,2)})`:'';
    return `<div class="tip-row"><span>${esc(label)}</span><b class="${d>=0?'up':'dn'}">${signed(d)}${pct}</b></div>`;
  };
  let rows='';
  // Flat days say so once instead of +0.00.
  if(i>0&&Number.isFinite(series[i-1]))rows=change('That day',series[i-1])||'<div class="tip-row"><span>That day</span><b>no change</b></div>';
  if(i>0)rows+=change(o.sinceLabel||'Since start',series[0]);
  t.innerHTML=`<div class="tip-val">${fmt(val)}</div>`+(raw?`<div class="tip-date">${esc(fmtTipDate(raw,withTime))}</div>`:'')+(rows?`<div class="tip-rows">${rows}</div>`:'');
  t.classList.add('show');
  // Above the point, clamped inside the chart; flips below when there is no room.
  const host=t.parentElement;if(!host)return;
  const hw=host.clientWidth,hh=host.clientHeight,tw=t.offsetWidth||110,th=t.offsetHeight||30;
  t.style.left=Math.max(tw/2+4,Math.min(m.caretX,hw-tw/2-4))+'px';
  // May overflow the chart onto the card rather than clip.
  const card=host.closest('.card,.chart-card')||host,room=host.getBoundingClientRect().top-card.getBoundingClientRect().top,above=m.caretY-th-10;
  t.style.top=(above>=-room+4?above:Math.min(hh-th-2,m.caretY+12))+'px';
}
// Skip rebuilding a chart when its data has not changed.
const _chartSig={};
// Round before signing: accruing interest changes values every millisecond.
function chartSigNum(v){return Math.round(num(v));}
function chartUnchanged(key,sig){if(_chartSig[key]===sig)return true;_chartSig[key]=sig;return false;}
function invalidateCharts(){for(const k in _chartSig)delete _chartSig[k];_chartGen++;}

// THE WINDOW shared by the Home ridge and its change figure. 'ytd' is kept for devices that still have it selected.
function rangeCutDate(range){
  const now=new Date(),cut=new Date();
  switch(range){
    case '1d':cut.setDate(now.getDate()-1);break;
    case '7d':cut.setDate(now.getDate()-7);break;
    case '30d':cut.setDate(now.getDate()-30);break;
    case '3m':case '6m':  // clamp the day: 31 May minus 3 months is 28 Feb, not 3 Mar
      cut.setDate(1);cut.setMonth(now.getMonth()-(range==='3m'?3:6));
      cut.setDate(Math.min(now.getDate(),new Date(cut.getFullYear(),cut.getMonth()+1,0).getDate()));break;
    case 'ytd':cut.setMonth(0);cut.setDate(1);break;
    case '1y':cut.setFullYear(now.getFullYear()-1);break;
    case '5y':cut.setFullYear(now.getFullYear()-5);break;
    case 'custom':return customFromDate?new Date(customFromDate):null;
    default:return null;  // 'all'
  }
  return cut;
}
function rangeLabel(range){
  return {'1d':'today','7d':'past week','30d':'past 30 days','3m':'past 3 months','6m':'past 6 months','ytd':'year to date',
    '1y':'past year','5y':'past 5 years','all':'all time','custom':'selected range'}[range]||'';
}

// DEFERRED CHARTS
// Charts build when they come near the viewport (400px ahead), not all on page open.
let _chartGen=0,_deferObserver=null;
const _deferSlots=new Map();
function runDeferred(slot){slot.gen=_chartGen;try{slot.fn();}catch(e){console.warn('[chart]',e);}}
function deferObserver(){
  if(_deferObserver||typeof IntersectionObserver==='undefined')return _deferObserver;
  _deferObserver=new IntersectionObserver(entries=>entries.forEach(en=>{
    const slot=en.isIntersecting&&_deferSlots.get(en.target);
    if(slot&&slot.gen!==_chartGen)runDeferred(slot);
  }),{rootMargin:'400px 0px',threshold:0});
  return _deferObserver;
}
// Build now if on screen, else when close. `redraw` runs it again even in the same generation.
function deferChart(node,fn,redraw){
  const ob=node&&deferObserver();
  if(!ob){runDeferred({fn});return;}
  const slot=_deferSlots.get(node);
  if(slot){slot.fn=fn;if(redraw)slot.gen=-1;}
  else{_deferSlots.set(node,{fn,gen:-1});ob.observe(node);}
}
// The observer only fires on crossings, so draw what is already near the screen.
function drawVisibleDeferred(){
  if(!_deferObserver)return;
  _deferSlots.forEach((slot,node)=>{
    if(!node.isConnected){_deferSlots.delete(node);return;}
    // Measure the card: a canvas hidden for lack of data has no size.
    const r=(node.closest('.chart-card')||node).getBoundingClientRect();
    if(slot.gen!==_chartGen&&r.bottom>-400&&r.top<innerHeight+400&&r.width>0)runDeferred(slot);
  });
}

// Runs once, the first time a node is properly in view.
let _seenObserver=null;
const _seenFns=new Map();
function whenSeen(node,fn){
  if(motionOff()||typeof IntersectionObserver==='undefined'){fn();return;}
  if(!_seenObserver)_seenObserver=new IntersectionObserver(entries=>entries.forEach(en=>{
    const f=en.isIntersecting&&_seenFns.get(en.target);if(!f)return;
    _seenObserver.unobserve(en.target);_seenFns.delete(en.target);f();
  }),{rootMargin:'99999px 0px -22% 0px'});  // anything already scrolled past counts
  _seenFns.set(node,fn);_seenObserver.observe(node);
}

// PLOTS: one look for charts over time. The box around the canvas is read by finger, pointer or
// arrow keys; the data draws once when first seen and glides when it changes.
// drawPlot(id,{name,xs,sets,read,bars,stacked,step,zero})
//   xs    day numbers on a true time axis, or 'YYYY-MM' months when bars
//   sets  [{data,color,fill,to,dash,quiet,dot,tag}]  to: what the fill reaches, quiet: no reading dot
//   read  i => {title,val,cls,rows:[[color,label,value]]}
const _plots=new Map(),_plotSeen=new Set();
function dayNum(k){return Date.parse(k+'T00:00:00Z')/864e5;}
function numDay(n){return ymdUTC(new Date(n*864e5));}
// Month starts across the axis, at a step that leaves room for each label; days when it is short.
function dayTicks(min,max,room){
  const out=[],a=new Date(min*864e5),months=(max-min)/30.4;
  if(months<2.2){const n=Math.max(2,Math.min(room,4)),s=Math.max(1,Math.round((max-min)/(n-1)));for(let d=max;d>=min;d-=s)out.unshift(d);return out;}
  const step=[1,2,3,6,12,24,60].find(s=>months/s<=room)||120;
  for(let m=a.getUTCFullYear()*12+a.getUTCMonth();;m++){
    const d=Date.UTC(Math.floor(m/12),m%12,1)/864e5;
    if(d>max)return out;
    if(d>=min&&m%step===0)out.push(d);
  }
}
// Round amounts inside the axis, about four of them.
function roundTicks(min,max){
  const raw=(max-min)/4,p=Math.pow(10,Math.floor(Math.log10(raw))),step=[1,2,2.5,5,10].map(m=>m*p).find(s=>s>=raw*.85)||raw,out=[];
  if(!(raw>0))return [min];
  for(let k=Math.ceil(min/step);k*step<=max;k++)out.push(k*step);
  return out;
}
function monthTick(y,m,first){const s=new Date(y,m,1).toLocaleDateString(dfLocale(),{month:'short'});return first||m===0?[s,String(y)]:s;}
const plotLayer={id:'plotLayer',
  beforeDatasetsDraw(ch){
    if(!ch.$o)return;
    const c=ch.ctx,a=ch.chartArea,p=ch.$p;
    if(ch.$at>=0){c.save();c.globalAlpha=.4;c.fillStyle=cssVar('--text');c.fillRect(Math.round(plotX(ch,ch.$at)),a.top,1,a.bottom-a.top);c.restore();}
    if(p>=1)return;
    c.save();
    if(ch.$o.bars){const y=ch.scales.y.getPixelForValue(0);c.translate(0,y);c.scale(1,p);c.translate(0,-y);}
    else{c.beginPath();c.rect(0,0,a.left+(a.right-a.left)*p,ch.height);c.clip();}
  },
  afterDatasetsDraw(ch){
    if(!ch.$o)return;
    const c=ch.ctx,at=ch.$at;
    if(ch.$p<1){c.restore();if(ch.$p<.98)return;}
    const point=(k,i)=>{const e=ch.getDatasetMeta(k).data[i];return e&&!e.skip&&Number.isFinite(e.y)?e:null;};
    const dot=(e,col)=>{c.beginPath();c.arc(e.x,e.y,6,0,7);c.fillStyle=cssVar('--card');c.fill();c.beginPath();c.arc(e.x,e.y,4,0,7);c.fillStyle=col;c.fill();};
    ch.$o.sets.forEach((s,k)=>{
      if(ch.$o.bars||s.quiet)return;
      let last=s.data.length-1;while(last>=0&&s.data[last]==null)last--;
      const e=point(k,last);
      if(s.dot&&at<0&&e&&e.x<=ch.chartArea.right+1)dot(e,s.color);
      if(s.tag&&at<0&&e){
        c.save();c.font=`500 12px ${Chart.defaults.font.family}`;c.textAlign='right';c.textBaseline=s.below?'top':'bottom';
        c.lineJoin='round';c.lineWidth=4;c.strokeStyle=cssVar('--card');c.fillStyle=cssVar('--text2');
        const y=e.y+(s.below?9:-8);c.strokeText(s.tag,e.x,y);c.fillText(s.tag,e.x,y);c.restore();
      }
      if(at>=0&&s.data[at]!=null&&point(k,at))dot(point(k,at),s.color);
    });
  }};
function plotX(ch,i){return ch.scales.x.getPixelForValue(ch.$o.bars?i:ch.$o.xs[i]);}
// Read the plot at index i; -1 puts it away.
function plotAt(ch,i){
  const box=ch.canvas.parentElement;let t=box.querySelector('.chart-tooltip');
  if(i===ch.$at)return;
  ch.$at=i;ch.draw();
  if(!t){t=document.createElement('div');t.className='chart-tooltip';t.setAttribute('aria-hidden','true');box.append(t);}
  t.classList.toggle('show',i>=0);
  if(i<0)return;
  const r=ch.$o.read(i),W=box.clientWidth,x=plotX(ch,i);
  t.innerHTML=(r.val?`<div class="tip-val ${r.cls||''}">${esc(r.val)}</div>`:'')+`<div class="tip-date">${esc(r.title)}</div>`
    +(r.rows&&r.rows.length?`<div class="tip-rows">${r.rows.map(([c,l,v])=>`<div class="tip-row"><span>${c?`<i style="--c:${c}"></i>`:''}${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>`:'');
  // Beside the hairline where there is room; on a narrow plot above it, clear of the finger and the data.
  const w=t.offsetWidth,h=t.offsetHeight,over=W<480,bar=el('repJump');
  const left=over?x-w/2:x+w+18<W?x+12:x-w-12,roof=bar?bar.getBoundingClientRect().bottom+6-box.getBoundingClientRect().top:0;
  t.style.transform=`translate(${Math.max(0,Math.min(W-w,left)).toFixed(0)}px,${(over?Math.max(-h-2,roof):0).toFixed(0)}px)`;
  plotSay(ch,i,r);
}
function plotSay(ch,i,r){
  const box=ch.canvas.parentElement;
  box.setAttribute('aria-valuenow',i);
  box.setAttribute('aria-valuetext',[r.title,r.val,...(r.rows||[]).map(x=>x[1]+' '+x[2])].filter(Boolean).join(', '));
}
function bindPlot(box,id){
  if(box._plot)return;box._plot=true;
  let down=false,timer=0;
  const live=()=>_plots.get(id),off=()=>{clearTimeout(timer);const c=live();if(c)plotAt(c,-1);};
  const read=e=>{
    const c=live();if(!c)return;clearTimeout(timer);
    const x=e.clientX-box.getBoundingClientRect().left;let at=0,best=1/0;
    c.$o.xs.forEach((v,i)=>{const d=Math.abs(plotX(c,i)-x);if(d<best){best=d;at=i;}});
    plotAt(c,at);
  };
  box.addEventListener('pointerdown',e=>{down=true;read(e);});
  box.addEventListener('pointermove',e=>{if(down||e.pointerType==='mouse')read(e);});
  // A tap leaves the reading up for a moment.
  box.addEventListener('pointerup',e=>{down=false;if(e.pointerType!=='mouse')timer=setTimeout(off,1800);});
  box.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')off();});
  box.addEventListener('pointercancel',()=>{down=false;off();});
  box.addEventListener('blur',off);
  box.addEventListener('keydown',e=>{
    const c=live();if(!c)return;
    const n=c.$o.xs.length-1,i=c.$at<0?n+1:c.$at,big=Math.max(1,Math.round(n/12));
    const to={ArrowLeft:i-1,ArrowRight:i+1,ArrowDown:i-1,ArrowUp:i+1,PageDown:i-big,PageUp:i+big,Home:0,End:n}[e.key];
    if(to===undefined)return;e.preventDefault();plotAt(c,Math.max(0,Math.min(n,to)));
  });
}
function plotData(o){
  const top=c=>{let k=o.sets.length-1;while(k>0&&!o.sets[k].data[c.dataIndex])k--;return k===c.datasetIndex;};
  return o.sets.map((s,k)=>o.bars
    ?{data:s.data,backgroundColor:s.color,maxBarThickness:24,barPercentage:.72,categoryPercentage:1,
      borderRadius:o.stacked?c=>top(c)?4:0:4,borderColor:cssVar('--card'),borderWidth:o.stacked?c=>top(c)?0:{top:2}:0}
    :{data:s.data.map((y,i)=>({x:o.xs[i],y})),borderColor:s.color,borderWidth:s.quiet?0:2,borderDash:s.dash||[],borderCapStyle:'round',borderJoinStyle:'round',
      backgroundColor:s.fill||'transparent',fill:s.fill?s.to:false,stepped:o.step?'before':false,pointRadius:0,pointHoverRadius:0});
}
// A longer or shorter span zooms out of the old view into the new one.
const plotView=ch=>[ch.scales.x.min,ch.scales.x.max,ch.scales.y.min,ch.scales.y.max];
function plotZoom(ch,from){
  const to=plotView(ch),run=ch.$run=(ch.$run||0)+1,t0=performance.now();
  const step=t=>{
    if(ch.$run!==run||!ch.ctx)return;
    const k=Math.min(1,Math.max(0,(t-t0)/480)),e=1-Math.pow(1-k,4);
    ch.$z=k<1?to.map((v,i)=>from[i]+(v-from[i])*e):null;ch.update('none');
    if(k<1)requestAnimationFrame(step);
  };
  step(t0);
}
function drawPlot(id,o){
  const cv=el(id);if(!cv)return;
  const box=cv.parentElement,old=_plots.get(id);
  if(!window.Chart){cv.style.display='none';if(!box.querySelector('.chart-na'))box.insertAdjacentHTML('beforeend','<div class="chart-na">Chart unavailable offline</div>');return;}
  const same=chartUnchanged(id,JSON.stringify([o.xs,o.sets.map(s=>[s.data.map(v=>v==null?null:chartSigNum(v)),s.tag]),currentCurrency.code,!!state.settings.hideBalance]));
  if(old&&same&&old.$gen===_chartGen)return;
  Object.entries({role:'slider',tabindex:0,'aria-label':o.name,'aria-valuemin':0,'aria-valuemax':o.xs.length-1}).forEach(([k,v])=>box.setAttribute(k,v));
  bindPlot(box,id);
  if(old&&old.$gen===_chartGen&&old.data.datasets.length===o.sets.length){
    const view=plotView(old),longer=!o.bars&&old.$o.xs.length!==o.xs.length;
    plotAt(old,-1);old.$o=o;old.$z=null;
    if(o.bars)old.data.labels=o.xs;else Object.assign(old.options.scales.x,{min:o.xs[0],max:o.xs[o.xs.length-1]});
    plotData(o).forEach((d,k)=>Object.assign(old.data.datasets[k],d));
    // On for this change only, so a resize stays instant.
    if(!motionOff()&&!longer)old.options.animation={duration:420,easing:'easeOutQuart'};
    old.update();old.options.animation=false;
    if(longer&&!motionOff())plotZoom(old,view);
    plotSay(old,o.xs.length-1,o.read(o.xs.length-1));return;
  }
  if(old){plotAt(old,-1);old.destroy();}
  const first=o,T=chartTheme(),grid=cssVar('--line'),axis={border:{display:false}};
  const x=o.bars?{type:'category',stacked:!!o.stacked,grid:{display:false},ticks:{color:T.text3,maxRotation:0,autoSkipPadding:8,callback(v,i){const [y,m]=this.getLabelForValue(v).split('-').map(Number);return monthTick(y,m-1,i===0);}}}
    :{type:'linear',min:o.xs[0],max:o.xs[o.xs.length-1],grid:{display:false},afterDataLimits(a){const z=a.chart.$z;if(z){a.min=z[0];a.max=z[1];}},
      afterBuildTicks:a=>{a.ticks=dayTicks(a.min,a.max,Math.max(2,Math.floor(a.width/60))).map(value=>({value}));},
      ticks:{color:T.text3,maxRotation:0,autoSkip:false,callback(v,i){const d=new Date(v*864e5);return this.max-this.min<67?fmtDayShort(numDay(v)):monthTick(d.getUTCFullYear(),d.getUTCMonth(),i===0);}}};
  const ch=new Chart(cv,{type:o.bars?'bar':'line',data:{labels:o.bars?o.xs:undefined,datasets:plotData(o)},plugins:[plotLayer],
    options:{responsive:true,maintainAspectRatio:false,animation:false,events:[],layout:{padding:{top:4,right:o.bars?0:6}},
      plugins:{legend:{display:false},tooltip:{enabled:false}},
      scales:{x:{...axis,...x},y:{...axis,stacked:!!o.stacked,beginAtZero:o.zero!==false,bounds:'data',
        // Air past the data, and more of it where a line carries its name.
        afterDataLimits(a){const z=a.chart.$z;if(z){a.min=z[2];a.max=z[3];return;}const o=a.chart.$o||first,s=ch=>(a.max-a.min)*(o.sets.some(ch)?.16:.06),up=s(s=>s.tag&&!s.below),dn=s(s=>s.below);if(a.max>0||o.zero===false)a.max+=up;if(a.min<0||o.zero===false)a.min-=dn;},
        afterBuildTicks:a=>{a.ticks=roundTicks(a.min,a.max).map(value=>({value}));},
        grid:{drawTicks:false,color:c=>c.tick.value===0?cssVar('--line2'):grid},ticks:{color:T.text3,padding:8,autoSkip:false,callback:v=>compactNum(v).replace('-','\u2212')}}}}});
  Object.assign(ch,{$o:o,$at:-1,$p:1,$gen:_chartGen});
  _plots.set(id,ch);plotSay(ch,o.xs.length-1,o.read(o.xs.length-1));
  if(_plotSeen.has(id)||motionOff()){_plotSeen.add(id);ch.draw();return;}
  ch.$p=0;ch.draw();
  whenSeen(box,()=>{
    _plotSeen.add(id);const t0=performance.now();
    const step=t=>{const c=_plots.get(id),k=Math.min(1,Math.max(0,(t-t0)/900));if(!c)return;c.$p=1-Math.pow(1-k,3);c.draw();if(k<1)requestAnimationFrame(step);};
    requestAnimationFrame(step);
  });
}
