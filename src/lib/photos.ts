// Fotoğraf kuralları (HW-PM-003 F-01…F-07). Sunucu sınırları supabase/migrations/0006 ile aynıdır;
// cihazdaki işleme bu değerleri kullanmalı ki sunucu dosyayı reddetmesin.
export const PHOTO_RULES = {
  /** Uzun kenar en fazla; en-boy oranı korunur, küçük fotoğraf büyütülmez. */
  maxEdge: 1080,
  /** Başlangıç JPEG kalitesi; çıktı sınırı aşılırsa daha düşük kaliteyle yeniden sıkıştırılır. */
  jpegQuality: 0.75,
  /** Depolama alanının kabul ettiği en büyük dosya (450 KB). */
  maxBytes: 460_800,
  maxPerProblem: 3,
  /** İmzalı bağlantıların geçerlilik süresi. */
  signedUrlSeconds: 3600,
} as const;
