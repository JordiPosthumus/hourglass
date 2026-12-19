'use strict';
let chartRequestKey='';
let _rawChartSvg=null;
let _pinnedSeriesKey=null;
let _chartTooltipEl=null;

const CHART_FOCUS_DEFAULT={topN:'8',search:'',hidePartials:false,compact:true};

function loadChartFocus(){
  try{
    const raw=localStorage.getItem('hourglass.chartFocus.v1');
    if(raw){
      const parsed=JSON.parse(raw);
      return {...CHART_FOCUS_DEFAULT,...parsed};
    }
  }catch{}
  return {...CHART_FOCUS_DEFAULT};
}
function saveChartFocus(state){
  try{localStorage.setItem('hourglass.chartFocus.v1',JSON.stringify(state))}catch{}
}

function getChartFocus(){
  const root=document.getElementById('chartFocusControls');
  if(!root)return loadChartFocus();
  const activeBtn=root.querySelector('[data-top-n][aria-pressed="true"]');
  return {
    topN:activeBtn?activeBtn.dataset.topN:'8',
    search:(document.getElementById('chartModelSearch')?.value||'').trim(),
    hidePartials:!!document.getElementById('chartHidePartials')?.checked,
    compact:!!document.getElementById('chartCompactToggle')?.checked,
  };
}

function matchesSearch(text,query){
  if(!query)return true;
  const hay=(text||'').toLowerCase();
  const terms=query.toLowerCase().split(/\s+/).filter(Boolean);
  return terms.every(t=>hay.includes(t));
}

function getOrCreateTooltip(){
  if(_chartTooltipEl&&document.body.contains(_chartTooltipEl))return _chartTooltipEl;
  const el=document.createElement('div');
  el.id='hgChartTooltip';
  el.className='hg-chart-tooltip';
  el.hidden=true;
  document.body.append(el);
  _chartTooltipEl=el;
  return el;
}

function showChartTooltip(evt,htmlContent){
  const tip=getOrCreateTooltip();
  tip.innerHTML=htmlContent;
  tip.hidden=false;
  const pad=14;
  const vw=window.innerWidth,vh=window.innerHeight;
  const rect=tip.getBoundingClientRect();
  let x=evt.clientX+pad,y=evt.clientY+pad;
  if(x+rect.width>vw-12)x=Math.max(12,evt.clientX-rect.width-pad);
  if(y+rect.height>vh-12)y=Math.max(12,evt.clientY-rect.height-pad);
  tip.style.left=x+'px';
  tip.style.top=y+'px';
}
function hideChartTooltip(){
  if(_chartTooltipEl)_chartTooltipEl.hidden=true;
}

function escHtml(s){
  return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function initializeChartTabs(){
  initializeChartLabelFilter();
  const tabs=[...document.querySelectorAll('[data-chart-view]')];
  const activate=tab=>{
    chartView=tab.dataset.chartView;
    for(const item of tabs){item.setAttribute('aria-selected',String(item===tab));item.tabIndex=item===tab?0:-1}
    document.getElementById('chartPanel').setAttribute('aria-labelledby',tab.id);
    hideChartTooltip();
    renderLiveRun();
  };
  for(const tab of tabs){
    tab.onclick=()=>activate(tab);
    tab.onkeydown=event=>{
      let index=tabs.indexOf(tab);
      if(event.key==='ArrowRight')index=(index+1)%tabs.length;
      else if(event.key==='ArrowLeft')index=(index+tabs.length-1)%tabs.length;
      else if(event.key==='Home')index=0;
      else if(event.key==='End')index=tabs.length-1;
      else return;
      event.preventDefault();tabs[index].focus();activate(tabs[index]);
    };
  }
  const throughput=document.getElementById('liveTps')?.closest('section');
  if(throughput){throughput.id='throughputChartPanel';throughput.hidden=true;document.getElementById('chartPanel').append(throughput)}
  const resultTabs=[...document.querySelectorAll('[data-result-view]')];
  for(const button of resultTabs){button.onclick=()=>{for(const item of resultTabs){item.setAttribute('aria-selected',String(item===button));item.tabIndex=item===button?0:-1;document.getElementById(item.dataset.resultView).hidden=item!==button}};button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=e.key==='Home'?0:e.key==='End'?resultTabs.length-1:(resultTabs.indexOf(button)+(e.key==='ArrowRight'?1:resultTabs.length-1))%resultTabs.length;resultTabs[index].focus();resultTabs[index].click()};}
  const speed=document.getElementById('liveSpeed')?.closest('section');
  if(speed){speed.id='speedChartPanel';speed.hidden=true;document.getElementById('chartPanel').append(speed)}
}

