# Hoodwell · mobil

Mahalle sakinlerinin sorunları haritadan bildirdiği, yetkililerin yanıtlayıp kapattığı, su/elektrik
kesintilerinin ilgili mahalleye gösterildiği çapraz platform uygulama (iOS + Android).

## Teknoloji

| Katman | Seçim |
| --- | --- |
| Uygulama | Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router (native tabs, form sheet) |
| Arayüz | Reanimated 4 · Liquid Glass (`expo-glass-effect`, iOS 26) · SF Symbols / Material Symbols · Bricolage Grotesque + Geist |
| Harita | Mapbox Standard (`@rnmapbox/maps`) · 3B bina, gün ışığına göre ışık · ısı haritası · canlı kesinti bölgeleri |
| Arka uç | Supabase · Postgres + PostGIS · RLS · Realtime |
| Hava durumu | Open-Meteo (anahtarsız, gerçek servis) |

Mahalle sınırları OpenStreetMap'ten alınmıştır (© OpenStreetMap katkıcıları).

## Kurulum

```bash
npm install
cp .env.example .env   # EXPO_PUBLIC_MAPBOX_TOKEN zorunlu
npx expo run:ios       # ya da: npx expo run:android
```

Mapbox native kod içerdiği için uygulama **Expo Go'da açılmaz**; `expo run:*` ya da EAS development build kullanın.

Supabase değişkenleri boşsa uygulama **cihaz içi demo arka ucu** ile çalışır: aynı yetki kuralları,
kalıcı veri, internet olmadan prova. Profil → “Demo verisini sıfırla” ile başa dönülür.

## Supabase

Ortak demo projesinin bilgileri ekip içinde paylaşılır.

Yeni bir projeye kurmak için SQL Editor'de sırayla çalıştırın:

1. `supabase/migrations/0001_init.sql` — tablolar, tetikleyiciler, RLS
2. `supabase/migrations/0002_neighbourhoods.sql` — mahalle sınırları
3. `supabase/migrations/0003_private_helpers.sql` — yardımcı fonksiyonları API dışına taşır
4. `supabase/migrations/0004_security_hardening.sql` — güvenlik denetimi düzeltmeleri
5. `supabase/seed.sql` — demo hesapları, roller, örnek bildirim ve kesintiler

`supabase/seed.sql` demo verisini **baştan kurar** (problem ve kesintileri siler); prova sonrası sıfırlamak için de
aynı dosya çalıştırılır. Demo verisi değişirse `npm run seed:sql` ile yeniden üretin. Service role anahtarı gerekmez.

Yetki kuralları veritabanında uygulanır, yalnızca buton gizlemeye dayanmaz:

- `problems` tablosu doğrudan güncellenemez; durum yalnızca `update_problem_status()` ile ve
  o mahallede `problem_manager` rolü olan hesapça değiştirilir (Açık → İncelemede → Çözüldü).
- Kesinti ekleme/güncelleme RLS ile `outage_manager` rolü ve mahalle kapsamına bağlıdır.
- Sakin yalnızca kayıtlı mahallesinin kesintilerini okuyabilir.
- `staff_roles` tablosuna istemciden yazma politikası yoktur; kimse kendine rol atayamaz.
- Problem mahallesi istemciden alınmaz, konumdan PostGIS ile hesaplanır.
- Profili olmayan hesaplar (ör. dışarıdan kayıt olanlar) hiçbir veriyi okuyamaz ve yazamaz.
- Bildirimi kimin yaptığı (`created_by`) API'den hiçbir kullanıcıya dönmez; uygulama yalnızca
  "senin bildirimin" bilgisini `my_problem_ids()` ile alır. Realtime da bu sütunu taşımaz.
- Kişi başı saatte en fazla 10 bildirim.
- Oturum anahtarları cihazda Keychain/Keystore'da (expo-secure-store) saklanır.
- Bilinmeyen sunucu hataları kullanıcıya ham haliyle gösterilmez.

### Canlıya çıkmadan önce

- Supabase → Authentication → Sign In / Providers: **“Allow new users to sign up” kapatılmalı.**
  Hesaplar yönetici tarafından açılır. (Kapatılmasa da profilsiz hesaplar veri göremez.)
- Mapbox token'ı yalnızca gerekli kapsamlarla yeniden oluşturulmalı; bu token sohbet geçmişinde paylaşıldı.
- `EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS=0` yapılmalı ve demo şifresi değiştirilmeli.

## Demo hesapları

Şifre: `hoodwell-demo`

| E-posta | Rol |
| --- | --- |
| sakin@hoodwell.test | Mahalle sakini · İstinye |
| sorun@hoodwell.test | Yalnızca problem yönetimi |
| kesinti@hoodwell.test | Yalnızca kesinti yönetimi (İstinye, Emirgan) |
| emirgan@hoodwell.test | Mahalle sakini · Emirgan (bölge ayrımını göstermek için) |

## Cuma demo akışı

1. **Sakin** girişi → harita şehirden İstinye'ye süzülür; Muhtar, hava durumu, açık sorun sayısı.
2. Muhtar'a dokun → “Sonraki aşamada aktif olacak” ekranı.
3. **Sorun bildir** → haritayı kaydırıp yeri seç → kategori + açıklama → gönder. İğne haritaya düşer.
4. Çıkış → **sorun@** → Yönetim → kaydı aç → *İncelemeye al* → çözüm yaz → *Çözüldü, kapat*.
5. Çıkış → **sakin@** → aynı kayıtta yanıt ve “Çözüldü”.
6. Çıkış → **kesinti@** → Yönetim → Yeni kesinti (İstinye, su) → yayınla.
7. Çıkış → **sakin@** → üstte kesinti bandı, haritada mahalle sınırı mavi parlar.
   **emirgan@** ile girince İstinye kesintisi görünmez.

Prova sırasında simülatör konumunu İstinye'ye almak için:

```bash
xcrun simctl location booted set 41.1152,29.0538
```

## Komutlar

```bash
npm run typecheck
npx expo-doctor
```
