// Mükerrer bildirimler (TR-02, RSK-04). Gruplamanın asıl kaynağı sunucudur (`problems.duplicate_of`);
// bu dosya haritada gösterimi ve yerel demo arka ucunda aynı kuralın uygulanmasını sağlar.
// React Native'e bağımlı değildir; `npm test` ile Node üzerinde test edilir.

export const DUPLICATE_RULES = {
  /** Aynı sorun sayılacak en uzak mesafe. */
  radiusM: 35,
  /** Aynı sorun sayılacak en uzun süre farkı. */
  windowHours: 72,
  /** HW-RES-001 TR-02: benzerlik = 0,45·konum + 0,30·metin + 0,25·kategori; eşik 0,78 (RSK-04). */
  weights: { spatial: 0.45, text: 0.3, category: 0.25 },
  threshold: 0.78,
} as const;

export type DuplicateCandidate = {
  id: string;
  category: string;
  description: string;
  lat: number;
  lng: number;
  createdAt: string;
  /** Çözülmüş kayıt, çözüldükten sonra gelen bildirimlere grup başı olamaz. */
  resolvedAt?: string | null;
};

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const STOP = new Set(['için', 'gibi', 'olan', 'olarak', 'daha', 'çok', 'ama', 'veya', 'bir', 'bu', 'şu', 'var', 'yok', 've', 'ile', 'the', 'and', 'for', 'with']);

/**
 * Sunucudaki private.text_tokens ile birebir aynıdır (supabase/migrations/0007): Türkçe küçük harf,
 * harf/rakam dışı her şey ayraç, 3 harften kısa ve dolgu sözcükleri atılır, ekleri kabaca atmak için ilk 5 harf
 * ("çukur", "çukuru", "çukurdan" → "çukur").
 */
export function tokens(text: string) {
  return new Set(
    text
      .toLocaleLowerCase('tr-TR')
      .replace(/[^a-z0-9çğıöşüâîû]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 3 && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  );
}

/** Örtüşme katsayısı: ortak sözcük / kısa metindeki sözcük sayısı. Kısa ve uzun bildirim de karşılaştırılabilir. */
export function textSimilarity(a: string, b: string) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return common / Math.min(ta.size, tb.size);
}

/** Konum yakınlığı 1 − (d / 35)²: aynı noktada 1, 35 metrede 0. Sunucudaki private.duplicate_score ile aynı. */
export function duplicateScore(distanceM: number, sameCategory: boolean, textA: string, textB: string) {
  const { radiusM, weights } = DUPLICATE_RULES;
  if (distanceM > radiusM) return 0;
  return (
    weights.spatial * (1 - (distanceM / radiusM) ** 2) +
    weights.text * textSimilarity(textA, textB) +
    weights.category * (sameCategory ? 1 : 0)
  );
}

export function isLikelyDuplicate(a: DuplicateCandidate, b: DuplicateCandidate) {
  const hours = Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) / 3_600_000;
  if (hours > DUPLICATE_RULES.windowHours) return false;
  const score = duplicateScore(haversineM(a, b), a.category === b.category, a.description, b.description);
  return score >= DUPLICATE_RULES.threshold;
}

/**
 * Her kaydın bağlı olduğu ilk kaydı (grubun başı) bulur. Eskiden yeniye gidilir; yeni kayıt, kuralı sağlayan
 * en eski grubun başına bağlanır (sunucudaki problems_detect_duplicate ile aynı). Grubun başı için değer null'dır.
 * Yeni kaydın geldiği anda çözülmüş olan baş grup kabul etmez. `separated` içindekiler (yetkilinin ayırdıkları)
 * hiçbir gruba bağlanmaz ama başkalarına grup başı olabilir.
 */
export function assignDuplicates<T extends DuplicateCandidate>(items: T[], separated: ReadonlySet<string> = new Set()) {
  const sorted = [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const leads: T[] = [];
  const result = new Map<string, string | null>();
  for (const item of sorted) {
    const lead = separated.has(item.id)
      ? undefined
      : leads.find((l) => !(l.resolvedAt && l.resolvedAt <= item.createdAt) && isLikelyDuplicate(l, item));
    if (lead) result.set(item.id, lead.id);
    else {
      leads.push(item);
      result.set(item.id, null);
    }
  }
  return result;
}

export type Groupable = { id: string; duplicateOf: string | null; createdAt: string; mine: boolean };

export type ProblemGroup<T extends Groupable> = {
  /** Haritada gösterilen kayıt: grubun başı, listede yoksa en eski üye. */
  lead: T;
  members: T[];
  /** "X kişi bildirdi" sayısı. Kimlerin bildirdiği istemciye hiç gelmez. */
  count: number;
  mine: boolean;
};

/** Görünür kayıtları gruplar. Grubun başı görünür değilse (ör. iptal edilmiş) en eski üye başa geçer. */
export function groupProblems<T extends Groupable>(items: T[]): ProblemGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const p of items) {
    const key = p.duplicateOf ?? p.id;
    const list = byKey.get(key);
    if (list) list.push(p);
    else byKey.set(key, [p]);
  }
  const groups: ProblemGroup<T>[] = [];
  for (const [key, members] of byKey) {
    members.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const lead = members.find((m) => m.id === key) ?? members[0]!;
    groups.push({ lead, members, count: members.length, mine: members.some((m) => m.mine) });
  }
  return groups;
}

/** Bir kaydın bulunduğu grubun üye sayısı (kendisi dahil). */
export function reporterCount<T extends Groupable>(items: T[], id: string) {
  const self = items.find((p) => p.id === id);
  if (!self) return 1;
  const key = self.duplicateOf ?? self.id;
  return items.filter((p) => (p.duplicateOf ?? p.id) === key).length;
}
