import type { Outage, Problem } from './types';

// Görünürlük süreleri (HW-PM-003 bölüm 3.2). Listeden ya da haritadan kaldırmak silmek değildir;
// kayıtlar veritabanında, yetkili panelinde ve kişinin kendi bildirimlerinde kalır.
export const HIDE_AFTER_MS = 24 * 3_600_000;

/** Çözülen bildirim, ikinci yetkilinin onayından 24 saat sonra haritadan kalkar. */
export function isOnMap(p: Pick<Problem, 'status' | 'resolvedAt'>, now = Date.now()) {
  if (p.status !== 'resolved' || !p.resolvedAt) return true;
  return new Date(p.resolvedAt).getTime() > now - HIDE_AFTER_MS;
}

/** Biten kesinti, gerçekleşen bitişten (yoksa planlanan bitişten) 24 saat sonra mahalle listesinden kalkar. */
export function isOutageListed(o: Pick<Outage, 'endsAt' | 'closedAt'>, now = Date.now()) {
  const end = o.closedAt ?? o.endsAt;
  if (!end) return true;
  return new Date(end).getTime() > now - HIDE_AFTER_MS;
}
