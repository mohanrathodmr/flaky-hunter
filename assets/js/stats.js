/**
 * FlakyHunter scoring method — see docs/METHOD.md for the full write-up.
 *
 *   flipRate   = status changes / (runs - 1)          (0..1)
 *   balance    = 1 - |passRate - 0.5| * 2             (1 at 50/50, 0 at all-same)
 *   raw        = flipRate * (0.65 + 0.35 * balance)
 *   confidence = runs / (runs + 10)                   (Bayesian-style shrinkage)
 *   score      = round(raw * confidence * 100)        (0..100)
 *
 * Fewer than MIN_RUNS runs => INSUFFICIENT, never labelled flaky.
 */
/**
 * @typedef {Object} Run
 * @property {string} test        Test name, e.g. "checkout/pay.spec".
 * @property {'pass'|'fail'} status
 * @property {string} date        ISO timestamp.
 * @property {boolean} dateInferred True when no date was supplied.
 * @property {string} runId
 * @property {number} duration    Seconds; 0 when unknown.
 * @property {string} branch
 * @property {string} commit
 *
 * @typedef {Object} Analysis
 * @property {string} test
 * @property {Run[]} runs         Sorted oldest to newest.
 * @property {number} n           Run count.
 * @property {number} score       0-100; 0 when data is insufficient.
 * @property {'FLAKY'|'WATCH'|'STABLE'|'FAILING'|'INSUFFICIENT'} stamp
 * @property {string} verdict     Human-readable explanation of the stamp.
 */
export const MIN_RUNS = 5;
export const FLAKY_THRESHOLD = 25;
export const WATCH_THRESHOLD = 10;

/** @param {Run[]} runs @returns {Map<string, Run[]>} runs grouped by test, date-sorted. */
export function groupByTest(runs){
  const map=new Map();
  for(const r of [...runs].sort((a,b)=>a.date.localeCompare(b.date))){
    if(!map.has(r.test)) map.set(r.test,[]);
    map.get(r.test).push(r);
  }
  return map;
}

/** @param {string} test @param {Run[]} runs @returns {Analysis} */
export function analyseTest(test, runs){
  const sorted=[...runs].sort((a,b)=>a.date.localeCompare(b.date));
  const n=sorted.length;
  const passes=sorted.filter(r=>r.status==='pass').length;
  const fails=n-passes;
  let flips=0;
  for(let i=1;i<n;i++) if(sorted[i].status!==sorted[i-1].status) flips++;
  const flipRate=n>1?flips/(n-1):0;
  const passRate=n?passes/n:0;
  const balance=1-Math.abs(passRate-0.5)*2;
  const confidence=n/(n+10);
  const raw=flipRate*(0.65+0.35*balance);
  const score=n<MIN_RUNS?0:Math.round(raw*confidence*100);
  const durations=sorted.map(r=>r.duration).filter(d=>d>0);
  const avgDuration=durations.length?durations.reduce((a,b)=>a+b,0)/durations.length:0;
  const sortedDur=[...durations].sort((a,b)=>a-b);
  const p95Duration=sortedDur.length?sortedDur[Math.min(sortedDur.length-1,Math.floor(sortedDur.length*0.95))]:0;

  let stamp, verdict;
  if(n<MIN_RUNS){ stamp='INSUFFICIENT'; verdict=`Only ${n} run${n===1?'':'s'} on file. FlakyHunter needs at least ${MIN_RUNS} before it will accuse a test — small samples flip by luck.`; }
  else if(fails===n){ stamp='FAILING'; verdict='Fails every run. That is a broken test or a real bug, not flakiness — fix it, do not quarantine it.'; }
  else if(score>=FLAKY_THRESHOLD){ stamp='FLAKY'; verdict=`Flips status in ${Math.round(flipRate*100)}% of consecutive runs with a ${Math.round(passRate*100)}% pass rate. Same code, different verdict: classic flake.`; }
  else if(score>=WATCH_THRESHOLD){ stamp='WATCH'; verdict='Some instability on record. Not enough to quarantine yet — keep it on the board and collect more runs.'; }
  else { stamp='STABLE'; verdict='Consistent verdict across runs. No evidence of flakiness.'; }

  return {
    test, runs:sorted, n, passes, fails, flips, flipRate, passRate, balance,
    confidence, raw, score, stamp, verdict, avgDuration, p95Duration,
    lastStatus:sorted[n-1]?.status||'—',
    lastFailure:[...sorted].reverse().find(r=>r.status==='fail')||null,
    firstSeen:sorted[0]?.date||null, lastSeen:sorted[n-1]?.date||null,
  };
}

