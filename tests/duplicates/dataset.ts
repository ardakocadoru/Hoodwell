/// <reference types="node" />
// Labelled synthetic dataset for duplicate-report detection (Phase 3 QA).
//
// Requirement (Phase 2): similar reports within 35 m and 72 h should be evaluated as duplicates using location,
// text and category similarity. Implementation under test: src/lib/duplicates.ts (client copy) and
// supabase/migrations/0007_outage_area_and_duplicates.sql (server trigger, authoritative).
//
// Every case is a PAIR: an existing `base` report and a `newReport` submitted later.
//
// Geometry
//   * Base point: İstinye, lat 41.1145, lng 29.0525 (BASE_POINT).
//   * The new report is offset due NORTH by the intended distance using 1 m = 1 / 111320 degrees of latitude
//     (METERS_PER_DEG_LAT). Longitude is unchanged.
//   * This conversion is an approximation. The ACTUAL distance is whatever haversineM() (sphere, R = 6 371 000 m)
//     returns; evaluate.ts reports it. On that sphere 1/111320° ≈ 0.99888 m, so e.g. 24.5 m intended ≈ 24.4725 m
//     actual. PostGIS st_distance on geography uses the WGS84 spheroid and will give a slightly different value
//     (≈ 0.99763 m per 1/111320° at this latitude) — relevant for the server-side harness near boundaries.
//
// Time
//   * The new report is created at REFERENCE_TIME; the base report `deltaHours` earlier
//     (base.hoursBefore === deltaHours). Durations are converted to milliseconds with Math.round.
//
// Labels
//   * expectedByRequirement: would a reasonable reviewer consider both reports the same real-world issue AND are
//     they within 35 m and 72 h. It is NOT derived from the implementation's formula.
//   * BVA cases use identical text + category, so the label depends only on the distance / time limit
//     (≤ 35 m and ≤ 72 h → true). Text-overlap BVA cases (BVA-X) describe the same pothole in different words → true.
//
// For the server-side harness: import CASES (or call toReports) — coordinates and deltaHours are all that is needed.

import type { ProblemCategory } from '../../src/lib/types.ts';

export const BASE_POINT = { lat: 41.1145, lng: 29.0525 } as const;
export const METERS_PER_DEG_LAT = 111_320;
/** Creation time of every `newReport`. */
export const REFERENCE_TIME = '2026-12-01T12:00:00.000Z';

export type Partition =
  | 'A' // true duplicates
  | 'B' // clear non-duplicates
  | 'C' // same/similar text, different category
  | 'D' // same category, different issue/text
  | 'E' // paraphrases / synonyms of the same issue (false-negative candidates)
  | 'F' // shared generic words, different issues (false-positive candidates)
  | 'G' // Turkish specifics: casing, stop words, short words, suffixes
  | 'BVA-D' // distance boundary (identical text + category)
  | 'BVA-T' // time boundary (identical text + category)
  | 'BVA-X'; // text-overlap boundary at d = 0, same category

export const PARTITION_LABELS: Record<Partition, string> = {
  A: 'True duplicates',
  B: 'Clear non-duplicates',
  C: 'Different category',
  D: 'Same category, different issue',
  E: 'Paraphrases / synonyms',
  F: 'Shared generic words, different issue',
  G: 'Turkish specifics',
  'BVA-D': 'Boundary: distance',
  'BVA-T': 'Boundary: time',
  'BVA-X': 'Boundary: text overlap',
};

export type CaseReport = { lat: number; lng: number; category: ProblemCategory; description: string };

export type DuplicateCase = {
  id: string;
  partition: Partition;
  base: CaseReport & { hoursBefore: number };
  newReport: CaseReport;
  /** Intended northward offset in metres (actual haversine distance is computed by evaluate.ts). */
  distanceM: number;
  /** Hours between base and newReport (base is older). */
  deltaHours: number;
  expectedByRequirement: boolean;
  rationale: string;
};

type Side = [ProblemCategory, string];

const MIN = 1 / 60;

function pair(
  id: string,
  partition: Partition,
  distanceM: number,
  deltaHours: number,
  [baseCategory, baseDescription]: Side,
  [newCategory, newDescription]: Side,
  expectedByRequirement: boolean,
  rationale: string,
): DuplicateCase {
  return {
    id,
    partition,
    base: { lat: BASE_POINT.lat, lng: BASE_POINT.lng, category: baseCategory, description: baseDescription, hoursBefore: deltaHours },
    newReport: {
      lat: BASE_POINT.lat + distanceM / METERS_PER_DEG_LAT,
      lng: BASE_POINT.lng,
      category: newCategory,
      description: newDescription,
    },
    distanceM,
    deltaHours,
    expectedByRequirement,
    rationale,
  };
}

