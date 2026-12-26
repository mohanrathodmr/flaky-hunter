import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseInput, parseCSV, normaliseStatus, sampleData } from '../assets/js/parser.js';

test('normalises status synonyms and rejects skipped',()=>{
  assert.equal(normaliseStatus('Passed'),'pass');
  assert.equal(normaliseStatus('SUCCESS'),'pass');
  assert.equal(normaliseStatus('failed'),'fail');
  assert.equal(normaliseStatus('timeout'),'fail');
  assert.equal(normaliseStatus('skipped'),null);
});

test('parses JSON array with aliases',()=>{
  const runs=parseInput(JSON.stringify([
    {test_name:'a.spec',result:'passed',date:'2026-12-01',duration_sec:12,run_id:'ci-1'},
    {test_name:'a.spec',result:'failed',date:'2026-12-02',duration_sec:15,run_id:'ci-2'},
  ]));
  assert.equal(runs.length,2);
  assert.equal(runs[1].status,'fail');
  assert.equal(runs[0].duration,12);
});

test('parses {runs:[...]} envelope',()=>{
  const runs=parseInput('{"runs":[{"test":"b","status":"pass"}]}');
  assert.equal(runs[0].test,'b');
  assert.equal(runs[0].dateInferred,true);
});

test('parses CSV with quoted commas in test names',()=>{
  const runs=parseCSV('test,status,date,duration\n"checkout, guest.spec",pass,2026-12-01,9\n"checkout, guest.spec",fail,2026-12-02,11');
  assert.equal(runs.length,2);
  assert.equal(runs[0].test,'checkout, guest.spec');
});

test('drops skipped rows instead of guessing',()=>{
  const runs=parseInput('test,status\na,pass\na,skipped\na,fail');
  assert.equal(runs.length,2);
});

test('throws a useful error on empty / unusable input',()=>{
  assert.throws(()=>parseInput('  '),/Nothing to import/);
  assert.throws(()=>parseInput('[{"foo":1}]'),/No usable rows/);
});

test('sample data is deterministic and contains flaky + insufficient tests',()=>{
  const a=sampleData(), b=sampleData();
  assert.deepEqual(a,b);
  const names=new Set(a.map(r=>r.test));
  assert.ok(names.size>=6);
  const onboarding=a.filter(r=>r.test.includes('onboarding'));
  assert.equal(onboarding.length,3);
});
