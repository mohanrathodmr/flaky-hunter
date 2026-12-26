import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseTest, analyseAll, quarantineList, rerunCost, trendByDay } from '../assets/js/stats.js';
import { sampleData } from '../assets/js/parser.js';

const mk=(statuses,dur=30)=>statuses.map((s,i)=>({
  test:'t.spec',status:s,duration:dur,runId:`ci-${i}`,
  date:new Date(Date.UTC(2026,11,1+i)).toISOString(),branch:'main',commit:'abc1234',
}));

test('alternating verdicts score high and stamp FLAKY',()=>{
  const a=analyseTest('t.spec',mk(Array.from({length:40},(_,i)=>i%2?'fail':'pass')));
  assert.equal(a.flipRate,1);
  assert.ok(a.score>=70,`score ${a.score}`);
  assert.equal(a.stamp,'FLAKY');
});

test('always passing is STABLE with score 0',()=>{
  const a=analyseTest('t.spec',mk(Array(30).fill('pass')));
  assert.equal(a.score,0); assert.equal(a.stamp,'STABLE');
});

test('always failing is FAILING, never FLAKY',()=>{
  const a=analyseTest('t.spec',mk(Array(30).fill('fail')));
  assert.equal(a.stamp,'FAILING'); assert.equal(a.score,0);
});

test('fewer than 5 runs is INSUFFICIENT even when flipping',()=>{
  const a=analyseTest('t.spec',mk(['pass','fail','pass','fail']));
  assert.equal(a.stamp,'INSUFFICIENT'); assert.equal(a.score,0);
});

test('shrinkage: same flip rate, more runs, higher score',()=>{
  const few=analyseTest('t',mk(['pass','fail','pass','fail','pass','fail']));
  const many=analyseTest('t',mk(Array.from({length:60},(_,i)=>i%2?'fail':'pass')));
  assert.ok(many.score>few.score);
});

test('rare failures score below the flaky threshold',()=>{
  const statuses=Array(40).fill('pass'); statuses[10]='fail'; statuses[25]='fail';
  const a=analyseTest('t',mk(statuses));
  assert.ok(a.score<25,`score ${a.score}`);
});

test('sample board: payment gateway is a top flaky suspect',()=>{
  const all=analyseAll(sampleData());
  const pay=all.find(a=>a.test.includes('payment'));
  assert.equal(pay.stamp,'FLAKY');
  assert.equal(all.find(a=>a.test.includes('invoice')).stamp,'FAILING');
  assert.equal(all.find(a=>a.test.includes('onboarding')).stamp,'INSUFFICIENT');
  assert.ok(all[0].score>=all[all.length-1].score);
});

test('quarantine respects threshold and minimum runs',()=>{
  const all=analyseAll(sampleData());
  const q=quarantineList(all,25);
  assert.ok(q.length>=1);
  assert.ok(q.every(a=>a.score>=25&&a.n>=5));
  assert.equal(quarantineList(all,99).length,0);
});

test('rerun cost arithmetic with explicit assumptions',()=>{
  const flaky=analyseTest('t.spec',mk(Array.from({length:20},(_,i)=>i%2?'fail':'pass'),60));
  const {rows,totals}=rerunCost([flaky],{rerunsPerFailure:1,waitMultiplier:1.5,hourlyRate:1000});
  assert.equal(rows.length,1);
  // 10 fails x 60s = 10 rerun minutes; dev time x1.5 = 0.25h; cost 250
  assert.equal(Math.round(totals.rerunMinutes),10);
  assert.equal(totals.devHours,0.25);
  assert.equal(totals.cost,250);
});

test('trend buckets by day with failure rate',()=>{
  const days=trendByDay([...mk(['pass','fail']),...mk(['pass','pass'])]);
  assert.ok(days.length>=2);
  assert.ok(days.every(d=>d.failRate>=0&&d.failRate<=1));
});
