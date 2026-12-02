// Mükerrer bildirimler (TR-02, RSK-04). Gruplamanın asıl kaynağı sunucudur (`problems.duplicate_of`);
// bu dosya haritada gösterimi ve yerel demo arka ucunda aynı kuralın uygulanmasını sağlar.
// React Native'e bağımlı değildir; `npm test` ile Node üzerinde test edilir.

export const DUPLICATE_RULES = {
  /** Aynı sorun sayılacak en uzak mesafe. */
  radiusM: 35,
  /** Aynı sorun sayılacak en uzun süre farkı. */
  windowHours: 72,
  /** Kategori farklıysa kısa metindeki kelimelerin en az bu oranı uzun metinde de geçmeli. */
  textSimilarity: 0.4,
} as const;

export type DuplicateCandidate = {
  id: string;
  category: string;
  description: string;
  lat: number;
  lng: number;
  createdAt: string;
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

/** Türkçe ekleri kabaca atmak için kelimenin ilk 5 harfi kullanılır ("çukur", "çukuru", "çukurdan" → "çukur"). */
export function tokens(text: string) {
  return new Set(
    text
      .toLocaleLowerCase('tr-TR')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  );
}

export function textSimilarity(a: string, b: string) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  // Örtüşme katsayısı: kısa bir bildirimle uzun bir bildirimi de karşılaştırabilsin.
  return common / Math.min(ta.size, tb.size);
}

export function isLikelyDuplicate(a: DuplicateCandidate, b: DuplicateCandidate) {
  if (haversineM(a, b) > DUPLICATE_RULES.radiusM) return false;
  const hours = Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) / 3_600_000;
  if (hours > DUPLICATE_RULES.windowHours) return false;
  return a.category === b.category || textSimilarity(a.description, b.description) >= DUPLICATE_RULES.textSimilarity;
}

/**
 * Her kaydın bağlı olduğu ilk kaydı (grubun başı) bulur. Eskiden yeniye gidilir; yeni kayıt,
 * kuralı sağlayan en eski grubun başına bağlanır. Grubun başının kendisi için değer null'dır.
 * `separated` içindeki kayıtlar (yetkilinin ayırdıkları) hiçbir gruba bağlanmaz.
 */
export function assignDuplicates<T extends DuplicateCandidate>(items: T[], separated: ReadonlySet<string> = new Set()) {
  const sorted = [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const leads: T[] = [];
  const result = new Map<string, string | null>();
  for (const item of sorted) {
    const lead = separated.has(item.id) ? undefined : leads.find((l) => isLikelyDuplicate(l, item));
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