async function loadInlineChart(url){
  const chart=document.getElementById('liveScoreChart');
  const controls=document.getElementById('chartFocusControls');
  if(controls)controls.hidden=!['comparison','ranking','quadrants'].includes(chartView);
  const speed=document.getElementById('speedChartPanel');
  if(speed)speed.hidden=chartView!=='speed';
  const throughput=document.getElementById('throughputChartPanel');if(throughput)throughput.hidden=chartView!=='throughput';
  if(['speed','throughput'].includes(chartView)){chart.hidden=true;document.getElementById('liveScoreChartNotice').hidden=true;chartRequestKey='';_rawChartSvg=null;return}
  if(chartRequestKey===url&&_rawChartSvg){renderFilteredChart();return}
  chartRequestKey=url;
  try{
    const response=await fetch(url);if(!response.ok)throw Error('Chart unavailable');
    const doc=new DOMParser().parseFromString(await response.text(),'image/svg+xml');
    if(chartRequestKey!==url)return;
    const svg=doc.documentElement;
    if(svg.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid chart');
    svg.querySelectorAll('script,foreignObject,iframe,object').forEach(x=>x.remove());
    for(const node of [svg,...svg.querySelectorAll('*')])for(const attr of [...node.attributes]){
      if(/^on/i.test(attr.name)||/href$/i.test(attr.name))node.removeAttribute(attr.name);
    }
    _rawChartSvg=document.importNode(svg,true);
    chart.hidden=false;
    document.getElementById('liveScoreChartNotice').hidden=true;
    renderFilteredChart();
  }catch(error){
    if(chartRequestKey!==url)return;
    chartRequestKey='';_rawChartSvg=null;chart.hidden=true;
    const notice=document.getElementById('liveScoreChartNotice');notice.hidden=false;notice.textContent='The chart could not load. It will retry automatically.';
  }
}

function initializeChartLabelFilter(){
  const saved=loadChartFocus();
  const bar=document.createElement('div');
  bar.id='chartFocusControls';
  bar.className='hg-focus-bar';

  const topGroup=document.createElement('div');
  topGroup.className='hg-seg-group';
  topGroup.setAttribute('role','group');
  topGroup.setAttribute('aria-label','Limit visible models');
  for(const [val,label] of [['8','Top 8'],['12','Top 12'],['20','Top 20'],['all','All']]){
    const btn=document.createElement('button');
    btn.type='button';
    btn.dataset.topN=val;
    btn.textContent=label;
    btn.setAttribute('aria-pressed',String(saved.topN===val));
    btn.addEventListener('click',()=>{
      for(const b of topGroup.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===btn));
      saveChartFocus(getChartFocus());
      renderFilteredChart();
    });
    topGroup.append(btn);
  }

  const searchWrap=document.createElement('label');
  searchWrap.className='hg-search-wrap';
  const searchInput=document.createElement('input');
  searchInput.id='chartModelSearch';
  searchInput.type='search';
  searchInput.placeholder='Filter models (e.g. DS4.1, Qwen, v1b)…';
  searchInput.value=saved.search||'';
  searchInput.setAttribute('aria-label','Filter models shown in chart');
  searchInput.addEventListener('input',()=>{saveChartFocus(getChartFocus());renderFilteredChart()});
  searchWrap.append(searchInput);

  const partialsLbl=document.createElement('label');
  partialsLbl.className='hg-check';
  const partialsCb=document.createElement('input');
  partialsCb.id='chartHidePartials';
  partialsCb.type='checkbox';
  partialsCb.checked=!!saved.hidePartials;
  partialsCb.addEventListener('change',()=>{saveChartFocus(getChartFocus());renderFilteredChart()});
  partialsLbl.append(partialsCb,document.createTextNode(' Final only'));

  const compactLbl=document.createElement('label');
  compactLbl.className='hg-check';
  const compactCb=document.createElement('input');
  compactCb.id='chartCompactToggle';
  compactCb.type='checkbox';
  compactCb.checked=saved.compact!==false;
  compactCb.addEventListener('change',()=>{saveChartFocus(getChartFocus());renderFilteredChart()});
  compactLbl.append(compactCb,document.createTextNode(' Compact view'));

  const resetBtn=document.createElement('button');
  resetBtn.type='button';
  resetBtn.className='textbutton';
  resetBtn.textContent='Reset';
  resetBtn.addEventListener('click',()=>{
    for(const b of topGroup.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.topN==='8'));
    searchInput.value='';
    partialsCb.checked=false;
    compactCb.checked=true;
    _pinnedSeriesKey=null;
    saveChartFocus(getChartFocus());
    renderFilteredChart();
  });

  const help=document.createElement('span');
  help.id='chartLabelHelp';
  help.className='help hg-focus-status';
  help.setAttribute('role','status');

  bar.append(topGroup,searchWrap,partialsLbl,compactLbl,resetBtn,help);
  document.querySelector('.score-chart-heading').append(bar);
}