/** @param {Run[]} runs @returns {Analysis[]} worst-first, as shown on the board. */
export function analyseAll(runs){
  return [...groupByTest(runs).entries()]
    .map(([test,rs])=>analyseTest(test,rs))
    .sort((a,b)=>b.score-a.score || b.flipRate-a.flipRate || a.test.localeCompare(b.test));
}

/** @param {Analysis[]} analyses @param {number} threshold @returns {Analysis[]} */
export function quarantineList(analyses, threshold){
  return analyses.filter(a=>a.n>=MIN_RUNS && a.score>=threshold);
}

/**
 * Rerun cost. Assumptions are explicit inputs, not hidden constants:
 * every flaky failure triggers `rerunsPerFailure` extra runs of the test's
 * average duration; a developer waits `waitMultiplier` x that time
 * (context switching included). Money is optional via hourlyRate.
 */
export function rerunCost(analyses, {rerunsPerFailure=1, waitMultiplier=1.5, hourlyRate=0, threshold=FLAKY_THRESHOLD}={}){
  const rows=analyses
    .filter(a=>a.n>=MIN_RUNS && a.score>=threshold)
    .map(a=>{
      const rerunSeconds=a.fails*rerunsPerFailure*a.avgDuration;
      const devSeconds=rerunSeconds*waitMultiplier;
      return {test:a.test, fails:a.fails, avgDuration:a.avgDuration,
        rerunMinutes:rerunSeconds/60, devHours:devSeconds/3600,
        cost:(devSeconds/3600)*hourlyRate};
    })
    .sort((a,b)=>b.devHours-a.devHours);
  const totals=rows.reduce((t,r)=>({
    rerunMinutes:t.rerunMinutes+r.rerunMinutes,
    devHours:t.devHours+r.devHours, cost:t.cost+r.cost,
    fails:t.fails+r.fails,
  }),{rerunMinutes:0,devHours:0,cost:0,fails:0});
  return {rows, totals};
}

/** Daily trend: failure rate + number of distinct tests failing that day. */
export function trendByDay(runs){
  const byDay=new Map();
  for(const r of runs){
    const day=r.date.slice(0,10);
    if(!byDay.has(day)) byDay.set(day,{day,total:0,fails:0,failingTests:new Set()});
    const d=byDay.get(day); d.total++;
    if(r.status==='fail'){ d.fails++; d.failingTests.add(r.test); }
  }
  return [...byDay.values()].sort((a,b)=>a.day.localeCompare(b.day))
    .map(d=>({day:d.day,total:d.total,fails:d.fails,failRate:d.total?d.fails/d.total:0,failingTests:d.failingTests.size}));
}

/** @param {Run[]} runs @param {Analysis[]} analyses @returns {Object} headline counts. */
export function summary(runs, analyses){
  return {
    totalRuns:runs.length,
    totalTests:analyses.length,
    flaky:analyses.filter(a=>a.stamp==='FLAKY').length,
    watch:analyses.filter(a=>a.stamp==='WATCH').length,
    stable:analyses.filter(a=>a.stamp==='STABLE').length,
    failing:analyses.filter(a=>a.stamp==='FAILING').length,
    insufficient:analyses.filter(a=>a.stamp==='INSUFFICIENT').length,
    failRate:runs.length?runs.filter(r=>r.status==='fail').length/runs.length:0,
  };
}
