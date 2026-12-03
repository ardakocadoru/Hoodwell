/// <reference types="node" />
// Harita katmanlarının saf kuralları için testler:  npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assignDuplicates,
  duplicateScore,
  groupProblems,
  haversineM,
  isLikelyDuplicate,
  reporterCount,
  textSimilarity,
} from './duplicates.ts';
import { areaCenter, areaFromPoints, areaInside, areaToEwkt, parseArea, type LngLat } from './outageArea.ts';

const at = (hours: number) => new Date(Date.UTC(2026, 11, 1, 12) + hours * 3_600_000).toISOString();
// İstinye'de bir nokta; 0.0001° enlem ≈ 11 m.
const base = { lat: 41.1135, lng: 29.0571 };
const report = (id: string, dLat: number, hours: number, category = 'road', description = 'Yolda büyük bir çukur var') => ({
  id,
  category,
  description,
  lat: base.lat + dLat,
  lng: base.lng,
  createdAt: at(hours),
});

describe('duplicate rule (HW-RES-001: 35 m, 72 h, score ≥ 0.78)', () => {
  it('measures distance in metres', () => {
    const d = haversineM(base, { lat: base.lat + 0.0003, lng: base.lng });
    assert.ok(d > 32 && d < 35, String(d));
  });

  it('groups close reports of the same category and similar text inside the window', () => {
    assert.equal(isLikelyDuplicate(report('a', 0, 0), report('b', 0.0002, 30)), true);
  });

  it('keeps reports apart beyond 35 m or 72 h', () => {
    assert.equal(isLikelyDuplicate(report('a', 0, 0), report('b', 0.0004, 1)), false);
    assert.equal(isLikelyDuplicate(report('a', 0, 0), report('b', 0, 73)), false);
  });

  it('needs similar text even in the same category (RSK-04)', () => {
    const a = report('a', 0, 0, 'road', 'Kaldırımda derin çukur oluşmuş');
    assert.equal(isLikelyDuplicate(a, report('b', 0.0001, 2, 'road', 'Kaldırımdaki çukur derinleşmiş')), true);
    assert.equal(isLikelyDuplicate(a, report('c', 0.0001, 2, 'road', 'Rögar kapağı yerinden oynamış')), false);
  });

  it('never groups different categories', () => {
    assert.equal(isLikelyDuplicate(report('a', 0, 0, 'road'), report('b', 0, 1, 'noise')), false);
  });

  it('matches the server scores (supabase/tests/0007_acceptance.sql S1–S4)', () => {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    assert.equal(round(duplicateScore(0, true, 'Yolda büyük bir çukur var', 'Yolda büyük bir çukur var')), 1);
    assert.equal(round(duplicateScore(0, true, 'Yolda çukur', 'Gece müzik sesi')), 0.7);
    assert.equal(round(duplicateScore(0, false, 'Yolda çukur', 'Yolda çukur')), 0.75);
    assert.equal(textSimilarity('ÇUKUR büyük', 'çukurdan büyükçe'), 1);
    assert.equal(textSimilarity('', 'çukur'), 0);
  });

  it('does not attach new reports to a lead that was already resolved', () => {
    const lead = { ...report('a', 0, 0), resolvedAt: at(2) };
    const map = assignDuplicates([lead, report('before', 0.0001, 1), report('after', 0.0001, 3)]);
    assert.equal(map.get('before'), 'a');
    assert.equal(map.get('after'), null);
  });

  it('assignDuplicates links later reports to the oldest lead and respects separated ids', () => {
    const items = [report('c', 0.0001, 5), report('a', 0, 0), report('b', 0.0002, 3), report('far', 0.01, 1)];
    const map = assignDuplicates(items);
    assert.equal(map.get('a'), null);
    assert.equal(map.get('b'), 'a');
    assert.equal(map.get('c'), 'a');
    assert.equal(map.get('far'), null);
    assert.equal(assignDuplicates(items, new Set(['b'])).get('b'), null);
  });
});

describe('groupProblems', () => {
  const p = (id: string, duplicateOf: string | null, hours: number, mine = false) => ({ id, duplicateOf, createdAt: at(hours), mine });

  it('shows one pin per group with a reporter count', () => {
    const groups = groupProblems([p('b', 'a', 2, true), p('a', null, 0), p('x', null, 1)]);
    const g = groups.find((x) => x.lead.id === 'a')!;
    assert.equal(groups.length, 2);
    assert.equal(g.count, 2);
    assert.equal(g.mine, true);
    assert.equal(reporterCount([p('b', 'a', 2), p('a', null, 0)], 'b'), 2);
  });

  it('promotes the oldest member when the lead is not visible', () => {
    const [g] = groupProblems([p('c', 'gone', 5), p('b', 'gone', 2)]);
    assert.equal(g!.lead.id, 'b');
    assert.equal(g!.count, 2);
  });
});

describe('outage area', () => {
  const square: LngLat[] = [
    [29.05, 41.11],
    [29.06, 41.11],
    [29.06, 41.12],
    [29.05, 41.12],
  ];

  it('builds a closed polygon from at least 3 points', () => {
    const area = areaFromPoints(square)!;
    assert.equal(area.coordinates[0]![0]!.length, 5);
    assert.deepEqual(area.coordinates[0]![0]![0], area.coordinates[0]![0]![4]);
    assert.equal(areaFromPoints(square.slice(0, 2)), null);
  });

  it('parses GeoJSON objects, strings and Polygons; rejects junk', () => {
    const area = areaFromPoints(square)!;
    assert.deepEqual(parseArea(area), area);
    assert.deepEqual(parseArea(JSON.stringify(area)), area);
    assert.deepEqual(parseArea({ type: 'Polygon', coordinates: area.coordinates[0] }), area);
    assert.equal(parseArea('0106000020E6100000'), null);
    assert.equal(parseArea({ type: 'Point', coordinates: [1, 2] }), null);
    assert.equal(parseArea(null), null);
  });

  it('writes EWKT for the server', () => {
    const ewkt = areaToEwkt(areaFromPoints(square.slice(0, 3))!);
    assert.equal(ewkt, 'SRID=4326;MULTIPOLYGON(((29.05 41.11, 29.06 41.11, 29.06 41.12, 29.05 41.11)))');
  });

  it('finds the centre and checks containment', () => {
    const area = areaFromPoints(square)!;
    const [lng, lat] = areaCenter(area);
    assert.ok(Math.abs(lng - 29.055) < 1e-9 && Math.abs(lat - 41.115) < 1e-9);
    const big: LngLat[] = [
      [29.0, 41.0],
      [29.1, 41.0],
      [29.1, 41.2],
      [29.0, 41.2],
      [29.0, 41.0],
    ];
    assert.equal(areaInside(area, big), true);
    assert.equal(areaInside(areaFromPoints([[28.9, 41.1], ...square.slice(1)])!, big), false);
  });
});
