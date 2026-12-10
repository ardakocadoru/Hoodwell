// Server-side runtime evaluation of duplicate detection (Task 6).
//
// Runs every labelled case from dataset.ts through the REAL database trigger
// (private.problems_detect_duplicate, PostGIS distances) on the isolated local
// Supabase stack, then compares the observed result with
//   - expectedByRequirement (human label, requirement: 35 m / 72 h / similar), and
//   - the client implementation results (docs/qa/evidence/phase-3/duplicates-client-results.json).
//
//   supabase db reset
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/duplicates/evaluate-server.ts
//
// Every case runs in its own transaction that is rolled back.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { CASES, toReports, PARTITION_LABELS, type Partition } from './dataset.ts';

const DB_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const OUT_DIR = 'docs/qa/evidence/phase-3';
const RESIDENT_A = '6f1c2a4e-0001-4a8a-9d1e-000000000001';
const RESIDENT_B = '6f1c2a4e-0004-4a8a-9d1e-000000000004';

function psql(sql: string): string {
  return execFileSync('psql', [DB_URL, '-X', '-q', '-A', '-t', '-F', '|', '-v', 'ON_ERROR_STOP=1'], {
    input: sql,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

// Guard: only the disposable local stack with synthetic accounts.
const guard = psql(
  `select count(*) filter (where email not like '%@hoodwell.test'), count(*) from auth.users;`,
).trim();
const [foreign, total] = guard.split('|').map(Number);
if (foreign !== 0 || total === 0) {
  throw new Error(`ABORT: database is not the seeded local test stack (non-synthetic accounts: ${foreign})`);
}

const blocks = CASES.map((c) => {
  const { base, newReport } = toReports(c);
  return `
begin;
delete from public.problems;
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
  values (${lit(RESIDENT_A)}, ${lit(base.category)}, ${lit(base.description)}, ${base.lat}, ${base.lng}, 'istinye', ${lit(base.createdAt)});
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
  values (${lit(RESIDENT_B)}, ${lit(newReport.category)}, ${lit(newReport.description)}, ${newReport.lat}, ${newReport.lng}, 'istinye', ${lit(newReport.createdAt)});
select ${lit(c.id)},
       (n.duplicate_of is not null and n.duplicate_of = b.id),
       extensions.st_distance(b.location, n.location),
       private.text_overlap(b.description, n.description),
       private.duplicate_score(extensions.st_distance(b.location, n.location), b.category = n.category, b.description, n.description),
       extract(epoch from (n.created_at - b.created_at)) / 3600.0
from public.problems b, public.problems n
where b.created_by = ${lit(RESIDENT_A)} and n.created_by = ${lit(RESIDENT_B)};
rollback;`;
});

// One psql call per case so that a rejected insert (e.g. a point outside the
// service area) is recorded instead of aborting the whole run.
const notEvaluable: { id: string; reason: string }[] = [];
const rows = CASES.flatMap((c, i) => {
  try {
    const line = psql(blocks[i]).split('\n').find((l) => l.includes('|'));
    if (!line) throw new Error('no result row');
    const [id, dup, dist, overlap, score, hours] = line.split('|');
    return [{ id, serverDuplicate: dup === 't', serverDistanceM: Number(dist), serverOverlap: Number(overlap), serverScore: Number(score), deltaHours: Number(hours) }];
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? String(error);
    notEvaluable.push({ id: c.id, reason: stderr.split('\n')[0].trim() });
    return [];
  }
});

type ClientCase = { id: string; clientIsLikelyDuplicate: boolean; actualDistanceM: number; score: number };
const client = JSON.parse(readFileSync(`${OUT_DIR}/duplicates-client-results.json`, 'utf8')) as { cases: ClientCase[] };
const clientById = new Map(client.cases.map((c) => [c.id, c]));

type Outcome = 'TP' | 'TN' | 'FP' | 'FN';
const results = rows.map((r) => {
  const c = CASES.find((x) => x.id === r.id)!;
  const cl = clientById.get(r.id);
  const outcome: Outcome = r.serverDuplicate
    ? c.expectedByRequirement ? 'TP' : 'FP'
    : c.expectedByRequirement ? 'FN' : 'TN';
  return {
    ...r,
    partition: c.partition,
    expectedByRequirement: c.expectedByRequirement,
    clientDuplicate: cl?.clientIsLikelyDuplicate ?? null,
    clientDistanceM: cl?.actualDistanceM ?? null,
    clientScore: cl?.score ?? null,
    clientServerAgree: cl ? cl.clientIsLikelyDuplicate === r.serverDuplicate : null,
    outcome,
  };
});

function metrics(subset: typeof results) {
  const n = (o: Outcome) => subset.filter((r) => r.outcome === o).length;
  const tp = n('TP'), tn = n('TN'), fp = n('FP'), fn = n('FN');
  const div = (a: number, b: number) => (b === 0 ? null : a / b);
  const precision = div(tp, tp + fp);
  const recall = div(tp, tp + fn);
  const f1 = precision !== null && recall !== null && precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : null;
  return { n: subset.length, tp, tn, fp, fn, accuracy: div(tp + tn, subset.length), precision, recall, f1 };
}

const groups: Record<string, typeof results> = { ALL: results };
for (const p of Object.keys(PARTITION_LABELS) as Partition[]) {
  const subset = results.filter((r) => r.partition === p);
  if (subset.length) groups[p] = subset;
}
const table = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, metrics(v)]));
const disagreements = results.filter((r) => r.clientServerAgree === false);

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/duplicates-server-results.json`, JSON.stringify({ generatedBy: 'tests/duplicates/evaluate-server.ts', database: '127.0.0.1:54322 (local)', evaluated: results.length, notEvaluable, metrics: table, disagreements, cases: results }, null, 2));

const f = (x: number | null, d = 3) => (x === null ? 'n/a' : x.toFixed(d));
console.log(`Server-side duplicate detection — ${results.length} of ${CASES.length} cases evaluated (local stack)`);
console.log(`Not evaluable: ${notEvaluable.length}`);
for (const n of notEvaluable) console.log(`  ${n.id}: ${n.reason}`);
console.log('');
console.log('Set        n   TP  TN  FP  FN   Acc    Prec   Rec    F1');
for (const [k, m] of Object.entries(table)) {
  console.log(`${k.padEnd(8)} ${String(m.n).padStart(3)} ${String(m.tp).padStart(4)}${String(m.tn).padStart(4)}${String(m.fp).padStart(4)}${String(m.fn).padStart(4)}   ${f(m.accuracy)}  ${f(m.precision)}  ${f(m.recall)}  ${f(m.f1)}`);
}
console.log(`\nClient vs server disagreements: ${disagreements.length}`);
for (const d of disagreements) {
  console.log(`  ${d.id}: server=${d.serverDuplicate} (d=${f(d.serverDistanceM, 4)} m, score=${f(d.serverScore, 6)}) client=${d.clientDuplicate} (d=${f(d.clientDistanceM, 4)} m, score=${f(d.clientScore, 6)})`);
}
console.log('\nBoundary cases (server):');
for (const r of results.filter((x) => x.id.startsWith('BVA'))) {
  console.log(`  ${r.id.padEnd(16)} d=${f(r.serverDistanceM, 4).padStart(8)} m  Δt=${f(r.deltaHours, 3).padStart(7)} h  overlap=${f(r.serverOverlap, 3)}  score=${f(r.serverScore, 6)}  duplicate=${r.serverDuplicate}`);
}
