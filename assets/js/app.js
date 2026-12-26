import { parseInput, sampleData } from './parser.js';
import { analyseAll, quarantineList, rerunCost, trendByDay, summary, MIN_RUNS, FLAKY_THRESHOLD } from './stats.js';
import { timelineSVG, trendSVG, barChartSVG } from './charts.js';
import { store } from './store.js';
import { escapeHtml, pct, fmtDate, fmtNum, download, copyText } from './utils.js';

const $=id=>document.getElementById(id);
const state={ runs:[], analyses:[], selected:null, source:'', qFmt:'text', snapshots:store.loadSnapshots() };

function setRuns(runs, source){
  state.runs=runs; state.source=source;
  state.analyses=analyseAll(runs);
  if(!state.analyses.some(a=>a.test===state.selected))
    state.selected=state.analyses[0]?.test ?? null;
  store.saveRuns(runs);
  renderAll();
}

function renderAll(){ renderSummary(); renderBoard(); renderCase(); renderQuarantine(); renderCost(); renderTrend(); renderSnapshots(); }

function renderSummary(){
  const el=$('summary-strip');
  if(!state.runs.length){ el.innerHTML=''; return; }
  const s=summary(state.runs,state.analyses);
  el.innerHTML=[
    state.source?`<span class="chip">SOURCE <b>${escapeHtml(state.source)}</b></span>`:'',
    `<span class="chip"><b>${s.totalRuns}</b> runs</span>`,
    `<span class="chip"><b>${s.totalTests}</b> tests</span>`,
    `<span class="chip"><b>${s.flaky}</b> flaky</span>`,
    `<span class="chip"><b>${s.watch}</b> on watch</span>`,
    `<span class="chip"><b>${s.failing}</b> always failing</span>`,
    `<span class="chip"><b>${s.stable}</b> stable</span>`,
    `<span class="chip">overall fail rate <b>${pct(s.failRate)}</b></span>`,
  ].join('');
}

function visibleAnalyses(){
  const q=$('search').value.trim().toLowerCase();
  const f=$('filter').value, sort=$('sort').value;
  let list=state.analyses.filter(a=>
    (f==='all'||a.stamp===f) && (!q||a.test.toLowerCase().includes(q)));
  const by={
    score:(a,b)=>b.score-a.score||b.flipRate-a.flipRate,
    flip:(a,b)=>b.flipRate-a.flipRate,
    fails:(a,b)=>b.fails-a.fails,
    name:(a,b)=>a.test.localeCompare(b.test),
    recent:(a,b)=>String(b.lastFailure?.date||'').localeCompare(String(a.lastFailure?.date||'')),
  };
  return list.sort(by[sort]||by.score);
}

function renderBoard(){
  const grid=$('board-grid'), list=visibleAnalyses();
  $('board-empty').style.display=list.length?'none':'block';
  if(state.analyses.length && !list.length)
    $('board-empty').textContent='No suspects match that search / filter.';
  grid.innerHTML=list.map(a=>`
    <button type="button" class="suspect ${a.test===state.selected?'selected':''}"
      data-test="${escapeHtml(a.test)}" aria-label="Open case file for ${escapeHtml(a.test)}, stamped ${a.stamp}, score ${a.score}">
      <span class="pin" aria-hidden="true"></span>
      <span class="stamp stamp-${a.stamp}">${a.stamp}</span>
      <span class="tname">${escapeHtml(a.test)}</span>
      <span class="score-line"><span class="score-num">${a.n<MIN_RUNS?'—':a.score}</span>
        <span class="meta">/ 100 flakiness</span></span>
      <span class="score-bar" aria-hidden="true"><span class="score-fill" style="display:block;width:${a.score}%"></span></span>
      <span class="meta">${a.n} runs · ${a.passes} pass · ${a.fails} fail<br>
      flip rate ${pct(a.flipRate,0)} · last: ${a.lastStatus.toUpperCase()}</span>
    </button>`).join('');
  grid.querySelectorAll('.suspect').forEach(btn=>btn.addEventListener('click',()=>{
    state.selected=btn.dataset.test; renderBoard(); renderCase();
    $('casefile').scrollIntoView({behavior:'smooth',block:'start'});
  }));
}

