import { seededRandom } from './utils.js';

const PASS = new Set(['pass','passed','success','succeeded','ok','green','p']);
const FAIL = new Set(['fail','failed','failure','error','broken','red','f','timeout','timed_out']);

/** @param {*} raw @returns {'pass'|'fail'|null} null drops the row. */
export function normaliseStatus(raw){
  const s=String(raw??'').trim().toLowerCase();
  if(PASS.has(s)) return 'pass';
  if(FAIL.has(s)) return 'fail';
  if(s==='true') return 'pass';
  if(s==='false') return 'fail';
  return null; // skipped / unknown rows are dropped, never guessed
}

function pick(row, keys){
  for(const k of keys){
    for(const key of Object.keys(row)){
      if(key.trim().toLowerCase()===k && row[key]!=='' && row[key]!=null) return row[key];
    }
  }
  return undefined;
}

/** @param {Object} row @param {number} [index] @returns {import('./stats.js').Run|null} */
export function normaliseRow(row, index=0){
  if(!row || typeof row!=='object') return null;
  const test = pick(row,['test','test_name','testname','name','spec','case','title']);
  const status = normaliseStatus(pick(row,['status','result','outcome','state','passed']));
  if(!test || !status) return null;
  const rawDate = pick(row,['date','timestamp','time','started_at','run_date','created_at']);
  const runId = pick(row,['run_id','runid','run','build','build_id','id']);
  let date = rawDate ? new Date(rawDate) : null;
  if(date && Number.isNaN(date.getTime())) date=null;
  // If no date, synthesise an ordering date from the run id / row order so
  // timelines still sort deterministically. Flagged via dateInferred.
  const dateInferred = !date;
  if(!date) date = new Date(Date.UTC(2026,0,1) + index*3600_000);
  const duration = Number(pick(row,['duration','duration_sec','duration_seconds','seconds','time_sec','elapsed']) ?? 0);
  return {
    test: String(test).trim(),
    status,
    date: date.toISOString(),
    dateInferred,
    runId: runId!=null ? String(runId) : `run-${index+1}`,
    duration: Number.isFinite(duration) && duration>0 ? duration : 0,
    branch: String(pick(row,['branch','ref']) ?? ''),
    commit: String(pick(row,['commit','sha','commit_sha']) ?? '').slice(0,12),
  };
}

export function parseJSON(text){
  const data = JSON.parse(text); // throws with a real message for the UI
  const rows = Array.isArray(data) ? data
    : Array.isArray(data.runs) ? data.runs
    : Array.isArray(data.results) ? data.results
    : Array.isArray(data.tests) ? data.tests
    : null;
  if(!rows) throw new Error('JSON must be an array, or an object with a "runs", "results" or "tests" array.');
  return rows.map(normaliseRow).filter(Boolean);
}

// Small RFC-4180-ish CSV reader: quoted fields, embedded commas, "" escapes.
export function splitCSV(text){
  const rows=[]; let row=[], field='', quoted=false;
  const src=String(text).replace(/\r\n?/g,'\n');
  for(let i=0;i<src.length;i++){
    const c=src[i];
    if(quoted){
      if(c==='"'){ if(src[i+1]==='"'){ field+='"'; i++; } else quoted=false; }
      else field+=c;
    } else if(c==='"') quoted=true;
    else if(c===','){ row.push(field); field=''; }
    else if(c==='\n'){ row.push(field); rows.push(row); row=[]; field=''; }
    else field+=c;
  }
  if(field!==''||row.length){ row.push(field); rows.push(row); }
  return rows.filter(r=>r.some(c=>c.trim()!==''));
}

export function parseCSV(text){
  const rows=splitCSV(text);
  if(rows.length<2) throw new Error('CSV needs a header row plus at least one data row.');
  const headers=rows[0].map(h=>h.trim());
  return rows.slice(1).map((cells,i)=>{
    const obj={}; headers.forEach((h,j)=>{ obj[h]=cells[j]??''; });
    return normaliseRow(obj,i);
  }).filter(Boolean);
}

/** Auto-detect JSON vs CSV. @param {string} text @returns {import('./stats.js').Run[]} date-sorted. @throws {Error} with a user-facing message. */
export function parseInput(text){
  const trimmed=String(text??'').trim();
  if(!trimmed) throw new Error('Nothing to import — paste JSON or CSV first.');
  const runs = (trimmed.startsWith('{')||trimmed.startsWith('[')) ? parseJSON(trimmed) : parseCSV(trimmed);
  if(!runs.length) throw new Error('No usable rows found. Each row needs a test name and a pass/fail status.');
  return runs.sort((a,b)=>a.date.localeCompare(b.date));
}

/**
 * Deterministic sample evidence (labelled SAMPLE in the UI).
 * Profiles: two genuinely flaky, one borderline, one always-failing,
 * two stable, one with too little history.
 */
export function sampleData(){
  const rand=seededRandom(20261226);
  const profiles=[
    {test:'checkout/payment-gateway.spec', failP:0.42, dur:48},
    {test:'auth/session-refresh.spec', failP:0.30, dur:22},
    {test:'search/ranking-snapshot.spec', failP:0.14, dur:35},
    {test:'billing/invoice-pdf.spec', failP:0.97, dur:61},
    {test:'cart/add-to-cart.spec', failP:0.02, dur:14},
    {test:'profile/avatar-upload.spec', failP:0.0, dur:9},
    {test:'new/onboarding-tour.spec', failP:0.5, dur:18, runs:3},
  ];
  const runs=[]; const start=Date.UTC(2026,10,2,9,0,0);
  profiles.forEach((p,pi)=>{
    const n=p.runs??40;
    for(let i=0;i<n;i++){
      const fail=rand()<p.failP;
      runs.push({
        test:p.test, status:fail?'fail':'pass',
        date:new Date(start + i*86400_000 + pi*1800_000).toISOString(),
        dateInferred:false, runId:`ci-${4100+i}`,
        duration:Math.round(p.dur*(0.8+rand()*0.5)),
        branch:i%5===0?'feature/checkout-v2':'main',
        commit:(0x9e3779b9*(i+pi+1)>>>0).toString(16).slice(0,7),
      });
    }
  });
  return runs.sort((a,b)=>a.date.localeCompare(b.date));
}
