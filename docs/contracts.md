# Hoodwell · Faz 2 arayüz sözleşmeleri

Sürüm 1 · 1 Aralık 2026 · Hazırlayan: Arda
Dayanak: HW-PM-003 (Faz 2 Karar ve Uygulama Raporu), HW-RES-001 (Teknik Araştırma Raporu)

Bu belge mobil, tasarım ve test çalışmalarının backend ile buluştuğu noktaları tanımlar.
**Bölüm 1–6 canlı veritabanında uygulandı ve test edildi.** Bölüm 7–9 taslaktır; ilgili kişinin onayıyla kesinleşir.

| Bölüm | Durum | Kimi ilgilendiriyor |
| --- | --- | --- |
| 1. Durum akışı ve ikinci onay | Uygulandı | Kaan, Betül, Gizem |
| 2. Roller | Uygulandı | Herkes |
| 3. Veritabanı fonksiyonları (RPC) | Uygulandı | Kaan, Zuhal, Gizem |
| 4. Fotoğraf | Uygulandı (cihazdaki işleme dahil) | Zuhal, Betül |
| 5. Görünürlük süreleri | Uygulandı | Zuhal, Gizem |
| 6. Demo bulguları (HW-BUG-001…006) | Uygulandı | Gizem |
| 7. Push bildirim | İstemci bağlı · cihaz testi için Firebase ve Expo yapılandırması gerekiyor | Kaan, Gizem |
| 8. Muhtar API'si | Sunucu hazır · API anahtarı ve resmî kaynaklar bekleniyor | Kaan, Betül, Dilara |
| 9. Kesinti bölgesi | Uygulandı | Zuhal, Gizem |
| 10. AI sağlayıcı bilgileri | Teyit edildi (KVKK değerlendirmesi Dilara'da) | Dilara |
| 11. Mükerrer kayıt | Uygulandı | Zuhal, Kaan, Gizem |
| 12. Kayıt olma ve kimlik seviyesi | Sunucu hazır · açık kayıt kapalı | Kaan, Dilara |
| 13. Yönetici ve rol yönetimi | Yönetici arayüzü bağlı | Kaan |
| 14. Çevrimdışı gönderim | Yerel doğrulama · sunucuya geçişte migration 0013 | Kaan, Gizem |

Uygulama kodu bu fonksiyonları doğrudan çağırmaz; `src/lib/backend` arayüzünü kullanır
(`backend.submitResolution(...)` gibi). Supabase ve cihaz içi (yerel demo) arka uçları aynı kuralları uygular.

---

## 1. Durum akışı ve ikinci onay

```
Açık ──İncelemeye al──▶ İncelemede ──Onaya gönder──▶ (onay bekliyor) ──Onayla──▶ Çözüldü
  ▲                        │                               │
  └──────Açık'a geri al────┘                               └──Reddet──▶ İncelemede (görevli düzeltip yeniden gönderir)
```

- Görevli kaydı **doğrudan kapatamaz**. `update_problem_status(..., 'resolved')` her zaman reddedilir.
- Açık bir kayıt için onaya gönderim, kaydı otomatik olarak İncelemede durumuna alır.
- Onay bekleyen gönderim varken kayıt Açık'a geri alınamaz ve ikinci bir gönderim yapılamaz.
- **Sakinler onay bekleyen ya da reddedilen gönderimi hiç görmez.** Sakinin gördüğü durum onaya kadar İncelemede kalır.
- Onayda çözüm açıklaması `problems.response` alanına yazılır, geçmişe "Çözüldü" satırı eklenir; fotoğraf varsa yayımlanır.
- Ret gerekçesi zorunludur (en az 5 karakter). Her gönderim, ret ve onay ayrı satır olarak saklanır; hiçbiri silinmez.
- Değerlendirme yetkisi (bölüm 3.1): kontrol yetkilisi rolü gerekir; **bildirimi açan kişi ve çözümü gönderen kişi değerlendiremez.**
  Bu kural veritabanında uygulanır, arayüzdeki kontrol yalnızca kolaylık içindir.

### Çözüm kanıtı (bölüm 2.1)

Her gönderimde çözüm açıklaması (5–600 karakter) ve şunlardan biri zorunlu:
- çözüm fotoğrafı, ya da
- fotoğraf eklenememe gerekçesi (5–300 karakter).

Fotoğraf seçilebilen sorunlarda gerekçenin yeterli olup olmadığına kontrol yetkilisi karar verir; yetersizse reddeder.
Cihazdaki fotoğraf hattı hazır olana kadar arayüz yalnızca gerekçe alanını gösterir.

## 2. Roller

| Rol (veritabanı) | Arayüz adı | Yapabildikleri |
| --- | --- | --- |
| `problem_manager` | Problem yönetimi | İncelemeye alma, Açık'a geri alma, çözümü onaya gönderme |
| `problem_reviewer` | Çözüm kontrolü | Onay bekleyen çözümü onaylama ya da reddetme |
| `outage_manager` | Kesinti yönetimi | Kesinti girme, güncelleme, bitirme, hatalı kaydı silme |

Roller mahalle bazındadır (`staff_roles` tablosu) ve yalnızca service role ile atanır.
Bir kişiye aynı mahallede hem yönetim hem kontrol rolü verilebilir; kendi gönderimini yine de onaylayamaz.

Yeni demo hesabı: `kontrol@hoodwell.test` (Deniz Aydın, dört mahallede çözüm kontrolü). Şifre diğerleriyle aynı.

## 3. Veritabanı fonksiyonları (RPC)

Tümü `authenticated` rolüne açıktır ve yetkiyi kendi içinde kontrol eder. Hata mesajları Türkçedir;
`src/lib/backend/supabase.ts` içindeki `DB_MESSAGES` bunları dile bağımsız hata anahtarlarına çevirir.
Yeni bir hata mesajı eklenirse oraya ve `src/lib/i18n` dosyalarına da eklenmelidir.

| Fonksiyon | Kim | Girdi | Dönen | Hata anahtarları |
| --- | --- | --- | --- | --- |
| `update_problem_status` | Problem yöneticisi | `p_problem_id`, `p_status` (`open` / `in_review`), `p_note?` | Problem satırı | `approvalRequired`, `pendingExists`, `invalidTransition`, `resolvedLocked`, `manageForbidden`, `notFound` |
| `submit_resolution` | Problem yöneticisi | `p_problem_id`, `p_note`, `p_photo_path?`, `p_no_photo_reason?` | Gönderim satırı | `noteRequired`, `evidenceRequired`, `photoMissing`, `pendingExists`, `resolvedLocked`, `manageForbidden` |
| `review_resolution` | Kontrol yetkilisi | `p_resolution_id`, `p_approve`, `p_note?` (retle zorunlu) | Gönderim satırı | `reviewForbidden`, `selfReview`, `alreadyReviewed`, `rejectReasonRequired`, `resolutionNotFound` |
| `cancel_problem` | Bildirimi açan kişi | `p_problem_id` | — | `cancelForbidden`, `cancelNotOpen`, `notFound` |
| `attach_problem_photo` | Bildirimi açan kişi | `p_problem_id`, `p_path` | Fotoğraf satırı | `photoForbidden`, `photoLimit`, `photoMissing` |
| `close_outage` | Kesinti yöneticisi | `p_outage_id` | Kesinti satırı | `outageAlreadyClosed`, `outageEditForbidden`, `outageNotFound` |
| `delete_outage` | Kesinti yöneticisi | `p_outage_id` | — | `outageEditForbidden`, `outageNotFound` |
| `split_duplicate` | Problem yöneticisi | `p_problem_id` | Problem satırı | `notGrouped`, `manageForbidden`, `notFound` |

### Yeni tablolar ve alanlar

**`problem_resolutions`**: `id`, `problem_id`, `neighbourhood_id`, `submitted_by`, `submitter_label`, `note`,
`photo_path`, `no_photo_reason`, `status` (`pending` / `approved` / `rejected`), `reviewed_by`, `reviewer_label`,
`review_note`, `created_at`, `reviewed_at`.
Yalnızca ilgili mahallenin problem yöneticisi ve kontrol yetkilisi okuyabilir. Realtime yayınındadır.

**`problem_photos`**: `id`, `problem_id`, `storage_path`, `created_at`. Bildirim başına en fazla 3 fotoğraf.

**`problems`**: `cancelled_at` (iptal edilen kayıt kimseye görünmez), `resolution_photo_path` (onaylanan çözüm fotoğrafı).

**`outages`**: `closed_at` (gerçekleşen bitiş). İstemci artık yalnızca `type`, `neighbourhood_id`, `description`,
`starts_at`, `ends_at` alanlarını güncelleyebilir; kapatma ve silme yalnızca RPC ile yapılır.

**Ekleme yetkisi (0007):** istemci yeni kayıtta yalnızca şu alanları yazabilir. Durum, iptal, kapanış ve grup alanları sunucuda belirlenir.
- `problems`: `created_by`, `neighbourhood_id`, `category`, `description`, `lat`, `lng`
- `outages`: `type`, `neighbourhood_id`, `description`, `starts_at`, `ends_at`, `area`, `created_by`

## 4. Fotoğraf

### Depolama alanları

| Alan | İçerik | Yükleyebilen | Görebilen |
| --- | --- | --- | --- |
| `problem-evidence` | Problem fotoğrafları | Bildirimi açan kişi, kayıt Açık iken | Giriş yapmış tüm kullanıcılar (F-07) |
| `resolution-evidence` | Çözüm fotoğrafları | İlgili mahallenin problem yöneticisi | Onaydan önce yalnızca problem personeli, onaydan sonra tüm kullanıcılar (F-08) |

- İkisi de herkese kapalıdır; erişim 60 dakika geçerli imzalı bağlantıyla yapılır. Hesapsız erişim yoktur.
- Dosya yolu: `{problem_id}/{rastgele}.jpg`. Başka bir bildirimin klasörüne yükleme veritabanında reddedilir.
- Sunucu sınırları: yalnızca `image/jpeg`, en fazla **460.800 bayt (450 KB)**. Dosyalar değiştirilemez ve silinemez.

### Cihazdaki işleme (Zuhal · uygulandı)

Değerler `src/lib/photos.ts` içindeki `PHOTO_RULES` sabitindedir. Hat `src/lib/photo/process.ts` içindedir.

1. Uzun kenar en fazla **1080 px** (F-01), en-boy oranı korunur, küçük fotoğraf büyütülmez. Görüntü decode edilirken
   küçültülür (`ImageManipulator.manipulate(uri, { maxWidth, maxHeight })`); 48 MP bir fotoğraf bile belleğe tam boy alınmaz.
2. Yüz, plaka ve uzun numaralar (telefon, T.C. kimlik no) **cihazda** tespit edilir: iOS'ta Apple Vision, Android'de Google ML Kit
   (yerel modül `modules/privacy-detector`). Plaka, metin tanımadan sonra Türkiye plaka biçimiyle (il kodu 01–81 + harf + rakam) ayıklanır.
3. Bölgeler önce birkaç hücreye indirilip pikselleştirilir, sonra bulanıklaştırılır (geri döndürülemez). Kullanıcı son görüntüyü
   görür, kaçan alanları parmakla çizerek maskeler; otomatik maskeler kaldırılamaz (F-03, F-04).
4. JPEG kalite 0.75; 450 KB'ı aşarsa kalite 10'ar düşürülür, gerekirse boyut %85 / %70'e indirilir (F-02).
5. Kodlayıcı EXIF yazmaz; dosya yazılmadan önce EXIF / XMP / IPTC bölümü olmadığı ayrıca denetlenir (`src/lib/photo/jpeg.ts`).
6. Herhangi bir adım başarısızsa hiçbir şey yüklenmez; kullanıcıya "Tekrar dene" ve "Başka fotoğraf" sunulur (F-05).
   Tespit modülü olmayan eski bir sürümde fotoğraf eklenemez (`photoDetectorMissing`).
7. **Maskelenmemiş görüntü backend katmanına hiçbir zaman verilmez.** Ara dosya uygulamanın önbellek klasöründe kalır ve iş bitince silinir;
   seçicinin önbelleğe kopyaladığı orijinal de silinir.

İşlenen görüntü `{ uri }` olarak (`ProcessedImage` tipi) şu fonksiyonlara verilir:

```ts
await backend.addProblemPhoto(problemId, { uri });            // bildirim oluşturulduktan sonra
await backend.submitResolution({ problemId, note, photo: { uri }, noPhotoReason: null });
const photos = await backend.listProblemPhotos(problemId);     // [{ id, path, url, createdAt }]
const url = await backend.resolutionPhotoUrl(path);            // onaylı ya da yetkili olunan çözüm fotoğrafı
```

Fotoğrafsız bildirim her zaman mümkündür (F-06).

## 5. Görünürlük süreleri (bölüm 3.2)

Kurallar `src/lib/visibility.ts` içindedir. Listeden ya da haritadan kaldırmak silmek değildir.

| Kayıt | Süre başlangıcı | 24 saat sonra |
| --- | --- | --- |
| Çözülmüş problem | İkinci yetkilinin onay zamanı (`resolved_at`) | Haritadan kalkar; yetkili panelinde ve kişinin kendi bildirimlerinde kalır |
| Biten kesinti | Gerçekleşen bitiş (`closed_at`), yoksa planlanan bitiş (`ends_at`) | Mahalle listesinden kalkar; yetkili panelinde kalır |

## 6. Demo bulguları

| Bulgu | Çözüm |
| --- | --- |
| HW-BUG-001 | Kesinti saatleri güncellenebilir, geçersiz aralık veritabanında reddedilir; istemci yalnızca izinli alanları değiştirebilir |
| HW-BUG-002 | `close_outage` (bitir) ve `delete_outage` (hatalı kaydı sil); arayüz ikisinde de onay ister |
| HW-BUG-003 | İncelemedeki kayıt Açık'a geri alınabilir; doğrudan Çözüldü yapılamaz |
| HW-BUG-004 | Çözüldü yalnızca ikinci onayla; onaydan 24 saat sonra haritadan kalkar |
| HW-BUG-005 | Biten kesinti bitişten 24 saat sonra mahalle listesinden kalkar |
| HW-BUG-006 | `cancel_problem`: yalnızca sahibi, yalnızca Açık durumda, onayla |

**Gizem için:** `supabase/tests/0006_acceptance.sql` yetki ve akış kurallarını 40 senaryoda,
`supabase/tests/0007_acceptance.sql` kesinti bölgesi ve mükerrer kayıt kurallarını 20 senaryoda,
0008 (hız sınırı ve rol yönetimi, 9), 0009 (push kuyruğu, 14) ve 0010 (Muhtar kaynakları, 8) kalanları doğrular.
Supabase SQL Editor'de çalıştırın; sonuçlar "TEST RESULTS" hatası içinde döner ve **hiçbir veri kalıcı olarak değişmez**
(test sonunda bilerek hata fırlatarak her şeyi geri alır). Hiçbir satırda `FAIL` geçmemeli; "expect" yazan satırlarda değer parantez içindekiyle aynı olmalı.

---

## 7. Push bildirim (sunucu uygulandı · migration 0009)

**Tablo `user_push_tokens`**

| Alan | Tip | Not |
| --- | --- | --- |
| `id` | uuid | |
| `user_id` | uuid | `auth.users` |
| `token` | text, tekil | Expo push token (`ExponentPushToken[...]`) |
| `platform` | `ios` / `android` | |
| `locale` | `tr` / `en` | Bildirim metninin dili |
| `created_at`, `last_seen_at` | timestamptz | 60 gün görülmeyen token silinir |

Uygulama profildeki açıklamadan sonra cihaz iznini ister ve `backend.registerPushToken(token, platform, locale)` ile kaydeder.
Çıkışta `backend.unregisterPushToken(token)` çağırır. Android için uygulama bir Expo projesine bağlanmalı. Firebase dosyası
`GOOGLE_SERVICES_JSON` ile sağlanmalı ve FCM v1 gönderim kimlik bilgileri Expo projesinde tanımlanmalı.

**Ne zaman kime gider**

| Olay | Alıcı | `data` |
| --- | --- | --- |
| Kesinti yayımlandı | Kayıt adresi o mahallede olan sakinler (giren yetkili hariç) | `{ type: 'outage', id }` |
| Bildirimin durumu değişti (İncelemede, Çözüldü) | Bildirimi açan kişi | `{ type: 'problem', id }` |
| Çözüm onaya gönderildi | O mahallenin kontrol yetkilileri | `{ type: 'resolution', problemId }` |
| Çözüm reddedildi | Gönderen problem yöneticisi | `{ type: 'resolution', problemId }` |

Bildirime dokunulunca `data.type`'a göre `/outage/{id}` ya da `/problem/{id}` açılır.
Bildirim içinde kişisel veri ve açıklama metni yer almaz; yalnızca olay türü ve mahalle adı.

**Nasıl gönderilir:** olaylar veritabanındaki tetikleyicilerle bir kuyruğa yazılır; `pg_cron` her dakika kuyruğu
`pg_net` ile Expo Push API'ye gönderir (en fazla 100 ileti/istek). Gizli anahtar gerekmez. Expo'nun "DeviceNotRegistered"
dediği token'lar bir sonraki turda silinir. Gerçek cihazda bildirim gelmesi için uygulamanın EAS ile push izinleri
yapılandırılmış bir sürümü gerekir (simülatör push almaz). Kesintinin *başladığı* anda ayrı bildirim henüz yok.

## 8. Muhtar API'si (sunucu uygulandı · migration 0010, Edge Function `muhtar`)

Uygulama `backend.askMuhtar(question, locale)` çağırır; arka planda `POST /functions/v1/muhtar` (kullanıcının oturumuyla).

```jsonc
// İstek
{ "question": "Bildirimimi nasıl iptal ederim?", "locale": "tr" }

// Yanıt
{
  "status": "answered",   // answered | out_of_scope | no_source | needs_muhtar | blocked | unavailable
  "answer": "Ayrıntı ekranındaki ...",
  "sources": [{ "title": "Bildirim nasıl iptal edilir", "institution": "Hoodwell", "url": null, "checkedAt": "2026-12-03" }],
  "inquiryId": null       // needs_muhtar ise muhtara iletilen talebin kimliği
}
```

- **Akış:** kişisel kayıt sorusu mu → kişisel veriler maskelenir (T.C. kimlik no, telefon, e-posta, IBAN, kapı/daire no) →
  onaylı kaynaklarda Türkçe tam metin araması → Claude Haiku 5.5 yalnızca bulunan kaynaklarla yanıtlar → kayıt.
- Maskeleme güvenle yapılamazsa `blocked` döner ve hiçbir şey dışarı gönderilmez. Kişi başı saatte 20 soru sınırı vardır.
- Model yalnızca o soruda verilen kaynaklara atıf yapabilir; atıfsız "yanıt" `no_source` sayılır.
- Sohbet geçmişi, fotoğraf ve konum gönderilmez; kayıtlarda (`muhtar_questions`) yalnızca maskelenmiş soru tutulur.
- `needs_muhtar` yanıtında talep `muhtar_inquiries` tablosuna yazılır (muhtarın göreceği ekran henüz yok).
- Her yanıtın altında karar notundaki yasal uyarı gösterilmeli (Betül ve Kaan).
- **Çalışması için iki şey gerekiyor:**
  1. Supabase → Edge Functions → Secrets → `ANTHROPIC_API_KEY`. Yoksa her soru `unavailable` döner.
  2. Resmî kaynaklar: şu an yalnızca Hoodwell'in kullanımıyla ilgili 7 kaynak var. NVİ, e-Devlet ve belediye konuları
     (HW-PM-003 bölüm 4.2'deki 10–15 konu) `muhtar_sources` tablosuna kaynak bağlantısı ve kontrol tarihiyle eklenmeli.
     Resmî sayfalar giriş istediği ya da hata verdiği için otomatik çekilemedi; metinler elle hazırlanmalı.

## 9. Kesinti bölgesi (uygulandı · migration 0007)

`outages.area geometry(MultiPolygon, 4326)`. Boşsa kesinti mahallenin tamamını kapsar; doluysa harita yalnızca bu alanı vurgular.

| Yön | Biçim |
| --- | --- |
| Okuma (`select ... area`) | GeoJSON `MultiPolygon` nesnesi (`crs` alanı da gelir, istemci yok sayar) |
| Yazma (`insert` / `update`) | EWKT metni: `SRID=4326;MULTIPOLYGON(((lng lat, ...)))`. `null` = mahallenin tamamı |
| Hata | Geçersiz ya da mahalle sınırı dışındaki alan: mesajda "Kesinti bölgesi" geçer, istemci `outageAreaOutside` gösterir |

- Sütun tipi taslaktaki gibi `geography` değil `geometry`: PostGIS 3'te PostgREST geometry'yi GeoJSON olarak döndürür,
  geography'yi ise WKB (hex metin) olarak. Bu yüzden istemcide değişiklik gerekmedi.
- Sınır kontrolü sunucuda `ST_CoveredBy` ile yapılır; köşeler sınır içinde olsa bile kenarı sınırı kesen alan reddedilir.
- `area` istemcinin ekleyip güncelleyebildiği sütunlardandır (bölüm 3). Çizim aracı yalnızca kesinti yöneticisine açıktır.
- Haritada her kesinti ayrı şekil olarak çizilir; aynı yerde birden fazla kesinti varsa tek etikette birlikte gösterilir.

## 10. AI sağlayıcı bilgileri (HW-PM-003 tablo 6.2 için)

| Alan | Değer |
| --- | --- |
| Sağlayıcı ve model | Anthropic, Claude Haiku 5.5 (`claude-haiku-5-5`). Karşılaştırma için Claude Sonnet 5.5 ile küçük bir değerlendirme yapılacak |
| Maliyet | 1M girdi token 0,10 $, 1M çıktı token 0,50 $. Soru başına yaklaşık 0,0005 $, 10.000 soruda yaklaşık 5 $ |
| Entegrasyon | Supabase Edge Function üzerinden Anthropic'in resmi SDK'sı. API anahtarı yalnızca Edge Function gizli değişkeninde tutulur; uygulamaya ve repoya girmez |
| İşleme ülkesi | Türkiye dışında. Diğer sağlayıcılar için de aynı; yurt dışına aktarım kapsamında değerlendirilmeli |
| Saklama | API girdileri ve çıktıları 30 gün içinde silinir. İstisnalar: kullanım politikası ihlali olarak işaretlenen içerik (2 yıla kadar), yasal zorunluluk, ayrıca anlaşılan durumlar. Sıfır saklama (ZDR) satış ekibiyle anlaşmayla mümkün [1] |
| Eğitimde kullanım | Ticari API verisi varsayılan olarak model eğitiminde kullanılmaz; ticari şartlar da bunu yasaklar. Yalnızca açıkça geri bildirim gönderilirse kullanılabilir [2][3] |
| Sözleşme ve aktarım | Türkiye'deki müşteri için sözleşme tarafı Anthropic, PBC (ABD). Veri İşleme Eki (DPA) ticari şartların parçasıdır ve AB Standart Sözleşme Maddelerini içerir [3][4]. İşleme ülkeleri sayfalarda belirtilmemiş; alt işleyen listesi [5] |
| Bizim tarafımızda | Sohbet kayıtları kendi veritabanımızda tutulur, silme talepleri bizim tarafımızda karşılanır. Kişisel veriler gönderilmeden önce maskelenir |

**Dilara için not:** DPA'daki AB Standart Sözleşme Maddeleri KVKK'nın kendi yurt dışı aktarım şartlarını tek başına karşılamayabilir
(KVKK'nın standart sözleşmesi ve Kurum'a bildirim). Bu değerlendirme hukuki tarafta yapılmalı.

Kaynaklar (3 Aralık 2026'da okundu):
[1] https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
[2] https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training
[3] https://www.anthropic.com/legal/commercial-terms
[4] https://www.anthropic.com/legal/data-processing-addendum
[5] https://www.anthropic.com/subprocessors

Değerlendirilip elenenler: DeepSeek (gizlilik politikasına göre veriler Çin'de işleniyor ve kullanıcı verisiyle model eğitiliyor),
Gemini'nin ücretsiz katmanı (gönderilen içerik Google ürünlerini geliştirmek için kullanılıyor).

## 11. Mükerrer kayıt (uygulandı · migration 0007)

Harita, aynı sorun için gelen bildirimleri tek iğnede ve "X kişi bildirdi" bilgisiyle gösterir (TR-02).

| Alan | Tip | Anlam |
| --- | --- | --- |
| `problems.duplicate_of` | uuid, boş olabilir | Grubun başındaki (ilk) bildirim. Grubun başı ve tekil kayıtlar için `null` |

**Kural (HW-RES-001 TR-02, RSK-04):** yeni bildirim, 35 metre ve 72 saat içindeki açık bir grup başıyla karşılaştırılır:

```
benzerlik = 0,45 · konum + 0,30 · metin + 0,25 · kategori      eşik: 0,78
konum  = 1 − (mesafe / 35 m)²        (aynı noktada 1, 35 metrede 0)
metin  = ortak sözcük / kısa metindeki sözcük   (Türkçe küçük harf, 3 harften kısalar ve dolgu sözcükleri atılır, ilk 5 harf)
kategori = aynıysa 1, değilse 0
```

- Kural temkinlidir: aynı kategoride bile metin benzemiyorsa birleştirmez; farklı kategoriler hiç birleşmez (en fazla 0,75).
- Metin benzerliği, embedding tabanlı benzerlik eklenene kadar sözcük örtüşmesiyle hesaplanır.
- Sunucu (`private.duplicate_score`, ekleme tetikleyicisi) ve istemci (`src/lib/duplicates.ts`) aynı formülü kullanır;
  `npm test` ve `supabase/tests/0007_acceptance.sql` aynı örnek puanları doğrular. Biri değişirse ikisi birlikte değişmeli.
- Yeni kayıt, kuralı sağlayan **en eski** grup başına bağlanır. Çözülmüş ya da iptal edilmiş kayıt grup başı olamaz.
- **Ayırma:** problem yöneticisi `split_duplicate` ile kaydı gruptan çıkarır; kayıt bir daha otomatik gruplanmaz.
  Arayüzde grubun üyesi olan kayıtta "Bu bildirimi gruptan ayır" bağlantısı olarak görünür.
- **İptal:** grubun başı iptal edilirse en eski üye başa geçer, diğer üyeler ona bağlanır.
- **Onay:** grubun başının çözümü onaylanınca henüz çözülmemiş üyeler de aynı açıklama ve fotoğrafla "Çözüldü" olur ve
  geçmişlerine kayıt düşer. Üyenin onay bekleyen kendi gönderimi varsa reddedilmiş sayılır.
- Sayı kimlerin bildirdiğini açığa çıkarmaz; istemciye yalnızca grup bilgisi gelir.

## 12. Kayıt olma ve kimlik seviyesi (sunucu uygulandı · migration 0011)

- `backend.signUp({ email, password, fullName, neighbourhoodId })` temel seviyede hesap açar; profil sunucuda bu ad ve
  mahalleyle oluşturulur. E-posta doğrulaması açıksa `null` döner.
- `profiles.identity_tier`: `basic` (e-posta ile kayıt) ya da `verified` (e-Devlet). `Profile.identityTier` olarak gelir.
- **Açık kayıt şu an kapalı** (güvenlik için Supabase panelinden kapatılmıştı). Açılana kadar `signUp` `signupDisabled` döner.
  Açmak Arda'nın kararı: Authentication → Sign In / Providers → "Allow new users to sign up".
- **e-Devlet doğrulaması yok:** e-Devlet Kapısı entegrasyonu kurum başvurusu ve anlaşma gerektirir; alan hazır, bağlantı Dilara'nın
  fizibilitesinden sonra yapılabilir. Doğrulanmış seviyeye bağlı bir özellik de henüz yok.

## 13. Yönetici ve rol yönetimi (uygulandı · migration 0008)

- Yöneticiler `private.admins` tablosundadır; yalnızca SQL ile eklenir: `insert into private.admins (user_id) values ('<uuid>');`
- `admin_list_staff()` tüm rol atamalarını, `admin_set_staff_role(p_email, p_role, p_neighbourhood, p_grant)` rol verip almayı sağlar.
  Her değişiklik `private.staff_role_audit` tablosuna yazılır. Yönetici olmayan için `adminRequired` hatası.
- Yöneticiler Profil altındaki Yetkili rolleri ekranından atamaları listeleyebilir, verebilir ve kaldırabilir.
- Bir kişi 100 metre içinde saatte en fazla 5 bildirim yapabilir (`areaRateLimited`), kişi başı saatte 10 sınırı da sürer.

## 14. Çevrimdışı gönderim (TR-07 · migration 0013)

Uygulama yeni sorun bildirimlerini ve Açık ile İncelemede arasındaki durum değişikliklerini hesap bazında cihazda saklar. Bağlantı gelince bekleyen işlemleri sırayla gönderir. Reddedilen arka plan işlemleri kullanıcının görebileceği şekilde kuyrukta tutulur.

- `sync_problem_change(p_user_id, p_operation_id, p_change)` aynı hesap ve işlem kimliğiyle tekrar çağrıldığında yeni bir kayıt veya geçmiş satırı oluşturmaz. Sunucu oturumu, bildirim ekleme kurallarını ve mevcut yetkili rolünü doğrular.
- Yeni bildirimde `p_change` alanları `kind: create`, `category`, `description`, `lat` ve `lng` değerleridir. Durum değişikliğinde `kind: status`, `problemId`, `status` ve `note` kullanılır.
- Cihaz fotoğraf kuyruğuna eklenmiş maskeli kopyaları kaydeder. Fotoğraf gönderiminde aynı işlem kimliğiyle aynı depolama yolu kullanılır.
- Supabase ile çalışan mobil paketten önce `0013_problem_sync.sql` uygulanmalı. Demo arka ucu cihaz içinde çalışabilir. Sunucu kabul senaryoları `supabase/tests/0013_acceptance.sql` dosyasındadır.
