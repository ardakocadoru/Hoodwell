# Hoodwell tasarım dili (web)

Canlı demo sayfası (`site/`) için kararlar. Renkler ve yazı tipleri uygulamanın kendisinden gelir
(`src/lib/theme.ts`); web sayfası uygulamayla aynı ürün gibi görünmelidir.

Karşılaştırılan siteler: linear.app (ürün arayüzünün sahnenin merkezinde olması, sakin başlık ağırlığı,
tek ve düzenli açılış hareketi) ve citymapper.com (şehir ürününün kendi haritası ve dili). UXKIN kütüphanesi bağlı
değildi; yön bu iki siteye ve uygulamanın mevcut tasarımına dayanır.

## Yön

Sayfa bir pazarlama sayfası değil, ürünün kendisini gösterir: gerçek mahalle sınırları, gerçek bildirimler
ve tarayıcıda açılan gerçek uygulama. Süsleme yok; hareket yalnızca ürünün yaptığı şeyi anlatır
(iğne düşer, durum Açık'tan Çözüldü'ye geçer, muhtar yanıt yazar, kesinti bölgesi çizilir).

## Renk

| Ad | Değer | Rol |
| --- | --- | --- |
| `--night` | `#0E0F12` | Harita sahnesi, koyu bölümler (uygulamanın gece haritası) |
| `--night-2` | `#16181D` | Koyu yüzeyler, koyu kartlar |
| `--paper` | `#F5F4F1` | Açık bölümlerin zemini (uygulamanın açık ekranları) |
| `--card` | `#FFFFFF` | Kartlar |
| `--ink` | `#141412` | Açık zeminde metin |
| `--ink-soft` | `#4A4741` | İkincil metin |
| `--ink-muted` | `#8A867E` | Üçüncül metin, notlar |
| `--line` | `#E4E1DA` | Ayırıcılar, kart kenarları |
| `--brand` | `#EE5A24` | Yalnızca birincil düğme ve Hoodwell işareti |
| `--open` | `#E5352B` | Durum: Açık |
| `--review` | `#E89B0C` | Durum: İncelemede |
| `--resolved` | `#1E9E5A` | Durum: Çözüldü |
| `--water` | `#2D7FF9` | Kesinti: su |
| `--neighbour` | `#4F5BD5` | Sakinin kendi mesaj balonu |

Durum renkleri yalnızca durum anlatır, süs olarak kullanılmaz. Koyu zeminde metin `rgba(255,255,255,.92)`,
ikincil `.64`; ikisi de 4.5:1 kontrastın üstündedir.

## Yazı

- Bricolage Grotesque: başlıklar. Büyük başlık 600 ağırlıkta, sıkı aralık (`-0.035em`); 800 yalnızca kelime işareti.
- Geist: gövde ve arayüz metni, 400/500/600.
- Ölçek (px): 13 · 15 · 17 · 20 · 28 · 40 · 56 · clamp(48–96). Gövde 17px, satır 1.55, satır uzunluğu en çok 68 karakter.
- Büyük harf etiket ve başlık üstü küçük etiket kullanılmaz.

## Boşluk

8 tabanlı ölçek: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 144. İçerik genişliği 1200px, kenar boşluğu
`clamp(20px, 5vw, 72px)`. Bölümler arası 144px (masaüstü), 96px (telefon).

## Biçim ve derinlik

- Köşe: 10 (küçük denetimler) · 16 (kart içi) · 22 (kart, uygulamayla aynı) · 999 (hap, düğme).
- Gölge: tek gölge `0 24px 60px -30px rgba(14,15,18,.35)` yalnızca öne çıkan nesnede (telefon, sohbet).
  Kartlar gölge yerine 1px `--line` kenar kullanır.

## Bileşenler

- Birincil düğme: `--brand` zemin, beyaz metin, 52px yükseklik, hap. Üzerine gelince bir ton açılır, basınca %97 ölçek.
- İkincil düğme: koyu zeminde beyaz kenarlı hap, açık zeminde `--ink` kenarlı hap.
- Bağlantı: altı çizili, alt çizgi rengi `--line`, üzerine gelince metin rengi.
- Odak: tüm etkileşimli öğelerde 3px `--brand` çerçeve, 3px boşluk.
- Durum hapı: uygulamadaki gibi nokta + metin, renkli yazı, açık tonlu zemin.
- Bildirim kartı: uygulamadaki kartın aynısı (kategori kutusu, başlık, durum hapı, açıklama).

## Görsel ve ikon

- Harita: mahalle sınırları OpenStreetMap verisinden (`supabase/migrations/0002_neighbourhoods.sql`),
  iğneler seed verisindeki gerçek koordinatlardan; SVG olarak çizilir.
- Uygulama görüntüsü: simülatörden alınmış ekran görüntüsü; telefon çerçevesi CSS ile. Canlı uygulama Appetize'dan gelir.
- İkonlar: uygulamadaki kategori ikonlarıyla aynı çizgide, 24px ızgarada dolu SVG. Emoji kullanılmaz.

## Hareket

- Süre 240–700ms, eğri `cubic-bezier(.2,.7,.2,1)`. Kaydırmaya bağlı hareketler IntersectionObserver ile bir kez oynar.
- Her hareketin bir anlamı vardır (durum değişir, yanıt gelir, bölge çizilir). Bölümlerin topluca aşağıdan
  belirmesi gibi süs hareketleri yoktur.
- `prefers-reduced-motion` açıksa tüm hareket son hâlinde durur.
