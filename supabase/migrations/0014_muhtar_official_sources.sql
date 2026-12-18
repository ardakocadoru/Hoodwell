-- Muhtar asistanının örnek sorularındaki iki konu için resmî kaynaklar (HW-PM-003 bölüm 4.2).
-- Metinler NVİ ve e-Devlet sayfalarındaki bilgilere dayanır; değişebilecek tutarlar (ceza miktarı gibi) bilerek yazılmadı.
-- Kontrol tarihi checked_at alanında tutulur; kaynak değişirse kayıt güncellenir ya da active=false yapılır.

insert into public.muhtar_sources (topic, institution, url, content, checked_at) values
('Yerleşim yeri (ikametgâh) belgesi nasıl alınır', 'Nüfus ve Vatandaşlık İşleri Genel Müdürlüğü',
 'https://www.turkiye.gov.tr/nvi-yerlesim-yeri-ve-diger-adres-belgesi-sorgulama',
 'Yerleşim yeri belgesi (ikametgâh, ikametgah belgesi) e-Devlet''teki "Yerleşim Yeri (İkametgâh) ve Diğer Adres Belgesi Sorgulama" hizmetinden barkodlu olarak alınabilir. Giriş için e-Devlet şifresi, elektronik imza, mobil imza, T.C. kimlik kartı veya internet bankacılığı kullanılır. Belge ayrıca ilçe nüfus müdürlüklerinden ve Kimlik Paylaşımı Sistemine bağlı muhtarlıklardan alınabilir. NVİ''ye göre e-Devlet''ten alınan belge, nüfus müdürlüğünden alınanla aynı hukuki değere sahiptir ve resmî işlemlerde kabul edilir. Belgeyi alan kurum, barkod numarasıyla turkiye.gov.tr belge doğrulama sayfasından ya da e-Devlet Barkodlu Belge Doğrulama uygulamasından belgenin doğruluğunu kontrol edebilir.',
 date '2026-12-17'),
('Adres değişikliği bildirimi', 'Nüfus ve Vatandaşlık İşleri Genel Müdürlüğü',
 'https://www.nvi.gov.tr/sss-adres-hizmetleri',
 'Taşındığınızda yeni yerleşim yeri adresinizi 5490 sayılı Nüfus Hizmetleri Kanunu''nun 50. maddesine göre 20 iş günü içinde bildirmeniz gerekir. Adres değişikliği bildirimini nüfus müdürlüğüne giderek ya da e-Devlet üzerinden yapabilirsiniz. e-Devlet''te bildirim için e-imza, mobil imza veya SMS ile doğrulama gerekir; NVİ duyurularına göre e-Devlet üzerinden adres kaydı boş adreslere yapılabilir ve yurt dışı adresleri bu hizmete dahil değildir. Diğer durumlarda nüfus müdürlüğüne başvurun. 20 iş günü geçirilirse idari para cezası uygulanır; tutar her yıl güncellendiği için güncel tutarı nüfus müdürlüğünden öğrenin. Cadde, sokak ya da bina numarası gibi adres bileşenlerini belediye değiştirdiyse sizin bildirim yapmanız gerekmez; bu değişiklikleri belediye ulusal adres veri tabanına işler.',
 date '2026-12-17');
