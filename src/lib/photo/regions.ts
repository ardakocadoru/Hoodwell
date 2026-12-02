// Cihazdaki tespit sonucunu maskelenecek bölgelere çevirir (HW-PM-003 F-03).
// React Native'e bağımlı değildir; `npm test` ile Node üzerinde test edilir.

/** 0…1 aralığında, sol üst köşe başlangıçlı dikdörtgen. */
export type Box = { x: number; y: number; width: number; height: number };

export type MaskKind = 'face' | 'plate' | 'number' | 'manual';

export type MaskRegion = { id: string; kind: MaskKind; box: Box };

export type DetectionResult = {
  faces: Box[];
  texts: { text: string; candidates?: string[]; box: Box }[];
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Kutuyu kenarlarından oransal büyütür ve görüntü sınırına kırpar. */
export function expandBox(b: Box, left: number, top: number, right = left, bottom = top): Box {
  const x0 = clamp01(b.x - b.width * left);
  const y0 = clamp01(b.y - b.height * top);
  const x1 = clamp01(b.x + b.width * (1 + right));
  const y1 = clamp01(b.y + b.height * (1 + bottom));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function isValidBox(b: Box) {
  return [b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width > 0.002 && b.height > 0.002;
}

// Plakada rakam olması gereken yerlerde OCR'ın sık karıştırdığı harfler.
const DIGIT_LOOKALIKE: Record<string, string> = { O: '0', D: '0', Q: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6', T: '7' };
const toDigits = (s: string) => s.replace(/[ODQILZSBGT]/g, (c) => DIGIT_LOOKALIKE[c]!);

const compact = (s: string) =>
  s
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/[^A-Z0-9]/g, '');

/**
 * Türkiye plakası: il kodu (01–81) + 1–3 harf + 2–4 rakam. Ör. "34 ABC 123", "06 A 1234".
 * Satırın başında ya da sonunda başka metin olabilir; ardışık kelime grupları da denenir.
 */
export function looksLikePlate(text: string): boolean {
  const words = text.split(/[\s|·•,;:]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j <= Math.min(words.length, i + 4); j++) {
      if (isPlateToken(compact(words.slice(i, j).join('')))) return true;
    }
  }
  return false;
}

function isPlateToken(raw: string) {
  const s = raw.startsWith('TR') && raw.length > 7 ? raw.slice(2) : raw;
  const m = /^([0-9ODQILZSBGT]{2})([A-Z]{1,3})([0-9ODQILZSBGT]{2,4})$/.exec(s);
  if (!m) return false;
  const province = Number(toDigits(m[1]!));
  if (!(province >= 1 && province <= 81)) return false;
  const serial = toDigits(m[3]!);
  // Rakam bölümü gerçekten en az bir rakam içermeli; "34ABCDE" gibi bir kelimeyi plaka saymayalım.
  return /^\d+$/.test(serial) && /\d/.test(m[3]!);
}

/** Telefon, T.C. kimlik no, IBAN gibi uzun numaralar: ayraçlarla birlikte en az 10 rakam. */
export function looksLikeLongNumber(text: string): boolean {
  const runs = text.match(/[+(]?\d[\d\s().\-/]{8,}\d/g) ?? [];
  return runs.some((r) => r.replace(/\D/g, '').length >= 10);
}

let counter = 0;
const nextId = (kind: MaskKind) => `${kind}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Yüzler alından çeneye kadar geniş tutulur (tespit kutusu saç ve kulakları kapsamaz).
 * Plaka ve numaralar bütün satırıyla maskelenir; fazla maskelemek eksik maskelemekten iyidir.
 */
export function regionsFromDetection(d: DetectionResult): MaskRegion[] {
  const regions: MaskRegion[] = [];
  for (const face of d.faces) {
    const box = expandBox(face, 0.25, 0.45, 0.25, 0.25);
    if (isValidBox(box)) regions.push({ id: nextId('face'), kind: 'face', box });
  }
  for (const line of d.texts) {
    const readings = [line.text, ...(line.candidates ?? [])];
    const kind: MaskKind | null = readings.some(looksLikePlate)
      ? 'plate'
      : readings.some(looksLikeLongNumber)
        ? 'number'
        : null;
    if (!kind) continue;
    const box = expandBox(line.box, 0.12, 0.35);
    if (isValidBox(box)) regions.push({ id: nextId(kind), kind, box });
  }
  return regions;
}

/** Elle çizilen dikdörtgen (görüntü koordinatında iki köşe). Çok küçük çizimler parmak dokunuşu sayılıp büyütülür. */
export function manualRegion(ax: number, ay: number, bx: number, by: number, minSize = 0.08): MaskRegion {
  let x0 = clamp01(Math.min(ax, bx));
  let y0 = clamp01(Math.min(ay, by));
  let x1 = clamp01(Math.max(ax, bx));
  let y1 = clamp01(Math.max(ay, by));
  if (x1 - x0 < minSize) {
    const cx = (x0 + x1) / 2;
    x0 = clamp01(cx - minSize / 2);
    x1 = clamp01(x0 + minSize);
    x0 = x1 - minSize;
  }
  if (y1 - y0 < minSize) {
    const cy = (y0 + y1) / 2;
    y0 = clamp01(cy - minSize / 2);
    y1 = clamp01(y0 + minSize);
    y0 = y1 - minSize;
  }
  return { id: nextId('manual'), kind: 'manual', box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } };
}

export function countByKind(regions: MaskRegion[]) {
  const c = { face: 0, plate: 0, number: 0, manual: 0 };
  for (const r of regions) c[r.kind]++;
  return c;
}

/** Uzun kenarı `maxEdge`'i aşmayacak boyut; küçük görüntü büyütülmez (F-01). */
export function fitWithin(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}