const POTHOLE: Side = ['road', 'Yolda büyük bir çukur var'];

export const CASES: DuplicateCase[] = [
  // ---------------------------------------------------------------- A: true duplicates
  pair('A01', 'A', 3, 1, POTHOLE, ['road', 'Yolda büyük çukur oluşmuş'], true, 'Same pothole, near-identical wording'),
  pair('A02', 'A', 8, 5, ['lighting', 'Sokak lambası yanmıyor'], ['lighting', 'Sokak lambası gece yanmıyor'], true, 'Same unlit street lamp'),
  pair('A03', 'A', 12, 20, ['waste', 'Çöp konteyneri taşmış, etrafa çöp saçılmış'], ['waste', 'Konteyner taşmış, çöpler sokağa saçılmış'], true, 'Same overflowing container'),
  pair('A04', 'A', 6, 2, ['water', 'Su borusu patladı, yola su akıyor'], ['water', 'Patlak su borusu, yola su akıyor'], true, 'Same burst pipe'),
  pair('A05', 'A', 10, 30, ['park', 'Parktaki salıncak kırık'], ['park', 'Parkta salıncağın zinciri kırık'], true, 'Same broken swing'),
  pair('A06', 'A', 4, 0.5, ['traffic', 'Kavşaktaki trafik lambası çalışmıyor'], ['traffic', 'Trafik lambası arızalı, kavşakta çalışmıyor'], true, 'Same broken traffic light'),
  pair('A07', 'A', 15, 48, ['noise', 'Gece yarısı inşaat gürültüsü'], ['noise', 'Gece inşaattan gelen gürültü dayanılmaz'], true, 'Same night-time construction noise'),
  pair('A08', 'A', 5, 3, ['road', 'Large pothole on the street'], ['road', 'Big pothole on the street near the bus stop'], true, 'Same pothole (English)'),
  pair('A09', 'A', 9, 12, ['lighting', 'Street lamp is not working'], ['lighting', 'The street lamp is not working at night'], true, 'Same lamp (English)'),
  pair('A10', 'A', 20, 10, ['road', 'Kaldırım taşları kırılmış'], ['road', 'Kaldırım taşları yerinden kırılmış'], true, 'Same broken paving at 20 m'),
  pair('A11', 'A', 22, 60, ['waste', 'Moloz yığını kaldırıma bırakılmış'], ['waste', 'Kaldırımda moloz yığını var'], true, 'Same rubble pile at 22 m, 60 h'),
  pair('A12', 'A', 24, 70, ['water', 'Rögar taşıyor, pis su sokakta'], ['water', 'Rögar taşıyor sokakta pis koku'], true, 'Same overflowing manhole at 24 m, 70 h'),
  pair('A13', 'A', 28, 2, ['lighting', 'Park lambası yanmıyor'], ['lighting', 'Park lambası yanmıyor'], true, 'Identical report 28 m away (GPS drift) — within 35 m'),
  pair('A14', 'A', 32, 1, POTHOLE, POTHOLE, true, 'Identical pothole report 32 m away — within 35 m'),

  // ---------------------------------------------------------------- B: clear non-duplicates
  pair('B01', 'B', 300, 2, ['road', 'Yolda çukur var'], ['road', 'Yolda çukur var'], false, 'Same text but 300 m apart'),
  pair('B02', 'B', 5, 200, ['road', 'Yolda çukur var'], ['road', 'Yolda çukur var'], false, 'Same place but 200 h apart'),
  pair('B03', 'B', 5, 1, ['road', 'Yolda çukur'], ['noise', 'Gece yüksek sesle müzik'], false, 'Unrelated issues'),
  pair('B04', 'B', 10, 3, ['waste', 'Çöp konteyneri taşmış'], ['lighting', 'Sokak lambası yanmıyor'], false, 'Unrelated issues'),
  pair('B05', 'B', 80, 10, ['water', 'Su borusu patladı'], ['water', 'Su borusu patladı'], false, 'Same text, 80 m apart (outside radius)'),
  pair('B06', 'B', 2, 1, ['park', 'Bank kırılmış'], ['traffic', 'Dur tabelası devrilmiş'], false, 'Unrelated issues'),
  pair('B07', 'B', 1000, 100, ['other', 'Sokak köpekleri saldırgan'], ['other', 'Sokak köpekleri saldırgan'], false, 'Far apart in space and time'),
  pair('B08', 'B', 0, 0, ['noise', 'Komşunun köpeği sürekli havlıyor'], ['waste', 'Evsel atıklar kaldırımda bekliyor'], false, 'Same spot, unrelated issues'),

  // ---------------------------------------------------------------- C: different category
  pair('C01', 'C', 0, 1, ['road', 'Yolda büyük çukur'], ['traffic', 'Yolda büyük çukur'], true, 'Same pothole; reporter picked traffic instead of road'),
  pair('C02', 'C', 5, 2, ['lighting', 'Sokak lambası yanmıyor'], ['traffic', 'Sokak lambası yanmıyor'], true, 'Same lamp; category chosen differently'),
  pair('C03', 'C', 3, 4, ['water', 'Rögar kapağı açık kalmış'], ['road', 'Rögar kapağı açık, yolda tehlike'], true, 'Same open manhole; water vs road'),
  pair('C04', 'C', 8, 6, ['waste', 'Parkta çöpler birikmiş'], ['park', 'Parkta çöpler birikmiş'], true, 'Same litter in park; waste vs park'),
  pair('C05', 'C', 10, 3, ['other', 'Kaldırımda ağaç devrilmiş'], ['park', 'Ağaç devrilmiş kaldırımı kapatmış'], true, 'Same fallen tree; other vs park'),
  pair('C06', 'C', 4, 2, ['lighting', 'Park içinde lamba yanmıyor'], ['park', 'Park içinde bank kırık'], false, 'Different issues in the same park'),
  pair('C07', 'C', 6, 5, ['noise', 'Gece inşaat gürültüsü'], ['road', 'İnşaat yolu kazdı, çukur bıraktı'], false, 'Noise vs road damage from same site — different issues'),
  pair('C08', 'C', 2, 1, ['water', 'Su borusu patladı, yol çöktü'], ['road', 'Su borusu patladı, yol çöktü'], true, 'Same burst pipe/collapse; water vs road'),

  // ---------------------------------------------------------------- D: same category, different issue
  pair('D01', 'D', 5, 3, ['road', 'Yolda çukur var'], ['road', 'Rögar kapağı yerinden oynamış'], false, 'Pothole vs loose manhole cover'),
  pair('D02', 'D', 3, 10, ['lighting', 'Sokak lambası yanmıyor'], ['lighting', 'Elektrik direği eğilmiş, devrilecek'], false, 'Unlit lamp vs leaning pole (described differently)'),
  pair('D03', 'D', 6, 4, ['waste', 'Konteyner taşmış'], ['waste', 'Kaldırıma moloz dökülmüş'], false, 'Overflowing bin vs dumped rubble'),
  pair('D04', 'D', 8, 12, ['park', 'Salıncak kırık'], ['park', 'Çimler biçilmemiş, otlar uzamış'], false, 'Broken swing vs uncut grass'),
  pair('D05', 'D', 10, 20, ['noise', 'Bar müziği gece geç saate kadar'], ['noise', 'Sabah erken saatte inşaat makinesi'], false, 'Bar music vs morning construction'),
  pair('D06', 'D', 4, 2, ['traffic', 'Stop sign is missing'], ['traffic', 'Road markings are faded'], false, 'Missing sign vs faded markings (English)'),
  pair('D07', 'D', 20, 6, ['water', 'Su kaçağı'], ['water', 'Tıkalı rögar'], false, 'Leak vs blocked drain'),

  // ---------------------------------------------------------------- E: paraphrases / synonyms of the same issue
  pair('E01', 'E', 5, 2, ['lighting', 'Sokak lambası yanmıyor'], ['lighting', 'Direkteki ışık söndü, sokak karanlık'], true, 'Same lamp, paraphrased'),
  pair('E02', 'E', 5, 2, ['lighting', 'Lamba yanmıyor'], ['lighting', 'Gece ışıklar sönük, karanlık'], true, 'Same lamp, synonyms only'),
  pair('E03', 'E', 8, 6, ['road', 'Asfaltta çukur oluştu'], ['road', 'Yol bozulmuş, araçlar zıplıyor'], true, 'Same pothole, no shared words'),
  pair('E04', 'E', 3, 1, ['waste', 'Çöpler toplanmadı'], ['waste', 'Çöp kamyonu üç gündür gelmedi'], true, 'Same missed collection ("çöpler" vs "çöp" differ after 5-char cut)'),
  pair('E05', 'E', 4, 2, ['lighting', 'Streetlight broken'], ['lighting', 'Street lamp is not working'], true, 'Same lamp, English synonyms'),
  pair('E06', 'E', 6, 3, ['water', 'Su borusu patlamış'], ['water', 'Boru patlağı, her yer su'], true, 'Same burst pipe, paraphrased'),
  pair('E07', 'E', 10, 8, ['noise', 'Komşu gece yüksek sesle müzik dinliyor'], ['noise', 'Gece boyunca gürültülü parti'], true, 'Same loud party, paraphrased'),
  pair('E08', 'E', 2, 1, ['park', 'Banklar kırılmış'], ['park', 'Oturma bankları parçalanmış'], true, 'Same broken benches, paraphrased'),
  pair('E09', 'E', 3, 2, ['road', 'Pothole on main road'], ['road', 'Ana yolda çukur'], true, 'Same pothole, English vs Turkish'),

  // ---------------------------------------------------------------- F: shared generic words, different issue
  pair('F01', 'F', 5, 2, ['road', 'Kaldırım kırık'], ['road', 'Kaldırıma araçlar park ediyor'], false, 'Broken pavement vs cars parked on pavement'),
  pair('F02', 'F', 4, 3, ['lighting', 'Sokak lambası yanmıyor'], ['lighting', 'Sokak lambası direği eğilmiş'], false, 'Unlit bulb vs leaning pole (structural hazard)'),
  pair('F03', 'F', 6, 5, ['waste', 'Çöp konteyneri kırık'], ['waste', 'Çöp konteyneri yanlış yere konmuş'], false, 'Broken bin vs misplaced bin'),
  pair('F04', 'F', 3, 1, ['water', 'Su sayacı bozuk'], ['water', 'Su borusu bozuk'], false, 'Faulty meter vs faulty pipe'),
  pair('F05', 'F', 8, 10, ['park', 'Parktaki çeşme bozuk'], ['park', 'Parktaki kamera bozuk'], false, 'Broken fountain vs broken camera'),
  pair('F06', 'F', 5, 4, ['traffic', 'Traffic light not working'], ['traffic', 'Traffic camera not working'], false, 'Traffic light vs traffic camera (English)'),
  pair('F07', 'F', 10, 20, ['road', 'Yolda çukur var'], ['road', 'Yolda çalışma var, yol kapalı'], false, 'Pothole vs road works closure'),

  // ---------------------------------------------------------------- G: Turkish specifics
  pair('G01', 'G', 3, 1, ['lighting', "İSTİNYE CADDESİ'NDE LAMBA YANMIYOR"], ['lighting', 'istinye caddesinde lamba yanmıyor'], true, 'Dotted capital İ + apostrophe suffix'),
  pair('G02', 'G', 3, 1, ['lighting', 'IŞIK YANMIYOR'], ['lighting', 'ışık yanmıyor'], true, 'Dotless capital I → ı (Turkish all-caps)'),
  pair('G03', 'G', 3, 1, ['lighting', 'LIGHTS FLICKERING'], ['lighting', 'lights flickering'], true, 'English all-caps: tr-TR lowercases I to ı'),
  pair('G04', 'G', 3, 1, ['road', 'Bu yol çok kötü'], ['road', 'Yol çok ama çok kötü'], true, 'Stop words (bu, çok, ama) ignored'),
  pair('G05', 'G', 3, 1, ['water', 'Su yok'], ['water', 'Su yok, ne var ne yok'], true, 'Only short/stop words → empty token sets'),
  pair('G06', 'G', 3, 1, ['park', 'Ağaç devrildi'], ['park', 'Ağacı devrilmiş'], true, 'Consonant mutation ağaç→ağacı; rescued by "devri"'),
  pair('G07', 'G', 3, 1, ['park', 'Ağaç kırık'], ['park', 'Ağacın dalı kırılmış'], true, 'Consonant mutation + kırık/kırıl differ after 5-char cut'),
  pair('G08', 'G', 3, 1, ['road', 'Çukur'], ['road', 'Çukurdan araçlar zarar görüyor'], true, 'Suffix stripped by 5-char prefix (çukurdan→çukur)'),
  pair('G09', 'G', 3, 1, ['waste', 'Kâğıt atıklar sokağa saçılmış'], ['waste', 'Kağıt atıklar sokağa saçılmış'], true, 'Circumflex â vs a'),
  pair('G10', 'G', 3, 1, ['lighting', 'Isik yanmiyor'], ['lighting', 'Işık yanmıyor'], true, 'ASCII-typed Turkish (no ı/ş) vs proper Turkish'),

  // ---------------------------------------------------------------- BVA-D: distance (identical text + category, 1 h)
  ...[0, 13.8, 24.4, 24.45, 24.5, 24.6, 30, 34.5, 35.0, 35.5, 50].map((d) =>
    pair(`BVA-D-${d}`, 'BVA-D', d, 1, POTHOLE, POTHOLE, d <= 35, d <= 35 ? 'Identical report within 35 m' : 'Identical report beyond 35 m'),
  ),

  // ---------------------------------------------------------------- BVA-T: time (identical text + category, 5 m)
  pair('BVA-T-0h', 'BVA-T', 5, 0, POTHOLE, POTHOLE, true, 'Same instant'),
  pair('BVA-T-71h59m', 'BVA-T', 5, 71 + 59 * MIN, POTHOLE, POTHOLE, true, 'One minute inside 72 h'),
  pair('BVA-T-72h00m', 'BVA-T', 5, 72, POTHOLE, POTHOLE, true, 'Exactly 72 h (inclusive)'),
  pair('BVA-T-72h01m', 'BVA-T', 5, 72 + MIN, POTHOLE, POTHOLE, false, 'One minute outside 72 h'),
  pair('BVA-T-100h', 'BVA-T', 5, 100, POTHOLE, POTHOLE, false, 'Well outside 72 h'),

  // ---------------------------------------------------------------- BVA-X: text overlap at d = 0, same category, 1 h
  pair(
    'BVA-X-0.200', 'BVA-X', 0, 1,
    ['road', 'Asfalt çukuru lastik patlatıyor, tehlikeli'],
    ['road', 'Yoldaki çukur yüzünden araçlar savruluyor'],
    true, 'Same pothole; overlap 1/5',
  ),
  pair(
    'BVA-X-0.250', 'BVA-X', 0, 1,
    ['road', 'Çukur derin tehlikeli büyüyor'],
    ['road', 'Asfalttaki çukur arabaların lastiğini patlatıyor'],
    true, 'Same pothole; overlap 1/4',
  ),
  pair(
    'BVA-X-0.267', 'BVA-X', 0, 1,
    ['road', 'Kavşak girişindeki asfalt çukuru yağmurdan sonra büyüdü, motosikletler kayıyor, otobüsler sarsılıyor, gece görünmüyor, belediye gelmeli'],
    ['road', 'Okul önündeki kavşakta asfalt çökmüş ve kocaman çukur açılmış; sabahları servis şoförleri yavaşlamak zorunda kalıyor, motosikletliler düşme tehlikesi yaşıyor, öğrenciler korkuyor'],
    true, 'Same pothole; overlap 4/15 (exact threshold 0.78)',
  ),
  pair(
    'BVA-X-0.273', 'BVA-X', 0, 1,
    ['road', 'Fırın önündeki asfalt çökmüş, büyük çukur oluşmuş, yağmurla birlikte çamur birikiyor'],
    ['road', 'Büyük çukur var, asfalt tamamen bozuk; bisikletliler devriliyor, taksiler kaçamıyor, çocuklar tehlikede, ışıklandırma yetersiz'],
    true, 'Same pothole; overlap 3/11',
  ),
  pair(
    'BVA-X-0.286', 'BVA-X', 0, 1,
    ['road', 'Mahalle girişinde derin çukur, araçlar zarar görüyor'],
    ['road', 'Çukur yüzünden sabah iki araba lastik patlattı, belediye derin onarım yapmalı'],
    true, 'Same pothole; overlap 2/7',
  ),
];

export type TimedReport = CaseReport & { id: string; createdAt: string };

/** Builds the two concrete reports (with ids and ISO timestamps) for a case. */
export function toReports(c: DuplicateCase): { base: TimedReport; newReport: TimedReport } {
  const ref = Date.parse(REFERENCE_TIME);
  const { hoursBefore, ...base } = c.base;
  return {
    base: { ...base, id: `${c.id}:base`, createdAt: new Date(ref - Math.round(hoursBefore * 3_600_000)).toISOString() },
    newReport: { ...c.newReport, id: `${c.id}:new`, createdAt: REFERENCE_TIME },
  };
}