function renderCase(){
  const el=$('case-body');
  const a=state.analyses.find(x=>x.test===state.selected);
  if(!a){ el.innerHTML='<p class="muted">No suspect selected. Click a pin on the board.</p>'; return; }
  const recent=[...a.runs].slice(-12).reverse();
  el.innerHTML=`
    <div class="case-top"><h3>${escapeHtml(a.test)}</h3>
      <span class="stamp case-stamp stamp-${a.stamp}">${a.stamp}</span></div>
    <p class="verdict">${escapeHtml(a.verdict)}</p>
    <div class="stat-grid">
      <div class="stat"><span class="v">${a.n<MIN_RUNS?'—':a.score}</span><span class="k">Flakiness score</span></div>
      <div class="stat"><span class="v">${a.n}</span><span class="k">Runs on file</span></div>
      <div class="stat"><span class="v">${pct(a.flipRate,0)}</span><span class="k">Flip rate (${a.flips} flips)</span></div>
      <div class="stat"><span class="v">${pct(a.passRate,0)}</span><span class="k">Pass rate</span></div>
      <div class="stat"><span class="v">${a.avgDuration?fmtNum(a.avgDuration,0)+'s':'—'}</span><span class="k">Avg duration</span></div>
      <div class="stat"><span class="v">${a.p95Duration?fmtNum(a.p95Duration,0)+'s':'—'}</span><span class="k">p95 duration</span></div>
      <div class="stat"><span class="v">${a.lastFailure?fmtDate(a.lastFailure.date):'never'}</span><span class="k">Last failure</span></div>
      <div class="stat"><span class="v">${pct(a.confidence,0)}</span><span class="k">Sample confidence</span></div>
    </div>
    <h3>Timeline — follow the string</h3>
    ${timelineSVG(a.runs)}
    <p class="muted">Score breakdown: flipRate ${a.flipRate.toFixed(3)} ×
      (0.65 + 0.35 × balance ${a.balance.toFixed(3)}) × confidence ${a.confidence.toFixed(3)}
      = <strong>${a.n<MIN_RUNS?'withheld (insufficient data)':a.score+' / 100'}</strong>.
      Evidence window ${fmtDate(a.firstSeen)} → ${fmtDate(a.lastSeen)}.</p>
    <h3>Most recent runs</h3>
    <table><thead><tr><th>Date</th><th>Run</th><th>Verdict</th><th>Duration</th><th>Branch</th><th>Commit</th></tr></thead>
    <tbody>${recent.map(r=>`<tr class="${r.status==='fail'?'fail-row':''}">
      <td>${fmtDate(r.date)}${r.dateInferred?' *':''}</td><td>${escapeHtml(r.runId)}</td>
      <td>${r.status.toUpperCase()}</td><td>${r.duration?r.duration+'s':'—'}</td>
      <td>${escapeHtml(r.branch||'—')}</td><td>${escapeHtml(r.commit||'—')}</td></tr>`).join('')}
    </tbody></table>
    <p class="muted">* date inferred from row order (none supplied).</p>`;
}

function quarantineText(list, threshold, fmt){
  if(fmt==='json') return JSON.stringify({
    generatedBy:'FlakyHunter', threshold,
    quarantine:list.map(a=>({test:a.test,score:a.score,flipRate:+a.flipRate.toFixed(3),runs:a.n,fails:a.fails})),
  },null,2);
  if(fmt==='md') return ['# Quarantine list',`Threshold: flakiness score ≥ ${threshold}`,'',
    '| Test | Score | Flip rate | Runs | Fails |','|---|---:|---:|---:|---:|',
    ...list.map(a=>`| ${a.test} | ${a.score} | ${pct(a.flipRate,0)} | ${a.n} | ${a.fails} |`)].join('\n');
  return list.length?list.map(a=>a.test).join('\n'):'# (empty — no test at or above the threshold)';
}

function renderQuarantine(){
  const t=Number($('q-threshold').value);
  $('q-threshold-val').textContent=t;
  const list=quarantineList(state.analyses,t);
  $('q-out').textContent=state.analyses.length
    ? quarantineText(list,t,state.qFmt)
    : '# Import evidence first — the quarantine list builds itself from the board.';
  return {list,t};
}