function applyChartLabelFilter(){
  renderFilteredChart();
}

function renderFilteredChart(){
  const chart=document.getElementById('liveScoreChart');
  if(!chart||!_rawChartSvg)return;
  hideChartTooltip();
  const focus=getChartFocus();
  if(chartView==='comparison'){
    renderComparisonChart(chart,_rawChartSvg.cloneNode(true),focus);
    ForecastTarget.render(chart,chartView);
  }else if(chartView==='ranking'){
    renderRankingChart(chart,_rawChartSvg.cloneNode(true),focus);
  }else if(chartView==='quadrants'){
    renderQuadrantsChart(chart,_rawChartSvg.cloneNode(true),focus);
  }else{
    chart.replaceChildren(_rawChartSvg.cloneNode(true));
  }
}

/* ---------- 1. POINTS OVER TIME (COMPARISON) ---------- */
function parseSeriesMeta(g){
  const aria=g.getAttribute('aria-label')||'';
  const m=aria.match(/^(.*?) · ([^·]*) · ([^·]*) · (-?\d+(?:\.\d+)?) points · ([^·]*)$/);
  const name=m?m[1].trim():aria;
  const date=m?m[2].trim():'';
  const runKey=m?m[3].trim():'';
  const score=m?Number(m[4]):-Infinity;
  const state=(m?m[5].trim():'unknown').toLowerCase();
  const isCurrent=g.dataset.current==='true';
  return {g,aria,name,date,runKey,score,state,isCurrent};
}

function compactName(name,maxLen=42){
  const clean=(name||'').replace(/\s+/g,' ').trim();
  return clean.length<=maxLen?clean:clean.slice(0,maxLen-1)+'…';
}

