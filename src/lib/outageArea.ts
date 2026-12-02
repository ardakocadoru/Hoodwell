// Kesinti bölgesi (docs/contracts.md bölüm 9): mahallenin tamamı yerine çizilen alan.
// Sunucuda `outages.area geography(MultiPolygon, 4326)`; istemcide GeoJSON MultiPolygon.
// React Native'e bağımlı değildir; `npm test` ile Node üzerinde test edilir.

/** [boylam, enlem] */
export type LngLat = [number, number];

export type OutageArea = { type: 'MultiPolygon'; coordinates: LngLat[][][] };

const isLngLat = (p: unknown): p is LngLat =>
  Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;

const isRing = (r: unknown): r is LngLat[] => Array.isArray(r) && r.length >= 4 && r.every(isLngLat);

/**
 * Sunucudan gelen değeri güvenle okur. PostgREST, PostGIS 3 ile GeoJSON nesnesi döner;
 * metin olarak gelirse ayrıştırılır. Polygon da kabul edilip MultiPolygon'a çevrilir. Okunamazsa null.
 */
export function parseArea(raw: unknown): OutageArea | null {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const g = value as { type?: unknown; coordinates?: unknown };
  const polygons =
    g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' && Array.isArray(g.coordinates) ? g.coordinates : null;
  if (!polygons || polygons.length === 0) return null;
  const clean: LngLat[][][] = [];
  for (const poly of polygons) {
    if (!Array.isArray(poly) || poly.length === 0 || !poly.every(isRing)) return null;
    clean.push((poly as LngLat[][]).map((ring) => ring.map(([lng, lat]) => [lng, lat] as LngLat)));
  }
  return { type: 'MultiPolygon', coordinates: clean };
}

/** Çizimdeki noktalardan kapalı tek halkalı alan. En az 3 farklı nokta gerekir. */
export function areaFromPoints(points: LngLat[]): OutageArea | null {
  const unique = points.filter((p, i) => i === 0 || p[0] !== points[i - 1]![0] || p[1] !== points[i - 1]![1]);
  if (unique.length > 1) {
    const [first, last] = [unique[0]!, unique.at(-1)!];
    if (first[0] === last[0] && first[1] === last[1]) unique.pop();
  }
  if (unique.length < 3) return null;
  return { type: 'MultiPolygon', coordinates: [[[...unique, unique[0]!]]] };
}

/** Sunucuya yazmak için EWKT. geography_in bu biçimi her PostGIS sürümünde kabul eder. */
export function areaToEwkt(area: OutageArea): string {
  const ring = (r: LngLat[]) => `(${r.map(([lng, lat]) => `${lng} ${lat}`).join(', ')})`;
  const polygon = (p: LngLat[][]) => `(${p.map(ring).join(', ')})`;
  return `SRID=4326;MULTIPOLYGON(${area.coordinates.map(polygon).join(', ')})`;
}

/** Etiket konumu için alanın ağırlık merkezi (en büyük poligonun dış halkası). */
export function areaCenter(area: OutageArea): LngLat {
  let best: LngLat[] = area.coordinates[0]![0]!;
  let bestArea = -1;
  for (const poly of area.coordinates) {
    const a = Math.abs(signedArea(poly[0]!));
    if (a > bestArea) {
      bestArea = a;
      best = poly[0]!;
    }
  }
  // Büyük koordinatlarla çarpımda hassasiyet kaybolmasın diye ilk köşeye göre hesaplanır.
  const [ox, oy] = best[0]!;
  const ring = best.map(([x, y]) => [x - ox, y - oy] as LngLat);
  const a = signedArea(ring);
  if (Math.abs(a) < 1e-14) {
    const n = ring.length - 1 || 1;
    const sum = ring.slice(0, n).reduce((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0]);
    return [ox + sum[0] / n, oy + sum[1] / n];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i]!;
    const [x1, y1] = ring[i + 1]!;
    const f = x0 * y1 - x1 * y0;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  return [ox + cx / (6 * a), oy + cy / (6 * a)];
}

function signedArea(ring: LngLat[]) {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i]![0] * ring[i + 1]![1] - ring[i + 1]![0] * ring[i]![1];
  return s / 2;
}

/** Nokta poligonun içinde mi (ışın yöntemi; küçük alanlar için düzlem yaklaşımı yeterli). */
export function pointInRing([x, y]: LngLat, ring: LngLat[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Çizilen alanın tüm köşeleri mahalle sınırının içinde mi (sunucudaki ST_CoveredBy kontrolünün istemci ön kontrolü). */
export function areaInside(area: OutageArea, boundary: LngLat[]) {
  return area.coordinates.every((poly) => poly[0]!.every((p) => pointInRing(p, boundary)));
}
