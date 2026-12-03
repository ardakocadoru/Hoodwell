-- Faz 2 · Muhtar asistanı altyapısı (sözleşme bölüm 8, HW-PM-003 bölüm 4, HW-RES-001 TR-01)
-- Yanıtlar yalnızca onaylı kaynaklardan üretilir. Kaynaklar Türkçe tam metin aramasıyla bulunur (embedding modeli
-- seçilene kadar; tablo ileride pgvector sütunu eklenecek şekilde kurulu). Yapay zekâ çağrısı supabase/functions/muhtar'da.
-- Kayıtlarda yalnızca maskelenmiş soru tutulur; ad, telefon, e-posta, T.C. kimlik no ve kapı numarası saklanmaz.

create table public.muhtar_sources (
  id          uuid primary key default gen_random_uuid(),
  topic       text not null check (char_length(trim(topic)) between 3 and 200),
  institution text not null,
  url         text,
  region      text not null default 'tr',
  content     text not null check (char_length(trim(content)) between 20 and 4000),
  checked_at  date not null default current_date,
  active      boolean not null default true,
  search      tsvector generated always as (to_tsvector('turkish', topic || ' ' || content)) stored
);

create index muhtar_sources_search_idx on public.muhtar_sources using gin (search);

alter table public.muhtar_sources enable row level security;
revoke all on public.muhtar_sources from anon, authenticated;
grant select (id, topic, institution, url, region, checked_at) on public.muhtar_sources to authenticated;
create policy "members read active sources"
  on public.muhtar_sources for select to authenticated
  using (active and (select private.is_member()));

create table public.muhtar_questions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  question   text not null,
  status     text not null check (status in ('answered', 'out_of_scope', 'no_source', 'needs_muhtar', 'blocked', 'unavailable')),
  source_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create index muhtar_questions_user_idx on public.muhtar_questions (user_id, created_at desc);

alter table public.muhtar_questions enable row level security;
revoke all on public.muhtar_questions from anon, authenticated;
grant select (id, question, status, source_ids, created_at) on public.muhtar_questions to authenticated;
create policy "read own muhtar questions"
  on public.muhtar_questions for select to authenticated
  using (user_id = (select auth.uid()));

-- Asistanın yanıtlayamadığı, muhtarın ilgilenmesi gereken talepler.
create table public.muhtar_inquiries (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users on delete cascade,
  neighbourhood_id text not null references public.neighbourhoods,
  question         text not null,
  status           text not null default 'open' check (status in ('open', 'answered', 'closed')),
  answer           text,
  created_at       timestamptz not null default now(),
  answered_at      timestamptz
);

create index muhtar_inquiries_hood_idx on public.muhtar_inquiries (neighbourhood_id, status, created_at desc);

alter table public.muhtar_inquiries enable row level security;
revoke all on public.muhtar_inquiries from anon, authenticated;
grant select (id, neighbourhood_id, question, status, answer, created_at, answered_at) on public.muhtar_inquiries to authenticated;
create policy "read own muhtar inquiries"
  on public.muhtar_inquiries for select to authenticated
  using (user_id = (select auth.uid()));

-- Soruya en uygun kaynaklar. Sözcüklerden herhangi biri eşleşen kaynaklar sıralanır.
-- Yalnızca Edge Function (service role) çağırır.
create or replace function public.search_muhtar_sources(p_query text, p_limit integer default 4)
returns table (id uuid, topic text, institution text, url text, checked_at date, content text, rank real)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(replace(plainto_tsquery('turkish', coalesce(p_query, ''))::text, ' & ', ' | '), '') as text_query
  )
  select s.id, s.topic, s.institution, s.url, s.checked_at, s.content,
         ts_rank(s.search, q.text_query::tsquery) as rank
  from public.muhtar_sources s, q
  where s.active and q.text_query is not null and s.search @@ q.text_query::tsquery
  order by rank desc
  limit least(greatest(coalesce(p_limit, 4), 1), 8);
$$;

revoke all on function public.search_muhtar_sources(text, integer) from public, anon, authenticated;
grant execute on function public.search_muhtar_sources(text, integer) to service_role;