function renderComparisonChart(container,svg,focus){
  const allSeries=[...svg.querySelectorAll('.series')].map(parseSeriesMeta);
  const total=allSeries.length;
  const currentTitle=document.getElementById('liveRunTitle')?.textContent||'';

  // Filter: always keep current run, apply search and Final-only filter, then Top N by score.
  let candidates=allSeries.filter(s=>{
    if(s.isCurrent)return true;
    if(focus.hidePartials&&s.state!=='final'&&s.state!=='in_progress')return false;
    if(!matchesSearch(s.aria,focus.search))return false;
    return true;
  });
  candidates.sort((a,b)=>b.score-a.score);
  const limit=focus.topN==='all'?Infinity:Number(focus.topN);
  const keepSet=new Set();
  for(const s of candidates){
    if(s.isCurrent){keepSet.add(s.g);continue}
    const nonCurrentKept=[...keepSet].filter(el=>el.dataset.current!=='true').length;
    if(nonCurrentKept<limit)keepSet.add(s.g);
  }

  for(const s of allSeries){
    if(!keepSet.has(s.g))s.g.remove();
  }
  const kept=allSeries.filter(s=>keepSet.has(s.g));

  // Compact vertical height so the chart fits comfortably on a single screen!
  const oldTop=132;
  const oldBottom=Number(svg.getAttribute('data-plot-bottom'))||560;
  const right=Number(svg.getAttribute('data-plot-right'))||1030;
  const oldSpan=Math.max(1,oldBottom-oldTop);

  if(focus.compact&&oldBottom>620){
    const labelStep=44;
    const newBottom=Math.max(520,Math.min(780,oldTop+Math.max(kept.length,8)*labelStep+16));
    const newHeight=newBottom+88;
    const newSpan=newBottom-oldTop;
    const mapY=y=>oldTop+(y-oldTop)*(newSpan/oldSpan);

    svg.setAttribute('height',String(newHeight));
    svg.setAttribute('viewBox',`0 0 1440 ${newHeight}`);
    svg.setAttribute('data-plot-bottom',String(newBottom));

    // Outer background rect & plot rect
    const outerRect=svg.querySelector(':scope > rect');
    if(outerRect)outerRect.setAttribute('height',String(newHeight));
    const rootG=svg.querySelector(':scope > g');
    if(rootG){
      for(const child of [...rootG.children]){
        if(child.tagName==='rect'&&Number(child.getAttribute('y'))===oldTop){
          child.setAttribute('height',String(newSpan));
        }else if(child.tagName==='path'){
          const d=child.getAttribute('d')||'';
          const m=d.match(/^M([\d.-]+)\s+([\d.-]+)H([\d.-]+)$/);
          if(m){
            child.setAttribute('d',`M${m[1]} ${mapY(Number(m[2])).toFixed(2)}H${m[3]}`);
          }
        }else if(child.tagName==='text'){
          const y=Number(child.getAttribute('y'));
          if(y>oldBottom+55){
            // Footer text
            child.setAttribute('y',String((newBottom+(y-oldBottom)*0.55+10).toFixed(1)));
          }else if(y>oldBottom){
            // X-axis minute ticks & ACTIVE MINUTES
            child.setAttribute('y',String((newBottom+(y-oldBottom)).toFixed(1)));
          }else if(y>=oldTop-10&&y<=oldBottom+10){
            // Y-axis tick label (baseline is yy + 4)
            child.setAttribute('y',String((mapY(y-4)+4).toFixed(2)));
          }
        }
      }
    }

    // Remap polylines, circles, and cleanly re-pack ONLY the visible right-hand labels!
    const labelItems=[];
    for(const s of kept){
      let lastX=right,lastY=newBottom;
      for(const poly of s.g.querySelectorAll('polyline')){
        const pts=(poly.getAttribute('points')||'').trim().split(/\s+/).filter(Boolean).map(pair=>{
          const [px,py]=pair.split(',').map(Number);
          const ny=mapY(py);
          return [px,ny];
        });
        if(pts.length){
          lastX=pts[pts.length-1][0];
          lastY=pts[pts.length-1][1];
          poly.setAttribute('points',pts.map(([px,ny])=>`${px.toFixed(2)},${ny.toFixed(2)}`).join(' '));
        }
      }
      for(const c of s.g.querySelectorAll('circle')){
        const cy=Number(c.getAttribute('cy'));
        if(Number.isFinite(cy))c.setAttribute('cy',mapY(cy).toFixed(2));
      }
      labelItems.push({s,lastX,lastY});
    }

    // Repack visible right-hand labels with clean vertical spacing and zero overlap
    labelItems.sort((a,b)=>a.lastY-b.lastY);
    const step=Math.min(44,Math.max(30,(newBottom-oldTop-24)/Math.max(1,labelItems.length)));
    let prev=oldTop-step+12;
    for(const item of labelItems){
      item.labelY=Math.max(prev+step,item.lastY);
      prev=item.labelY;
    }
    const overflow=Math.max(0,prev-(newBottom-28));
    for(const item of labelItems)item.labelY=Math.max(oldTop+14,item.labelY-overflow);

    const lx=right+34;
    for(const item of labelItems){
      const {s,lastX,lastY,labelY}=item;
      // Remove old leader/rect/text nodes inside .series and rebuild clean compact 2-line badge
      const color=s.g.querySelector('.score-line')?.getAttribute('stroke')||'#177b61';
      for(const node of [...s.g.children]){
        if(['path','rect','text'].includes(node.localName))node.remove();
      }
      const ns='http://www.w3.org/2000/svg';
      const leader=document.createElementNS(ns,'path');
      leader.setAttribute('d',`M${lastX.toFixed(1)} ${lastY.toFixed(1)}L${right+14} ${(labelY+4).toFixed(1)}H${lx-6}`);
      leader.setAttribute('fill','none');
      leader.setAttribute('stroke',color);
      leader.setAttribute('stroke-opacity',s.isCurrent?'0.9':'0.6');
      leader.setAttribute('stroke-width',s.isCurrent?'2':'1.2');
      s.g.append(leader);

      const bg=document.createElementNS(ns,'rect');
      bg.setAttribute('x',String(lx-6));
      bg.setAttribute('y',String((labelY-13).toFixed(1)));
      bg.setAttribute('width','366');
      bg.setAttribute('height','36');
      bg.setAttribute('rx','6');
      bg.setAttribute('fill',s.isCurrent?'#edf7f2':'white');
      bg.setAttribute('fill-opacity','0.94');
      if(s.isCurrent){bg.setAttribute('stroke',color);bg.setAttribute('stroke-width','1.2');}
      s.g.append(bg);

      const t1=document.createElementNS(ns,'text');
      t1.setAttribute('x',String(lx));
      t1.setAttribute('y',String((labelY+1).toFixed(1)));
      t1.setAttribute('font-size','11.5');
      t1.setAttribute('font-weight',s.isCurrent?'700':'600');
      t1.setAttribute('fill',color);
      t1.textContent=(s.isCurrent?'★ ':'')+compactName(s.name,48);
      s.g.append(t1);

      const t2=document.createElementNS(ns,'text');
      t2.setAttribute('x',String(lx));
      t2.setAttribute('y',String((labelY+16).toFixed(1)));
      t2.setAttribute('font-size','10.5');
      t2.setAttribute('fill','#5b6e64');
      const shortDate=s.date?s.date.slice(0,10):'';
      t2.textContent=`${Number.isFinite(s.score)?s.score.toFixed(1):'—'} pts · ${s.state.replace('_',' ')}${shortDate?' · '+shortDate:''}`;
      s.g.append(t2);
    }
  }

  // Interactive hover tooltip + click-to-pin on every curve
  for(const s of kept){
    s.g.style.cursor='pointer';
    if(_pinnedSeriesKey&&_pinnedSeriesKey===s.aria)s.g.classList.add('hg-pinned');
    s.g.addEventListener('mousemove',evt=>{
      showChartTooltip(evt,
        `<strong>${escHtml(s.name)}</strong>`+
        `<div>${Number.isFinite(s.score)?s.score.toFixed(2)+' pts':'—'} · ${escHtml(s.state.replace('_',' '))}${s.isCurrent?' · <b>LIVE RUN</b>':''}</div>`+
        `<div class="hg-tip-sub">${escHtml(s.date.slice(0,16).replace('T',' '))} · ${escHtml(s.runKey.slice(0,8))}</div>`
      );
    });
    s.g.addEventListener('mouseleave',hideChartTooltip);
    s.g.addEventListener('click',()=>{
      _pinnedSeriesKey=(_pinnedSeriesKey===s.aria)?null:s.aria;
      for(const other of kept)other.g.classList.toggle('hg-pinned',!!_pinnedSeriesKey&&other.aria===_pinnedSeriesKey);
      svg.classList.toggle('hg-has-pinned',!!_pinnedSeriesKey);
    });
  }
  if(_pinnedSeriesKey&&kept.some(s=>s.aria===_pinnedSeriesKey))svg.classList.add('hg-has-pinned');

  container.replaceChildren(svg);
  const statusEl=document.getElementById('chartLabelHelp');
  if(statusEl){
    const hasLive=kept.some(s=>s.isCurrent);
    statusEl.textContent=`Showing ${kept.length} of ${total} runs${hasLive?' (live run pinned)':''} · click a curve to lock highlight`;
  }
}

