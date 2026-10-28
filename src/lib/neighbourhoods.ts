import { NEIGHBOURHOODS, type Neighbourhood, type NeighbourhoodId } from './neighbourhoods.data';

export { NEIGHBOURHOODS, type Neighbourhood, type NeighbourhoodId };

const byId = new Map(NEIGHBOURHOODS.map((n) => [n.id, n]));

export function getNeighbourhood(id: NeighbourhoodId): Neighbourhood {
  const n = byId.get(id);
  if (!n) throw new Error(`Unknown neighbourhood: ${id}`);
  return n;
}

// Ray casting; [lng, lat] sırası GeoJSON ile aynı.
function contains(ring: [number, number][], lng: number, lat: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function neighbourhoodAt(lng: number, lat: number): Neighbourhood | null {
  return NEIGHBOURHOODS.find((n) => contains(n.boundary, lng, lat)) ?? null;
}

export function distanceMeters(a: [number, number], b: [number, number]) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const SERVICE_AREA_CENTER: [number, number] = [29.0465, 41.1105];
