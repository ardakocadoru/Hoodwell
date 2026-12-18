# Hoodwell

Mahalle sakinlerinin sokaktaki sorunları haritadan bildirdiği, yetkililerin bu bildirimleri yanıtlayıp kapattığı ve
su/elektrik kesintilerinin yalnızca etkilenen mahalleye gösterildiği mobil uygulama. iOS ve Android için tek kod tabanı; aynı kodun web derlemesi canlı demo sayfasında çalışır.

**Canlı demo: https://hoodwell.netlify.app**

Kurulum, hesap ya da süre sınırı yoktur. Sayfadaki **Uygulamayı başlat** düğmesi uygulamayı sayfadaki telefon
çerçevesinin içinde açar (telefondan girildiğinde tam ekran: https://hoodwell.netlify.app/app/). Bu, telefon
uygulamasıyla aynı kodun web derlemesidir ve canlı Supabase sunucusuna bağlıdır. Giriş ekranındaki demo hesaplarından
birini seçip **Giriş yap**'a dokunmanız yeterli. Fotoğraf ekleme yalnızca telefonda çalışır; yüz ve plaka maskeleme
cihazın içinde yapıldığı için tarayıcı sürümünde kapalıdır.

Bu depo **30 Ekim 2026 ilk hafta demosu** kapsamını içerir:

- Kullanıcı ve yetkili girişi, role göre ekranlar
- Ana ekran: mahalle bilgisi, canlı hava durumu, Muhtar avatarı ve sohbeti (Nermin Hanım ya da Rıza Bey; yanıt için sunucuda `ANTHROPIC_API_KEY` gerekir). Karakter Profil ekranından kadın ya da erkek seçilir, varsayılan kadındır
- Haritadan problem bildirimi, haritada iğne olarak gösterim
- Problem yönetimi: Açık → İncelemede → Çözüldü, yetkili yanıtı ve geçmiş
- Kesinti yönetimi: su/elektrik kesintisi girişi, yalnızca ilgili mahallenin sakinlerine görünür

---

## İçindekiler

1. [Teknoloji](#teknoloji)
2. [Gereksinimler](#gereksinimler)
3. [Kurulum (adım adım)](#kurulum-adım-adım)
4. [Ortam değişkenleri ve gizli bilgiler](#ortam-değişkenleri-ve-gizli-bilgiler)
5. [Uygulamayı çalıştırma](#uygulamayı-çalıştırma)
6. [Demo hesapları ve demo akışı](#demo-hesapları-ve-demo-akışı)
7. [Supabase (arka uç)](#supabase-arka-uç)
8. [Güvenlik modeli](#güvenlik-modeli)
9. [Proje yapısı](#proje-yapısı)
10. [Geliştirme kuralları](#geliştirme-kuralları)
11. [Sık karşılaşılan sorunlar](#sık-karşılaşılan-sorunlar)
12. [Canlıya çıkmadan önce](#canlıya-çıkmadan-önce)

---

## Teknoloji

| Katman | Seçim |
| --- | --- |
| Uygulama | Expo SDK 58, React Native 0.88, TypeScript, Expo Router (native tabs, form sheet) |
| Arayüz | Reanimated 4, Liquid Glass (`expo-glass-effect`, iOS 26), SF Symbols / Material Symbols, Bricolage Grotesque + Geist yazı tipleri |
| Harita | Mapbox Standard stili (`@rnmapbox/maps`): 3B binalar, günün saatine göre ışık, ısı haritası, kesinti bölgeleri |
| Arka uç | Supabase: Postgres + PostGIS, Row Level Security, Realtime |
| Web demosu | `react-native-web` + `mapbox-gl`; Netlify'da statik yayın (`site/`) |
| Hava durumu | Open-Meteo (anahtar gerektirmez) |
| Durum yönetimi | Zustand |

Mahalle sınırları OpenStreetMap'ten alınmıştır (© OpenStreetMap katkıcıları, ODbL).

---

## Gereksinimler

| Araç | Sürüm | Not |
| --- | --- | --- |
| macOS | güncel | iOS derlemesi için zorunlu |
| Xcode | 16 veya üstü | Liquid Glass görünümü için iOS 26 simülatörü (Xcode 26) önerilir |
| CocoaPods | 1.16+ | `brew install cocoapods` |
| Node.js | 20 veya üstü | `node -v` ile kontrol edin |
| Android Studio | güncel | Yalnızca Android için. Android derlemesi henüz test edilmedi |

> **Expo Go ile açılmaz.** Mapbox yerel (native) kod içerdiği için uygulama bir *development build* olarak derlenir.
> Bu, aşağıdaki `npx expo run:ios` komutuyla otomatik yapılır.

---

## Kurulum (adım adım)

### 1. Depoyu klonlayın

```bash
git clone https://github.com/ardakocadoru/Hoodwell.git
```

```bash
cd Hoodwell
```

### 2. Bağımlılıkları kurun

```bash
npm install
```

Depodaki `.npmrc`, `legacy-peer-deps=true` ayarını içerir; bir paketin eşlik bağımlılığı çakışmasını önler. Silmeyin.

### 3. Ortam dosyasını oluşturun

```bash
cp .env.example .env
```

Ardından `.env` dosyasını doldurun. Değerlerin nereden alınacağı bir sonraki bölümde anlatılıyor.

### 4. Terminalin UTF-8 kullandığından emin olun

CocoaPods, terminal UTF-8 değilse `Unicode Normalization not appropriate for ASCII-8BIT` hatası verir.
`~/.zshrc` dosyanıza bir kez ekleyin:

```bash
echo 'export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8' >> ~/.zshrc
```

Sonra yeni bir terminal açın.

### 5. İlk derleme

```bash
npx expo run:ios
```

İlk derleme 5–15 dakika sürer (Mapbox ve React Native derleniyor). Sonraki açılışlar saniyeler sürer.
Bittiğinde simülatörde uygulama açılır ve giriş ekranı görünür.

---

## Ortam değişkenleri ve gizli bilgiler

**`.env` dosyası hiçbir zaman commit edilmez** (`.gitignore` içinde). Değerleri ekip içinde birebir mesajla
veya bir parola yöneticisiyle paylaşın; Slack kanalına, issue'ya ya da koda yapıştırmayın.

| Değişken | Ne işe yarar | Nereden alınır |
| --- | --- | --- |
| `EXPO_PUBLIC_MAPBOX_TOKEN` | Harita | Herkes kendi ücretsiz token'ını alabilir: [account.mapbox.com](https://account.mapbox.com/access-tokens/) → *Default public token* (`pk.` ile başlar) |
| `EXPO_PUBLIC_SUPABASE_URL` | Arka uç adresi | Ortak demo projesi için Arda'dan isteyin. Kendi projeniz için: Supabase → Project Settings → API |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Arka uç istemci anahtarı | Aynı yerden: *publishable* (`sb_publishable_…`) veya *anon* anahtar |
| `EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS` | Giriş ekranında demo hesap kısayolları | Demo için `1`, canlıda `0` |

Bilmeniz gerekenler:

- `EXPO_PUBLIC_` ile başlayan değerler uygulamanın içine gömülür. Bu yüzden **yalnızca istemci için tasarlanmış**
  anahtarlar buraya yazılır (Mapbox public token, Supabase publishable/anon key).
- Supabase **service_role / secret** anahtarı uygulamaya da bu depoya da hiçbir zaman girmez. Bu projede ona
  ihtiyaç yoktur; demo verisi SQL ile yüklenir.
- Supabase değişkenlerini boş bırakırsanız uygulama **cihaz içi demo verisiyle** çalışır: aynı yetki kuralları,
  aynı demo hesapları, internet gerekmez. Sunucu erişimi olmadan arayüz üzerinde çalışmak için idealdir.

---

## Uygulamayı çalıştırma

| Ne yapmak istiyorsunuz | Komut |
| --- | --- |
| İlk kez ya da yeni bir yerel paket eklendikten sonra iOS | `npx expo run:ios` |
| Android | `npx expo run:android` |
| Yalnızca JavaScript değiştiyse (günlük çalışma) | `npm start` |
| Tip kontrolü | `npm run typecheck` |
| Lint | `npm run lint` |
| Birim testleri (fotoğraf kuralları, mükerrer kayıt, kesinti bölgesi) | `npm test` |
| Bağımlılık ve ayar kontrolü | `npx expo-doctor` |

`app.json`'da bir eklenti değiştiğinde ya da `npx expo install` ile yerel kod içeren bir paket eklendiğinde
`npx expo run:ios` ile yeniden derlemek gerekir. `ios/` ve `android/` klasörleri otomatik üretilir ve commit edilmez;
elle düzenlemeyin.

`.env` değiştiğinde Metro'yu önbelleği temizleyerek yeniden başlatın:

```bash
npx expo start --clear
```

### Simülatörde konumu İstinye'ye almak

Haritadaki “Sen” işareti yalnızca konum pilot mahallelerin içindeyse görünür:

```bash
xcrun simctl location booted set 41.1152,29.0538
```

---

## Demo hesapları ve demo akışı

Tüm demo hesaplarının şifresi: `hoodwell-demo`. Giriş ekranındaki kısayollara dokunmak alanları doldurur.

| E-posta | Rol | Gösterdiği şey |
| --- | --- | --- |
| `sakin@hoodwell.test` | Mahalle sakini · İstinye | Problem bildirir, sonucu takip eder |
| `sorun@hoodwell.test` | Yalnızca problem yönetimi | Bildirimleri inceler, yanıtlar, kapatır |
| `kesinti@hoodwell.test` | Yalnızca kesinti yönetimi (İstinye, Emirgan) | Su/elektrik kesintisi girer |
| `emirgan@hoodwell.test` | Mahalle sakini · Emirgan | İstinye kesintisini görmediğini gösterir |
| `kontrol@hoodwell.test` | Yalnızca çözüm kontrolü (4 mahalle) | Problem yöneticisinin gönderdiği çözümü onaylar ya da reddeder |

Bu hesaplar yalnızca demo içindir; canlıya çıkmadan önce silinir.

### Sunum sırası (demo raporundaki sıra)

1. **sakin@** ile giriş → harita şehirden İstinye'ye iner. Muhtar, hava durumu ve açık sorun sayısı görünür.
2. Muhtar'a dokunun → asistanın tanıtım ekranı. Karakter Profil → *Muhtar karakteri* bölümünden değiştirilebilir.
   Sunucuda `ANTHROPIC_API_KEY` tanımlı değilse sorulara “Muhtar şu anda kullanılamıyor” yanıtı gelir.
3. **Sorun bildir** → haritayı kaydırıp yeri seçin → kategori + açıklama → gönder. İğne haritaya düşer.
4. Profil → Çıkış → **sorun@** → Yönetim → kaydı açın → çözümü ve fotoğraf yoksa gerekçesini yazın → *Onaya gönder*.
   Sakin bu kaydı onaya kadar “İncelemede” görür.
5. Çıkış → **kontrol@** → Yönetim → onay bekleyen kaydı açın → *Onayla ve yayınla* (ya da gerekçeyle *Reddet*).
6. Çıkış → **sakin@** → aynı kayıtta yetkili yanıtı ve “Çözüldü” görünür.
7. Çıkış → **kesinti@** → Yönetim → *Yeni kesinti gir* (İstinye, su) → yayınla.
8. Çıkış → **sakin@** → üstte kesinti bandı, harita İstinye sınırını parlatır.
   **emirgan@** ile girildiğinde İstinye kesintisi görünmez.

Aynı akış canlı demo sayfasında tarayıcıdan da izlenebilir; tek fark fotoğraf eklemenin yalnızca telefonda çalışmasıdır.

Demo raporu, bağlantı sorununa karşı bu akışın kısa bir ekran kaydının yedeklenmesini ister.
Provada Mac'te **Cmd + Shift + 5** ile simülatör penceresini kaydedin.

### Prova sonrası demo verisini sıfırlamak

- **Supabase'e bağlıyken:** Supabase → SQL Editor'de `supabase/seed.sql` dosyasının içeriğini çalıştırın.
  Problem ve kesintileri siler, demo verisini baştan kurar.
- **Cihaz içi veriyle:** Uygulamada Profil → *Demo verisini sıfırla*.

---

## Supabase (arka uç)

### Ortak demo projesini kullanmak (önerilen)

Arda'dan URL ve publishable key'i alıp `.env`'ye yazmanız yeterli. Şema ve demo verisi zaten kurulu.

### Kendi Supabase projenizi kurmak

1. [supabase.com](https://supabase.com) → **New project**. Bölge: *Central EU (Frankfurt)*.
2. **SQL Editor**'de dosyaları **bu sırayla** açıp içeriklerini çalıştırın:

   | Sıra | Dosya | Ne yapar |
   | --- | --- | --- |
   | 1 | `supabase/migrations/0001_init.sql` | Tablolar, tetikleyiciler, satır düzeyi güvenlik (RLS) |
   | 2 | `supabase/migrations/0002_neighbourhoods.sql` | Dört pilot mahallenin sınırları |
   | 3 | `supabase/migrations/0003_private_helpers.sql` | Yardımcı fonksiyonları dışarıya açık olmayan şemaya taşır |
   | 4 | `supabase/migrations/0004_security_hardening.sql` | Güvenlik denetimi düzeltmeleri |
   | 5 | `supabase/migrations/0005_…` – `0014_…` | Kalan dosyalar, numara sırasıyla (kontrol rolü, fotoğraflar, kesinti alanı, bildirimler, Muhtar asistanı ve kaynakları, eşitleme) |
   | 6 | `supabase/seed.sql` | Demo hesapları, roller, örnek bildirimler ve kesinti |

3. **Authentication → Sign In / Providers** → *Allow new users to sign up* seçeneğini **kapatın**.
   Hesaplar yönetici tarafından açılır.
4. **Project Settings → API** sayfasından URL ve publishable key'i kendi `.env` dosyanıza yazın.

Demo verisini değiştirdiyseniz (`src/lib/seedData.ts`, `src/lib/demoAccounts.ts`) SQL dosyasını yeniden üretin:

```bash
npm run seed:sql
```

### Veritabanında yeni değişiklik yapmak

Şemayı Supabase panelinden elle değiştirmeyin. Yeni bir `supabase/migrations/000N_aciklama.sql` dosyası ekleyin,
ortak projeye uygulayın ve dosyayı commit edin. Böylece herkesin veritabanı aynı kalır.

---

## Güvenlik modeli

Yetki kuralları yalnızca butonları gizlemekle sınırlı değildir; **veritabanında** uygulanır. Uygulama atlanıp doğrudan
API'ye istek atılsa bile aşağıdakiler geçerlidir:

- Bir problemin durumu yalnızca `update_problem_status()` ile ve o mahallede *problem yönetimi* rolü olan hesapça
  değiştirilir. Kapatmak için çözüm açıklaması zorunludur; çözülen kayıt silinmez ve yeniden açılamaz.
- Kesinti ekleme ve güncelleme yalnızca o mahallede *kesinti yönetimi* rolü olan hesaba açıktır.
- Sakin yalnızca kayıtlı mahallesinin kesintilerini görür.
- Rol tablosuna uygulamadan yazılamaz; kimse kendine rol atayamaz.
- Problemin mahallesi kullanıcıdan alınmaz, konumdan PostGIS ile hesaplanır. Hizmet bölgesi dışı reddedilir.
- Mahalle profili olmayan hesaplar hiçbir veriyi okuyamaz ve yazamaz.
- Bildirimi kimin yaptığı API'den hiçbir kullanıcıya dönmez; uygulama yalnızca “senin bildirimin” bilgisini alır.
- Kişi başı saatte en fazla 10 bildirim.
- Oturum anahtarları cihazda Keychain/Keystore'da (`expo-secure-store`) saklanır.
- Beklenmeyen sunucu hataları kullanıcıya ham haliyle gösterilmez.

---

## Proje yapısı

```
src/
  app/                      Ekranlar (Expo Router: her dosya bir sayfa)
    _layout.tsx             Kök düzen, yazı tipleri, oturum, sayfa geçişleri
    sign-in.tsx             Giriş
    (tabs)/                 Alt sekmeler
      index.tsx             Harita (ana ekran)
      neighbourhood.tsx     Mahallem
      manage.tsx            Yetkili paneli (yalnızca yetkililere görünür)
      profile.tsx           Profil
    report.tsx              Yeni bildirim formu
    problem/[id].tsx        Bildirim detayı, yetkili yanıtı ve kapatma
    outage/[id].tsx         Kesinti detayı
    outage/edit.tsx         Kesinti girişi / güncelleme
    muhtar.tsx              Muhtar'a sor sohbeti
  components/
    map/                    Mapbox haritası, iğneler, kesinti bölgeleri, bölge çizim aracı (*.web.tsx: mapbox-gl)
    home/                   Ana ekran başlığı, kesinti bandı (kaydırmalı), bildirim önizleme kartı
    photo/                  Fotoğraf ekleme, maskeleme önizlemesi, galeri ve görüntüleyici
    ui/                     Tasarım sistemi: Text, Button, Glass, Icon, TextField…
    MuhtarAvatar.tsx        Vektör Muhtar karakteri
    AlertHost.web.tsx       Web sürümünde onay pencereleri (tarayıcıda Alert.alert çalışmaz)
    SheetCloseBar.tsx       Web sürümünde detay ekranlarının kapatma çubuğu
  lib/
    backend/                Veri katmanı: supabase.ts (canlı), local.ts (cihaz içi), ortak arayüz
    store.ts                Uygulama durumu (oturum, veriler)
    theme.ts                Renkler, yazı tipleri, boşluklar
    catalog.ts              Kategori, durum ve kesinti ikon/renkleri
    i18n/                   Dil desteği: tr.ts (kaynak sözlük), en.ts, dil seçimi
    permissions.ts          Arayüzdeki yetki kontrolleri
    neighbourhoods*.ts      Mahalle sınırları ve konum hesapları
    weather.ts              Open-Meteo istemcisi
    photo/                  Cihazdaki fotoğraf hattı: küçültme, yüz/plaka maskeleme, EXIF denetimi
    duplicates.ts           Mükerrer bildirim kuralı (35 m, 72 saat) ve harita gruplaması
    outageArea.ts           Kesinti bölgesi (GeoJSON / EWKT) yardımcıları
modules/
  privacy-detector/         Yerel modül: cihazda yüz ve metin tespiti (iOS Vision, Android ML Kit)
locales/                    iOS izin metinleri ve uygulama adı (tr/en)
docs/
  contracts.md              Faz 2 arayüz sözleşmeleri (RPC'ler, fotoğraf, onay akışı, push, Muhtar)
supabase/
  migrations/               Veritabanı şeması (sırayla uygulanır)
  tests/                    Yetki ve akış testleri (SQL Editor'de çalıştırılır, veriyi değiştirmez)
  seed.sql                  Demo verisi (üretilmiş dosya, elle düzenlemeyin)
scripts/
  build-seed-sql.ts         seed.sql üreteci
  build-web-demo.sh         Uygulamanın web derlemesini site/app/ içine üretir
site/                       Canlı demo sayfası (hoodwell.netlify.app): düz HTML/CSS/JS
  app/                      Uygulamanın web derlemesi (git'e girmez, aşağıdaki komutla üretilir)
  _headers, _redirects      Netlify güvenlik başlıkları; /fn/* → Supabase Edge Functions, /app/* → web uygulaması
```

Demo sayfasını güncellemek için önce uygulamanın web derlemesini `site/app/` içine üretin, sonra `site/` klasörünü
Netlify projesine yeniden yükleyin (Netlify → Deploys → klasörü sürükleyip bırakın):

```bash
./scripts/build-web-demo.sh
```

Betik, Netlify'ın sürükle-bırak yüklemesinde atlanan `node_modules` klasörünü `assets/vendor/` adıyla taşır
(eski yol `site/_redirects` ile yönlendirilir). `HOODWELL_WEB_BASE` yalnızca web derlemesini etkiler; telefon derlemeleri ve geliştirme sunucusu bu değişkeni görmez.
Web sürümüne özel dosyalar `.web.tsx` / `.web.ts` uzantılıdır (harita, tarih alanı, onay penceresi, oturum saklama).
Tarayıcıdaki muhtar çağrıları Netlify'ın `/fn/` yolundan Supabase'e aktarılır; Edge Function'da CORS ayarı gerekmez.

Yeni bir ekran eklemek için `src/app/` altına dosya açmanız yeterli; rota otomatik oluşur.
Ekran olmayan kodu (bileşen, yardımcı) `src/app/` dışında tutun.

---

## Geliştirme kuralları

- **Dallar:** `main`'e doğrudan commit atmayın. Her iş için bir dal açın (`feature/harita-filtre` gibi) ve
  Pull Request ile birleştirin.
- **Paket eklemek:** `npm install` yerine `npx expo install <paket>` kullanın; SDK ile uyumlu sürümü seçer.
- **Commit öncesi:** `npm run typecheck` ve `npm run lint` hatasız geçmeli.
- **Renk ve yazı tipi:** Doğrudan renk kodu yazmak yerine `src/lib/theme.ts` içindekileri kullanın.
- **İkonlar:** Emoji kullanmayın. `Icon` bileşenine SF Symbol adı verin ve Android karşılığını
  `src/components/ui/Icon.tsx` içindeki listeye ekleyin.
- **Metinler:** Ekranlara doğrudan metin yazmayın. Her metni önce `src/lib/i18n/tr.ts`'e, sonra
  `src/lib/i18n/en.ts`'e ekleyin ve ekranda `const t = useT();` ile kullanın. `en.ts` `Dict` tipine
  bağlı olduğu için bir çeviri eksikse TypeScript hata verir. Kod ve değişken adları İngilizce.
- **Dil:** Uygulama Türkçe ve İngilizce çalışır. İlk açılışta telefonun diline göre seçilir; giriş
  ekranındaki TR/EN düğmesinden veya Profil → Dil bölümünden değiştirilir ve cihazda saklanır.
  Kullanıcıların yazdığı bildirim ve kesinti açıklamaları çevrilmez, yazıldığı dilde görünür.
- **Gizli bilgiler:** Anahtar, token veya şifre içeren hiçbir şey commit edilmez. Yanlışlıkla gönderildiyse
  anahtarı hemen yenileyin; geçmişten silmek tek başına yeterli değildir.

---

## Sık karşılaşılan sorunlar

| Belirti | Çözüm |
| --- | --- |
| `pod install` sırasında `Unicode Normalization not appropriate for ASCII-8BIT` | Kurulumdaki 4. adım: terminali UTF-8 yapın |
| Harita yerine “Harita için Mapbox anahtarı gerekli” | `.env`'ye `EXPO_PUBLIC_MAPBOX_TOKEN` ekleyip `npx expo start --clear` |
| Uygulama açılıyor ama JavaScript yüklenmiyor / “Could not connect” | Metro'yu `npx expo start --localhost` ile başlatın, sonra uygulamayı simülatörde yeniden açın |
| `Cannot find native module …` | Yeni bir yerel paket eklendi; `npx expo run:ios` ile yeniden derleyin |
| Fotoğraf eklerken “Bu sürümde fotoğraf maskeleme yok” | Uygulama `modules/privacy-detector` eklenmeden önce derlenmiş; `npx expo run:ios` ile yeniden derleyin |
| `npm install` sırasında `ERESOLVE` | `.npmrc` dosyasının yerinde olduğundan emin olun |
| Giriş: “E-posta veya şifre hatalı” (doğru bilgilerle) | `.env`'deki Supabase değerlerini kontrol edin; yanlış projeye bağlı olabilirsiniz |
| Haritada “Sen” işareti yok | Simülatör konumunu İstinye'ye alın (yukarıdaki komut) ve konum iznini verin |
| Canlı demo sayfasında telefon boş kalıyor | `site/app` klasörü eksik ya da `node_modules` içeriyor: `./scripts/build-web-demo.sh` ile yeniden üretip `site/` klasörünün tamamını yükleyin |
| Canlı demo sayfasında harita boş | Mapbox token'ının URL kısıtlarına `hoodwell.netlify.app` ekli olmalı |
| Türkçe karakterler simülatöre yapıştırılınca bozuluyor | Simülatör panosundan kaynaklanıyor, uygulamayla ilgisi yok; klavyeden yazın |

---

## Canlıya çıkmadan önce

- [x] Supabase'de yeni kullanıcı kaydı kapalı
- [ ] `EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS=0`
- [ ] Demo hesapları silindi ya da şifreleri değiştirildi
- [ ] Mapbox token'ı yalnızca gerekli izinlerle ve uygulama kimliğine kısıtlanmış olarak yeniden oluşturuldu (web demosu için ayrı, `hoodwell.netlify.app` ile sınırlı bir token)
- [ ] Android derlemesi test edildi
- [ ] KVKK aydınlatma metni ve kullanım koşulları eklendi
