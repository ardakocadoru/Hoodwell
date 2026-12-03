// Muhtar asistanına gönderilmeden önce sorudaki kişisel verileri maskeler (HW-PM-003 bölüm 4.2).
// Deno (Edge Function) ve Node (npm test) ikisinde de çalışır; dışa bağımlılığı yoktur.

export type MaskResult = {
  text: string;
  /** Maskelenen parça sayısı. */
  masked: number;
  /** Güvenle temizlenemeyen içerik kaldı mı (tanınmayan uzun numara gibi). Varsa soru gönderilmez. */
  unsafe: boolean;
};

const RULES: [RegExp, string][] = [
  // IBAN önce: içinde 11 haneli parçalar da var.
  [/\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, '[IBAN]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[E-POSTA]'],
  // Cep ve sabit telefon: +90 / 0 ile ya da yalnız 10 hane, boşluk, tire, parantez ayraçlı.
  [/(?:\+?90[\s-]?)?\(?0?[2-5]\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/g, '[TELEFON]'],
  // T.C. kimlik numarası: 0 ile başlamayan 11 hane.
  [/(?<!\d)[1-9]\d{10}(?!\d)/g, '[TC_KIMLIK]'],
  // Tam adresi belirleyen kapı ve daire numarası ("No: 12", "No 12/3", "Daire 4", "D: 4").
  [/(?<![\p{L}])(?:no|numara|kapı no|daire|d)\s*[:.]?\s*\d+[a-zA-Z]?(?:\s*\/\s*\d+)?/giu, '[ADRES]'],
];

export function maskPersonalData(input: string): MaskResult {
  let text = input;
  let masked = 0;
  for (const [pattern, token] of RULES) {
    text = text.replace(pattern, () => {
      masked++;
      return token;
    });
  }
  // Tanınmayan 7 haneden uzun numara kaldıysa güvenle temizlenememiş sayılır.
  const unsafe = /\d[\d\s-]{5,}\d/.test(text.replace(/\[[A-Z_-]+\]/g, ''));
  return { text, masked, unsafe };
}

/**
 * Kişisel kayıt sorgusu mu (trafik cezası, borç, sağlık, adli sicil). Bunlar kapsam dışıdır ve
 * yapay zekâya hiç gönderilmeden reddedilir (HW-PM-003 bölüm 4.1). Genel bilgi soruları ("adres bildirmezsem ceza var mı")
 * bu kalıplara takılmaz; kapsam kararı yine modelde de verilir.
 */
const PERSONAL_RECORD =
  /(?<![\p{L}])(trafik cezam|cezalarım|cezam var mı|borcum|borçlarım|vergi borcum|sgk (?:kaydım|borcum)|e-?nabız|tahlil sonuç|reçetem|adli sicil kaydım|sabıka kaydım)/iu;

export function isPersonalRecordQuestion(question: string): boolean {
  return PERSONAL_RECORD.test(question);
}