/* ---------- 2. SCORE RANKING (HORIZONTAL COMPACT LEADERBOARD) ---------- */
function renderRankingChart(container,svg,focus){
  const rawNodes=[...svg.querySelectorAll('g[data-rank]')];
  const entries=rawNodes.map(g=>{
    const rank=Number(g.getAttribute('data-rank'))||0;
    const model=g.getAttribute('data-model')||'';
    const scoreRaw=g.getAttribute('data-score');
    const score=scoreRaw!==null&&scoreRaw!==''?Number(scoreRaw):null;
    const title=g.querySelector('title')?.textContent||'';
    const stateMatch=title.match(/ · (final|in progress|partial|not started|unavailable)\s*$/i);
    const state=(stateMatch?stateMatch[1]:'').toLowerCase();
    const isLive=state==='in progress';
    return {rank,model,score,title,state,isLive};
  });
  const total=entries.length;
  const currentModelName=document.getElementById('liveRunTitle')?.textContent||'';

  if(!focus.compact){
    container.replaceChildren(svg);
    const statusEl=document.getElementById('chartLabelHelp');
    if(statusEl)statusEl.textContent=`Full wide chart (${total} runs) · enable Compact view for readable horizontal bars`;
    return;
  }

  let filtered=entries.filter(e=>{
    const isActive=e.isLive||(currentModelName&&currentModelName.includes(e.model));
    if(isActive)return true;
    if(focus.hidePartials&&e.state!=='final'&&e.state!=='in progress')return false;
    if(!matchesSearch(e.title+' '+e.model,focus.search))return false;
    return true;
  });
  const limit=focus.topN==='all'?Infinity:Number(focus.topN);
  const shown=[];
  let nonLive=0;
  for(const e of filtered){
    if(e.isLive){shown.push(e);continue}
    if(nonLive<limit){shown.push(e);nonLive++}
  }
  shown.sort((a,b)=>(b.score??-1e9)-(a.score??-1e9));

  const maxScore=Math.max(1,...shown.map(e=>Math.max(0,e.score??0)));
  const wrap=document.createElement('div');
  wrap.className='hg-rank-board';
  const head=document.createElement('div');
  head.className='hg-rank-head';
  head.innerHTML=`<div><strong>Hourglass · Score Ranking</strong><span>Total points in one active hour · higher is better</span></div><div class="hg-rank-count">${shown.length} / ${total} runs</div>`;
  wrap.append(head);

  const list=document.createElement('div');
  list.className='hg-rank-list';
  for(const e of shown){
    const row=document.createElement('div');
    row.className='hg-rank-row'+(e.isLive?' is-live':'');
    const pct=e.score!==null&&e.score>0?Math.max(2,(e.score/maxScore)*100):0;
    const badgeCls=e.isLive?'live':e.state==='final'?'final':'partial';
    row.innerHTML=
      `<span class="hg-rank-num">#${e.rank}</span>`+
      `<span class="hg-rank-name" title="${escHtml(e.title||e.model)}">${e.isLive?'★ ':''}${escHtml(e.model)}</span>`+
      `<span class="hg-rank-track"><span class="hg-rank-fill ${badgeCls}" style="width:${pct.toFixed(1)}%"></span></span>`+
      `<span class="hg-rank-score">${e.score!==null?e.score.toFixed(1):'—'}</span>`+
      `<span class="hg-rank-badge ${badgeCls}">${escHtml(e.state||'—')}</span>`;
    list.append(row);
  }
  if(!shown.length){
    list.innerHTML='<div class="hg-rank-empty">No runs match the current filter.</div>';
  }
  wrap.append(list);
  container.replaceChildren(wrap);
  const statusEl=document.getElementById('chartLabelHelp');
  if(statusEl)statusEl.textContent=`Showing ${shown.length} of ${total} ranked runs · compact horizontal layout`;
}

