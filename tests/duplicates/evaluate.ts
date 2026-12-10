/// <reference types="node" />
// Runs the labelled duplicate dataset against the REAL client implementation (src/lib/duplicates.ts) and against an
// independent re-implementation of the documented rule (cross-check), then reports conformance and requirement
// accuracy.
//
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/duplicates/evaluate.ts
//
// Writes docs/qa/evidence/phase-3/duplicates-client-results.json. Exit code 1 if any conformance mismatch.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assignDuplicates,
  duplicateScore,
  DUPLICATE_RULES,
  haversineM,
  isLikelyDuplicate,
  textSimilarity,
} from '../../src/lib/duplicates.ts';
import { CASES, PARTITION_LABELS, toReports, type DuplicateCase, type Partition } from './dataset.ts';

// ------------------------------------------------------------------ independent reference implementation
// Written from the documented spec (supabase/migrations/0007 + task description), not by calling the client code.
const SPEC = { radiusM: 35, windowHours: 72, wSpatial: 0.45, wText: 0.3, wCategory: 0.25, threshold: 0.78 };
const SPEC_STOP_WORDS = ['için', 'gibi', 'olan', 'olarak', 'daha', 'çok', 'ama', 'veya', 'bir', 'bu', 'şu', 'var', 'yok', 've', 'ile', 'the', 'and', 'for', 'with'];

function refLower(s: string) {
  // Mirrors SQL lower(translate(p, 'Iİ', 'ıi')): Turkish dotted/dotless capitals first, then plain lowercase.
  return s.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
}