-- Başlangıç kaynakları: Hoodwell'in kendi kullanımı. Resmî kurum kaynakları (NVİ, e-Devlet, belediye) HW-PM-003
-- bölüm 4.2'deki konu listesi seçildikten sonra kaynak bağlantısı ve kontrol tarihiyle eklenecek.
insert into public.muhtar_sources (topic, institution, url, content) values
('Hoodwell''de sorun nasıl bildirilir', 'Hoodwell', null,
 'Haritadaki "Sorun bildir" düğmesine dokunun, haritayı kaydırarak iğneyi sorunun tam yerine getirin ve "Bu konumu kullan" deyin. Kategoriyi seçip 10 ile 500 karakter arasında bir açıklama yazın. İsterseniz en fazla 3 fotoğraf ekleyebilirsiniz. Gönderdiğiniz bildirim haritada görünür ve "Mahallem" sekmesindeki "Bildirimlerim" listesine eklenir.'),
('Bildirim durumları: Açık, İncelemede, Çözüldü', 'Hoodwell', null,
 'Yeni bildirim "Açık" olarak başlar. Problem yönetimi yetkilisi kaydı ele aldığında "İncelemede" olur. Yetkili çözümü yazıp onaya gönderir; farklı bir kontrol yetkilisi onayladığında kayıt "Çözüldü" olur ve çözüm açıklaması görünür. Çözülen bildirim onaydan 24 saat sonra haritadan kalkar ama kaydınız silinmez.'),
('Bildirim nasıl iptal edilir', 'Hoodwell', null,
 'Yalnızca kendi açtığınız ve hâlâ "Açık" durumdaki bir bildirimi iptal edebilirsiniz. Bildirimin ayrıntı ekranında en alttaki "Bildirimi iptal et" bağlantısına dokunup onaylayın. İncelemeye alınmış ya da çözülmüş bildirim iptal edilemez.'),
('Su ve elektrik kesintisi duyuruları', 'Hoodwell', null,
 'Kayıtlı adresinizin bulunduğu mahalledeki planlı ve devam eden su ve elektrik kesintileri ana ekranda bant olarak ve "Mahallem" sekmesinde gösterilir. Kesinti bilgisini kesinti yönetimi yetkilisi girer; bitiş saati bilinmiyorsa "bildirilmedi" yazar. Biten kesinti, bitişinden 24 saat sonra listeden kalkar. Bildirim izni verdiyseniz yeni kesintilerde telefonunuza bildirim gelir.'),
('Aynı sorun birden fazla kez bildirilirse', 'Hoodwell', null,
 'Aynı yerde kısa süre içinde benzer açıklamayla gelen bildirimler tek kayıt altında gruplanır ve haritada "X kişi bildirdi" olarak görünür. Kimin bildirdiği gösterilmez. Grubun ilk bildirimi çözüldüğünde gruptaki diğer bildirimler de aynı çözümle kapanır. Yanlış gruplanan bir kaydı yetkili gruptan ayırabilir.'),
('Fotoğraflar ve gizlilik', 'Hoodwell', null,
 'Eklediğiniz fotoğraftaki yüzler, araç plakaları ve telefon ya da kimlik numarası gibi uzun numaralar yüklenmeden önce telefonunuzda maskelenir; gözden kaçan yerleri kendiniz de kapatabilirsiniz. Fotoğraftaki konum bilgisi silinir. Fotoğraflar yalnızca giriş yapmış kullanıcılara gösterilir. Adınız, telefonunuz ve kimlik bilgileriniz diğer sakinlere gösterilmez.'),
('Muhtar asistanı neleri yapabilir', 'Hoodwell', null,
 'Muhtar asistanı yapay zekâ destekli bir bilgilendirme aracıdır, resmî makam değildir. Hoodwell''in kullanımını anlatır ve eklenmiş resmî kaynaklara göre mahalle ve adres işlemleri hakkında genel yönlendirme yapar. Trafik cezası, borç, sağlık gibi kişisel kayıtları sorgulamaz, sizin adınıza resmî işlem yapmaz. Yanıtlayamadığı talepleri muhtara iletebilir.');