/* ---------- 3. ACCURACY & EFFICIENCY (COMPACT QUADRANTS) ---------- */
function renderQuadrantsChart(container,svg,focus){
  const circles=[...svg.querySelectorAll('circle[data-point]')];
  const total=circles.length;
  const items=circles.map(c=>{
    const idx=c.getAttribute('data-point');
    const title=c.querySelector('title')?.textContent||'';
    const m=title.match(/^(.*?) · (\d+(?:\.\d+)?)% correct · ([\d,]+) tokens · ([^·]+) · n=(\d+) · ([^·]+)$/);
    const name=m?m[1].trim():title;
    const acc=m?Number(m[2]):0;
    const tokens=m?Number(m[3].replace(/,/g,'')):Infinity;
    const rateStr=m?m[4].trim():'';
    const rateNum=parseFloat(rateStr)||0;
    const n=m?Number(m[5]):0;
    const state=(m?m[6].trim():'').toLowerCase();
    const isLive=state==='in_progress'||state==='in progress';
    const cx=Number(c.getAttribute('cx')),cy=Number(c.getAttribute('cy')),r=Number(c.getAttribute('r'))||6;
    const color=c.getAttribute('fill')||'#177b61';
    const scoreProxy=acc*Math.sqrt(Math.max(0.05,rateNum));
    return {idx,c,title,name,acc,tokens,rateStr,n,state,isLive,cx,cy,r,color,scoreProxy};
  });

  if(!focus.compact){
    container.replaceChildren(svg);
    const statusEl=document.getElementById('chartLabelHelp');
    if(statusEl)statusEl.textContent=`Full expanded scatter (${total} runs) · enable Compact view to crop annotation clutter`;
    return;
  }

  let candidates=items.filter(it=>{
    if(it.isLive)return true;
    if(focus.hidePartials&&it.state!=='final'&&!it.isLive)return false;
    if(!matchesSearch(it.title,focus.search))return false;
    return true;
  });
  candidates.sort((a,b)=>b.scoreProxy-a.scoreProxy);
  const limit=focus.topN==='all'?Infinity:Number(focus.topN);
  const keepIdx=new Set();
  let nonLive=0;
  for(const it of candidates){
    if(it.isLive){keepIdx.add(it.idx);continue}
    if(nonLive<limit){keepIdx.add(it.idx);nonLive++}
  }

  // Remove giant stacked top annotation boxes & spiderweb leaders!
  for(const el of svg.querySelectorAll('g[data-label-for], path[data-leader-for]'))el.remove();
  for(const it of items){
    if(!keepIdx.has(it.idx))it.c.remove();
  }
  const kept=items.filter(it=>keepIdx.has(it.idx));

  // Find actual quadrant plot bounding box (the 4 colored quadrant rects!)
  const qRects=[...svg.querySelectorAll('rect')].filter(r=>['#fff3d9','#e0f1e4','#f9e2df','#e8edf8'].includes((r.getAttribute('fill')||'').toLowerCase()));
  if(qRects.length>=4){
    const plotTop=Math.min(...qRects.map(r=>Number(r.getAttribute('y'))));
    const plotBottom=Math.max(...qRects.map(r=>Number(r.getAttribute('y'))+Number(r.getAttribute('height'))));
    const cropY=Math.max(0,plotTop-72);
    const oldH=Number(svg.getAttribute('height'))||plotBottom+130;
    const cropH=Math.min(oldH-cropY,plotBottom-cropY+125);
    svg.setAttribute('viewBox',`0 ${cropY.toFixed(0)} 900 ${cropH.toFixed(0)}`);
    svg.setAttribute('height',String(Math.round(cropH)));
    // Move title neatly into cropped header if it was cropped off
    const headerTexts=[...svg.querySelectorAll('g > text')].filter(t=>Number(t.getAttribute('y'))<cropY);
    if(headerTexts.length&&cropY>10){
      headerTexts[0].setAttribute('y',String((cropY+28).toFixed(0)));
      if(headerTexts[1])headerTexts[1].setAttribute('y',String((cropY+48).toFixed(0)));
    }
  }

  // Draw clean inline labels ONLY for up to 10 visible bubbles with simple collision avoidance
  const ns='http://www.w3.org/2000/svg';
  const placed=[];
  const labelGroup=document.createElementNS(ns,'g');
  const rootG=svg.querySelector(':scope > g')||svg;
  const sortedForLabels=[...kept].sort((a,b)=>(b.isLive?1:0)-(a.isLive?1:0)||b.scoreProxy-a.scoreProxy);
  for(const it of sortedForLabels.slice(0,12)){
    const short=(it.isLive?'★ ':'')+compactName(it.name,28);
    const estW=short.length*5.8+12,estH=18;
    const offsets=[[it.r+6,-6],[it.r+6,14],[-estW-it.r-6,-6],[-estW-it.r-6,14],[0,-it.r-16],[0,it.r+16]];
    let chosen=null;
    for(const [dx,dy] of offsets){
      const bx=Math.max(85,Math.min(890-estW,it.cx+dx));
      const by=it.cy+dy-12;
      const clash=placed.some(p=>bx<p.x+p.w+4&&bx+estW+4>p.x&&by<p.y+p.h+2&&by+estH+2>p.y);
      if(!clash){chosen={x:bx,y:by,w:estW,h:estH};break}
    }
    if(!chosen)continue;
    placed.push(chosen);
    const rect=document.createElementNS(ns,'rect');
    rect.setAttribute('x',chosen.x.toFixed(1));rect.setAttribute('y',chosen.y.toFixed(1));
    rect.setAttribute('width',chosen.w.toFixed(1));rect.setAttribute('height',String(estH));
    rect.setAttribute('rx','4');rect.setAttribute('fill','white');rect.setAttribute('fill-opacity','0.88');
    rect.setAttribute('stroke',it.color);rect.setAttribute('stroke-width',it.isLive?'1.4':'0.7');
    const txt=document.createElementNS(ns,'text');
    txt.setAttribute('x',(chosen.x+6).toFixed(1));txt.setAttribute('y',(chosen.y+12.5).toFixed(1));
    txt.setAttribute('font-size','10.5');txt.setAttribute('font-weight',it.isLive?'700':'600');txt.setAttribute('fill',it.color);
    txt.textContent=short;
    labelGroup.append(rect,txt);
  }
  rootG.append(labelGroup);

  // Interactive hover tooltips on every visible bubble
  for(const it of kept){
    it.c.style.cursor='pointer';
    if(it.isLive){it.c.setAttribute('stroke','#101722');it.c.setAttribute('stroke-width','3.5');}
    it.c.addEventListener('mousemove',evt=>{
      showChartTooltip(evt,
        `<strong>${escHtml(it.name)}</strong>`+
        `<div>${it.acc.toFixed(1)}% accuracy · ${it.tokens.toLocaleString()} med. out tok · ${escHtml(it.rateStr)}</div>`+
        `<div class="hg-tip-sub">n=${it.n} · ${escHtml(it.state.replace('_',' '))}${it.isLive?' · <b>LIVE RUN</b>':''}</div>`
      );
    });
    it.c.addEventListener('mouseleave',hideChartTooltip);
  }

  container.replaceChildren(svg);
  const statusEl=document.getElementById('chartLabelHelp');
  if(statusEl)statusEl.textContent=`Showing ${kept.length} of ${total} runs · hover any bubble for full metrics`;
}