function refTokens(text: string): string[] {
  const out: string[] = [];
  for (const w of refLower(text).split(/[^a-z0-9çğıöşüâîû]+/)) {
    if ([...w].length < 3 || SPEC_STOP_WORDS.includes(w)) continue;
    const t = [...w].slice(0, 5).join('');
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

function refOverlap(a: string, b: string) {
  const ta = refTokens(a);
  const tb = refTokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  return ta.filter((t) => tb.includes(t)).length / Math.min(ta.length, tb.length);
}

function refDistance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  // Haversine on a sphere of R = 6 371 000 m, atan2 form (different expression from the client's asin form).
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const p1 = a.lat * rad;
  const p2 = b.lat * rad;
  const dp = (b.lat - a.lat) * rad;
  const dl = (b.lng - a.lng) * rad;
  const h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function refScore(d: number, sameCategory: boolean, a: string, b: string) {
  if (d > SPEC.radiusM) return 0;
  return SPEC.wSpatial * (1 - (d / SPEC.radiusM) ** 2) + SPEC.wText * refOverlap(a, b) + SPEC.wCategory * (sameCategory ? 1 : 0);
}

// ------------------------------------------------------------------ evaluation
type Row = {
  id: string;
  partition: Partition;
  intendedDistanceM: number;
  actualDistanceM: number;
  deltaHours: number;
  sameCategory: boolean;
  textSimilarity: number;
  score: number;
  clientIsLikelyDuplicate: boolean;
  clientAssignDuplicates: boolean;
  /** Which report assignDuplicates made the group lead ('none' = not grouped). */
  assignLead: 'base' | 'new' | 'none';
  expectedByImplementation: boolean;
  refScore: number;
  refDistanceM: number;
  refOverlap: number;
  expectedByRequirement: boolean;
  outcome: 'TP' | 'TN' | 'FP' | 'FN';
  rationale: string;
  mismatches: string[];
};

const EPS = 1e-9;

function evaluate(c: DuplicateCase): Row {
  const { base, newReport } = toReports(c);
  const actualDistanceM = haversineM(base, newReport);
  const sameCategory = base.category === newReport.category;
  const sim = textSimilarity(base.description, newReport.description);
  const score = duplicateScore(actualDistanceM, sameCategory, base.description, newReport.description);
  const clientIsLikelyDuplicate = isLikelyDuplicate(base, newReport);
  // Grouped in either direction: with equal createdAt (BVA-T-0h) assignDuplicates' sort keeps input order, so the
  // lead depends on which report is passed first. We pass [newReport, base] deliberately and accept either link.
  const assigned = assignDuplicates([newReport, base]);
  const clientAssignDuplicates = assigned.get(newReport.id) === base.id || assigned.get(base.id) === newReport.id;
  const assignLead = assigned.get(newReport.id) === base.id ? 'base' : assigned.get(base.id) === newReport.id ? 'new' : 'none';

  const rd = refDistance(base, newReport);
  const ro = refOverlap(base.description, newReport.description);
  const rs = refScore(rd, sameCategory, base.description, newReport.description);
  const hours = (Date.parse(newReport.createdAt) - Date.parse(base.createdAt)) / 3_600_000;
  const expectedByImplementation = hours >= 0 && hours <= SPEC.windowHours && rd <= SPEC.radiusM && rs >= SPEC.threshold;

  const mismatches: string[] = [];
  if (clientIsLikelyDuplicate !== expectedByImplementation) mismatches.push(`isLikelyDuplicate=${clientIsLikelyDuplicate} vs spec=${expectedByImplementation}`);
  if (clientAssignDuplicates !== clientIsLikelyDuplicate) mismatches.push(`assignDuplicates=${clientAssignDuplicates} vs isLikelyDuplicate=${clientIsLikelyDuplicate}`);
  if (Math.abs(rd - actualDistanceM) > 1e-6) mismatches.push(`distance ${actualDistanceM} vs ref ${rd}`);
  if (Math.abs(ro - sim) > EPS) mismatches.push(`textSimilarity ${sim} vs ref ${ro}`);
  if (Math.abs(rs - score) > EPS) mismatches.push(`score ${score} vs ref ${rs}`);

  const exp = c.expectedByRequirement;
  const obs = clientIsLikelyDuplicate;
  const outcome = exp && obs ? 'TP' : !exp && !obs ? 'TN' : !exp && obs ? 'FP' : 'FN';
  return {
    id: c.id,
    partition: c.partition,
    intendedDistanceM: c.distanceM,
    actualDistanceM,
    deltaHours: c.deltaHours,
    sameCategory,
    textSimilarity: sim,
    score,
    clientIsLikelyDuplicate,
    clientAssignDuplicates,
    assignLead,
    expectedByImplementation,
    refScore: rs,
    refDistanceM: rd,
    refOverlap: ro,
    expectedByRequirement: exp,
    outcome,
    rationale: c.rationale,
    mismatches,
  };
}

type Metrics = { n: number; TP: number; TN: number; FP: number; FN: number; accuracy: number | null; precision: number | null; recall: number | null; f1: number | null };

function metrics(rows: Row[]): Metrics {
  const count = (o: Row['outcome']) => rows.filter((r) => r.outcome === o).length;
  const TP = count('TP');
  const TN = count('TN');
  const FP = count('FP');
  const FN = count('FN');
  const div = (a: number, b: number) => (b === 0 ? null : a / b);
  const precision = div(TP, TP + FP);
  const recall = div(TP, TP + FN);
  const f1 = precision === null || recall === null || precision + recall === 0 ? null : (2 * precision * recall) / (precision + recall);
  return { n: rows.length, TP, TN, FP, FN, accuracy: div(TP + TN, rows.length), precision, recall, f1 };
}

const rows = CASES.map(evaluate);
const core = rows.filter((r) => !r.partition.startsWith('BVA'));
const bva = rows.filter((r) => r.partition.startsWith('BVA'));
const partitions = Object.keys(PARTITION_LABELS) as Partition[];
const perPartition = Object.fromEntries(partitions.map((p) => [p, metrics(rows.filter((r) => r.partition === p))]));
const mismatches = rows.filter((r) => r.mismatches.length > 0);

const dupDistances = rows.filter((r) => r.partition === 'BVA-D' && r.clientIsLikelyDuplicate).map((r) => r.actualDistanceM);
const nonDupDistances = rows.filter((r) => r.partition === 'BVA-D' && !r.clientIsLikelyDuplicate).map((r) => r.actualDistanceM);
const analyticalMaxRadius = SPEC.radiusM * Math.sqrt(1 - (SPEC.threshold - SPEC.wText - SPEC.wCategory) / SPEC.wSpatial);
const analyticalMinOverlap = (SPEC.threshold - SPEC.wSpatial - SPEC.wCategory) / SPEC.wText;
const thresholds = {
  largestDuplicateDistanceM: dupDistances.length ? Math.max(...dupDistances) : null,
  smallestNonDuplicateDistanceM: nonDupDistances.length ? Math.min(...nonDupDistances) : null,
  analyticalMaxRadiusIdenticalTextSameCategoryM: analyticalMaxRadius,
  analyticalMinOverlapAtZeroDistanceSameCategory: analyticalMinOverlap,
  maxScoreDifferentCategory: SPEC.wSpatial + SPEC.wText,
};

// ------------------------------------------------------------------ output
const f = (n: number | null, digits = 3) => (n === null ? 'n/a' : n.toFixed(digits));
const pad = (s: string, w: number) => s.padEnd(w);
const line = (m: Metrics) =>
  `n=${pad(String(m.n), 3)} TP=${pad(String(m.TP), 3)} TN=${pad(String(m.TN), 3)} FP=${pad(String(m.FP), 3)} FN=${pad(String(m.FN), 3)} acc=${f(m.accuracy)} prec=${f(m.precision)} rec=${f(m.recall)} F1=${f(m.f1)}`;

console.log('Duplicate detection — client implementation evaluation');
console.log(`Rules under test: ${JSON.stringify(DUPLICATE_RULES)}`);
console.log(`Cases: ${rows.length} (core A–G: ${core.length}, BVA: ${bva.length})`);
console.log('');
console.log('(a) Conformance: client vs independent spec re-implementation');
console.log(`    mismatches: ${mismatches.length}`);
for (const r of mismatches) console.log(`    - ${r.id}: ${r.mismatches.join('; ')}`);
console.log('');
console.log('(b) Requirement accuracy (expectedByRequirement vs client isLikelyDuplicate)');
console.log(`    ALL        ${line(metrics(rows))}`);
console.log(`    CORE A–G   ${line(metrics(core))}`);
console.log(`    BVA (all)  ${line(metrics(bva))}`);
for (const p of partitions) console.log(`    ${pad(p, 10)} ${line(perPartition[p]!)}   ${PARTITION_LABELS[p]}`);
console.log('');
console.log('    Errors (FP/FN):');
for (const r of rows.filter((x) => x.outcome === 'FP' || x.outcome === 'FN'))
  console.log(`    - ${pad(r.id, 13)} ${r.outcome} d=${f(r.actualDistanceM, 2)}m Δt=${f(r.deltaHours, 2)}h text=${f(r.textSimilarity)} cat=${r.sameCategory ? 'same' : 'diff'} score=${f(r.score, 4)}  ${r.rationale}`);
console.log('');
console.log('(c) Boundary value cases');
console.log(`    ${pad('id', 14)}${pad('intended_m', 11)}${pad('actual_m', 11)}${pad('delta_h', 10)}${pad('text', 7)}${pad('score', 9)}${pad('client', 8)}${pad('assign', 8)}${pad('spec', 7)}${pad('req', 7)}outcome`);
for (const r of bva)
  console.log(
    `    ${pad(r.id, 14)}${pad(f(r.intendedDistanceM, 2), 11)}${pad(f(r.actualDistanceM, 4), 11)}${pad(f(r.deltaHours, 4), 10)}${pad(f(r.textSimilarity), 7)}${pad(f(r.score, 6), 9)}${pad(String(r.clientIsLikelyDuplicate), 8)}${pad(String(r.clientAssignDuplicates), 8)}${pad(String(r.expectedByImplementation), 7)}${pad(String(r.expectedByRequirement), 7)}${r.outcome}`,
  );
console.log('');
console.log('    Thresholds:');
console.log(`    largest duplicate distance (BVA-D):      ${f(thresholds.largestDuplicateDistanceM, 4)} m`);
console.log(`    smallest non-duplicate distance (BVA-D): ${f(thresholds.smallestNonDuplicateDistanceM, 4)} m`);
console.log(`    analytical max radius (identical text+category): ${f(analyticalMaxRadius, 4)} m`);
console.log(`    analytical min text overlap at d=0, same category: ${f(analyticalMinOverlap, 4)}`);
const nonBaseLeads = rows.filter((r) => r.assignLead === 'new');
console.log(`    assignDuplicates made the NEW report the lead in: ${nonBaseLeads.map((r) => r.id).join(', ') || 'none'} (equal createdAt → input order decides)`);
console.log(`    max score with different category: ${f(thresholds.maxScoreDifferentCategory, 2)} (< ${SPEC.threshold})`);

const outFile = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/qa/evidence/phase-3/duplicates-client-results.json');
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(
  outFile,
  JSON.stringify(
    {
      generatedBy: 'tests/duplicates/evaluate.ts',
      rules: DUPLICATE_RULES,
      caseCount: rows.length,
      conformance: { mismatchCount: mismatches.length, mismatches: mismatches.map((r) => ({ id: r.id, details: r.mismatches })) },
      metrics: { all: metrics(rows), core: metrics(core), bva: metrics(bva), perPartition },
      thresholds,
      cases: rows,
    },
    null,
    2,
  ) + '\n',
);
console.log('');
console.log(`Results written to ${outFile}`);
if (mismatches.length > 0) process.exitCode = 1;