function renderCost(){
  const el=$('cost-out');
  if(!state.analyses.length){ el.innerHTML='<p class="muted">Import evidence to count the damage.</p>'; return; }
  const rate=Number($('c-rate').value)||0;
  const {rows,totals}=rerunCost(state.analyses,{
    rerunsPerFailure:Number($('c-reruns').value)||0,
    waitMultiplier:Number($('c-wait').value)||0,
    hourlyRate:rate, threshold:FLAKY_THRESHOLD,
  });
  if(!rows.length){ el.innerHTML='<p class="verdict">No flaky suspects at score ≥ '+FLAKY_THRESHOLD+'. Rerun waste on file: zero. Case closed.</p>'; return; }
  el.innerHTML=`
    <div class="big-numbers">
      <div><span class="v">${fmtNum(totals.rerunMinutes)}</span><span class="k">CI rerun minutes wasted</span></div>
      <div><span class="v">${fmtNum(totals.devHours,2)}</span><span class="k">Developer hours waiting</span></div>
      ${rate?`<div><span class="v">₹${fmtNum(totals.cost,0)}</span><span class="k">Loaded cost</span></div>`:''}
      <div><span class="v">${totals.fails}</span><span class="k">Flaky failures</span></div>
    </div>
    ${barChartSVG(rows,{value:r=>r.devHours,label:r=>r.test,unit:'h'})}
    <table><thead><tr><th>Test</th><th>Flaky fails</th><th>Avg run</th><th>Rerun min</th><th>Dev hours</th>${rate?'<th>Cost</th>':''}</tr></thead>
    <tbody>${rows.map(r=>`<tr><td>${escapeHtml(r.test)}</td><td>${r.fails}</td>
      <td>${fmtNum(r.avgDuration,0)}s</td><td>${fmtNum(r.rerunMinutes)}</td>
      <td>${fmtNum(r.devHours,2)}</td>${rate?`<td>₹${fmtNum(r.cost,0)}</td>`:''}</tr>`).join('')}
    </tbody></table>
    <p class="muted">Window: the imported history (${state.runs.length} runs). Scale it to a month before quoting it in a meeting.</p>`;
}

function renderTrend(){
  const el=$('trend-out');
  if(!state.runs.length){ el.innerHTML='<p class="muted">Import evidence to see the failure-rate trend.</p>'; return; }
  const days=trendByDay(state.runs);
  const worst=state.analyses.slice(0,5);
  el.innerHTML=`<h3>Daily failure rate</h3>${trendSVG(days)}
    <h3>Worst offenders</h3>
    ${barChartSVG(worst,{value:a=>a.score,label:a=>a.test,unit:''})}
    <table><thead><tr><th>Test</th><th>Stamp</th><th>Score</th><th>Flip rate</th><th>Fails / runs</th></tr></thead>
    <tbody>${worst.map(a=>`<tr><td>${escapeHtml(a.test)}</td><td>${a.stamp}</td>
      <td>${a.n<MIN_RUNS?'—':a.score}</td><td>${pct(a.flipRate,0)}</td><td>${a.fails} / ${a.n}</td></tr>`).join('')}
    </tbody></table>`;
}

function reportMarkdown(){
  const s=summary(state.runs,state.analyses);
  const {totals}=rerunCost(state.analyses,{});
  return [`# FlakyHunter report`,`Generated ${new Date().toISOString().slice(0,10)} · source: ${state.source||'imported evidence'}`,'',
    `- Runs analysed: ${s.totalRuns} across ${s.totalTests} tests`,
    `- Flaky: ${s.flaky} · Watch: ${s.watch} · Stable: ${s.stable} · Always failing: ${s.failing} · Insufficient: ${s.insufficient}`,
    `- Overall failure rate: ${pct(s.failRate)}`,
    `- Estimated rerun waste: ${fmtNum(totals.rerunMinutes)} CI minutes, ${fmtNum(totals.devHours,2)} dev-hours (default assumptions)`,'',
    '## Suspects','| Test | Stamp | Score | Flip rate | Pass rate | Fails/Runs |','|---|---|---:|---:|---:|---:|',
    ...state.analyses.map(a=>`| ${a.test} | ${a.stamp} | ${a.n<MIN_RUNS?'—':a.score} | ${pct(a.flipRate,0)} | ${pct(a.passRate,0)} | ${a.fails}/${a.n} |`),
    '','Method: flip-rate × balance weight × sample-size shrinkage; under 5 runs is never labelled flaky. See docs/METHOD.md.'].join('\n');
}

function renderSnapshots(){
  const q=($('snap-search').value||'').toLowerCase();
  const list=state.snapshots.filter(s=>!q||JSON.stringify(s).toLowerCase().includes(q));
  $('snap-list').innerHTML=list.length?list.map(s=>`
    <div class="snap"><span><strong>${escapeHtml(s.label)}</strong> · ${escapeHtml(s.at.slice(0,10))} ·
      ${s.summary.totalRuns} runs · ${s.summary.flaky} flaky · worst: ${escapeHtml(s.worst||'—')}</span>
      <span><button type="button" data-load="${s.id}">Restore</button>
      <button type="button" data-del="${s.id}">Delete</button></span></div>`).join('')
    :'<p class="muted">No snapshots archived yet.</p>';
  $('snap-list').querySelectorAll('[data-load]').forEach(b=>b.onclick=()=>{
    const s=state.snapshots.find(x=>x.id===b.dataset.load);
    if(s) setRuns(s.runs,`snapshot ${s.at.slice(0,10)}`);
  });
  $('snap-list').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
    state.snapshots=store.deleteSnapshot(b.dataset.del); renderSnapshots();
  });
}

