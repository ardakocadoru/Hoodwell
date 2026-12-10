/// <reference types="node" />
// Regression suite: key boundary results of the client duplicate rule (src/lib/duplicates.ts) on the labelled dataset.
//   node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/duplicates/dataset.test.ts
// These assert the IMPLEMENTATION spec (score ≥ 0.78 with 0.45/0.30/0.25 weights), not the requirement labels.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assignDuplicates, duplicateScore, haversineM, isLikelyDuplicate, textSimilarity } from '../../src/lib/duplicates.ts';
import { CASES, toReports } from './dataset.ts';

function run(id: string) {
  const c = CASES.find((x) => x.id === id);
  assert.ok(c, `case ${id} exists`);
  const { base, newReport } = toReports(c);
  const d = haversineM(base, newReport);
  return {
    d,
    overlap: textSimilarity(base.description, newReport.description),
    score: duplicateScore(d, base.category === newReport.category, base.description, newReport.description),
    dup: isLikelyDuplicate(base, newReport),
    grouped: assignDuplicates([base, newReport]).get(newReport.id) === base.id,
  };
}

describe('duplicate dataset — distance boundary (identical text + category)', () => {
  it('BVA-D-24.4 (≈24.37 m) is a duplicate', () => {
    const r = run('BVA-D-24.4');
    assert.equal(r.dup, true);
    assert.equal(r.grouped, true);
  });

  it('BVA-D-24.5 (≈24.4725 m, just past the effective 24.4722 m radius) is NOT a duplicate', () => {
    const r = run('BVA-D-24.5');
    assert.ok(r.d > 24.4722 && r.d < 24.473, String(r.d));
    assert.ok(r.score < 0.78, String(r.score));
    assert.equal(r.dup, false);
    assert.equal(r.grouped, false);
  });

  it('identical reports between ~24.5 m and 35 m are NOT duplicates (effective radius < 35 m)', () => {
    for (const id of ['BVA-D-30', 'BVA-D-34.5', 'BVA-D-35']) assert.equal(run(id).dup, false, id);
  });

  it('beyond 35 m the score is 0', () => {
    for (const id of ['BVA-D-35.5', 'BVA-D-50']) {
      const r = run(id);
      assert.equal(r.score, 0, id);
      assert.equal(r.dup, false, id);
    }
  });
});

describe('duplicate dataset — time boundary (5 m, identical text + category)', () => {
  it('71h59m and exactly 72h00m are duplicates (window is inclusive)', () => {
    assert.equal(run('BVA-T-71h59m').dup, true);
    assert.equal(run('BVA-T-72h00m').dup, true);
    assert.equal(run('BVA-T-72h00m').grouped, true);
  });

  it('72h01m and 100h are NOT duplicates', () => {
    assert.equal(run('BVA-T-72h01m').dup, false);
    assert.equal(run('BVA-T-100h').dup, false);
  });
});

describe('duplicate dataset — text overlap boundary (d = 0, same category)', () => {
  it('overlap 1/4 is NOT a duplicate; 4/15 (score exactly 0.78) and above are', () => {
    const quarter = run('BVA-X-0.250');
    assert.equal(quarter.overlap, 0.25);
    assert.equal(quarter.dup, false);
    const exact = run('BVA-X-0.267');
    assert.equal(exact.overlap, 4 / 15);
    assert.equal(exact.dup, true);
    assert.equal(run('BVA-X-0.273').dup, true);
  });
});

describe('duplicate dataset — category', () => {
  it('different category with identical text at 0 m is NOT a duplicate (max score 0.75)', () => {
    const r = run('C01');
    assert.equal(r.d, 0);
    assert.equal(r.overlap, 1);
    assert.equal(Math.round(r.score * 1000) / 1000, 0.75);
    assert.equal(r.dup, false);
  });
});