/* Method playground */
function renderMethod(){
  const n=Math.max(1,Number($('m-runs').value)||1);
  const flips=Math.min(n-1,Math.max(0,Number($('m-flips').value)||0));
  const passRate=(Number($('m-pass').value)||0)/100;
  if(n<MIN_RUNS){ $('m-out').textContent=`${n} runs → INSUFFICIENT. No score, no accusation.`; return; }
  const flipRate=n>1?flips/(n-1):0, balance=1-Math.abs(passRate-0.5)*2;
  const score=Math.round(flipRate*(0.65+0.35*balance)*(n/(n+10))*100);
  const stamp=score>=25?'FLAKY':score>=10?'WATCH':'STABLE';
  $('m-out').textContent=`flipRate ${flipRate.toFixed(2)} · balance ${balance.toFixed(2)} → score ${score} → ${stamp}`;
}

/* Wiring */
function msg(text,err=false){ const m=$('intake-msg'); m.textContent=text; m.className='msg'+(err?' err':''); }

$('import-btn').onclick=()=>{
  try{
    const runs=parseInput($('paste').value);
    setRuns(runs,'pasted evidence');
    msg(`Pinned ${runs.length} runs across ${state.analyses.length} tests to the board.`);
    $('board').scrollIntoView({behavior:'smooth'});
  }catch(e){ msg(e.message,true); }
};
$('file').onchange=async e=>{
  const f=e.target.files[0]; if(!f) return;
  try{
    const runs=parseInput(await f.text());
    setRuns(runs,f.name);
    msg(`Pinned ${runs.length} runs from ${f.name}.`);
  }catch(err){ msg(err.message,true); }
  e.target.value='';
};
$('sample-btn').onclick=()=>{
  setRuns(sampleData(),'SAMPLE evidence (generated locally)');
  msg('Sample case loaded — two flaky suspects, one always-failing, one with too little history. This is sample data, not your CI.');
};
$('clear-btn').onclick=()=>{ store.clearRuns(); state.source=''; setRuns([],''); msg('Board cleared.'); };
['search','filter','sort'].forEach(id=>$(id).addEventListener('input',renderBoard));
$('q-threshold').addEventListener('input',renderQuarantine);
document.querySelectorAll('.q-fmt').forEach(b=>b.onclick=()=>{
  state.qFmt=b.dataset.fmt;
  document.querySelectorAll('.q-fmt').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  renderQuarantine();
});
$('q-copy').onclick=async()=>{
  const {list,t}=renderQuarantine();
  await copyText(quarantineText(list,t,state.qFmt));
  $('q-msg').textContent=`Copied ${list.length} quarantined test(s) to the clipboard.`;
};
$('q-download').onclick=()=>{
  const {list,t}=renderQuarantine();
  const ext=state.qFmt==='json'?'json':state.qFmt==='md'?'md':'txt';
  download(`quarantine.${ext}`,quarantineText(list,t,state.qFmt));
};
['c-reruns','c-wait','c-rate'].forEach(id=>$(id).addEventListener('input',renderCost));
['m-runs','m-flips','m-pass'].forEach(id=>$(id).addEventListener('input',renderMethod));
$('report-md').onclick=()=>download('flakyhunter-report.md',reportMarkdown(),'text/markdown');
$('report-json').onclick=()=>download('flakyhunter-report.json',JSON.stringify({
  generatedAt:new Date().toISOString(),source:state.source,
  summary:summary(state.runs,state.analyses),
  tests:state.analyses.map(({runs,...a})=>a),
  trend:trendByDay(state.runs),
},null,2),'application/json');
$('snapshot-btn').onclick=()=>{
  if(!state.runs.length) return;
  const snap={id:Date.now().toString(36),at:new Date().toISOString(),
    label:state.source||'Imported evidence',runs:state.runs,
    summary:summary(state.runs,state.analyses),worst:state.analyses[0]?.test||null};
  state.snapshots=store.saveSnapshot(snap); renderSnapshots();
};
$('snap-search').addEventListener('input',renderSnapshots);

/* Share bar */
const shareUrl='https://flaky-hunter-scorpion21.vercel.app/';
const shareText='FlakyHunter — which of your CI tests are lying? Evidence-board flakiness scoring in the browser.';
$('share-x').href=`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
$('share-li').href=`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
$('share-wa').href=`https://wa.me/?text=${encodeURIComponent(shareText+' '+shareUrl)}`;
$('copy-link').onclick=async e=>{ await copyText(shareUrl); e.target.textContent='Link copied'; setTimeout(()=>e.target.textContent='Copy link',1800); };

/* Boot: restore last board, else leave it bare for the sample button. */
renderMethod();
const saved=store.loadRuns();
if(saved.length) setRuns(saved,'restored from this browser');
else renderAll();
