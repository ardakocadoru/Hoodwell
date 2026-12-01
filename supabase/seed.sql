-- Hoodwell demo verisi · scripts/build-seed-sql.ts tarafından üretildi, elle düzenlemeyin.
-- Demo hesapları (şifre: hoodwell-demo), roller, örnek bildirimler ve kesintiler.
-- Çalıştırıldığında mevcut problem ve kesinti kayıtları silinir; prova sonrası sıfırlamak için de kullanılır.

do $seed$
declare
  pid uuid;
  u record;
begin
  for u in select * from (values
  ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'sakin@hoodwell.test', 'Elif Yılmaz'),
  ('6f1c2a4e-0002-4a8a-9d1e-000000000002', 'sorun@hoodwell.test', 'Selin Arslan'),
  ('6f1c2a4e-0003-4a8a-9d1e-000000000003', 'kesinti@hoodwell.test', 'Murat Kaya'),
  ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'emirgan@hoodwell.test', 'Can Demir'),
  ('6f1c2a4e-0005-4a8a-9d1e-000000000005', 'kontrol@hoodwell.test', 'Deniz Aydın')
  ) as t(id, email, full_name) loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
      extensions.crypt('hoodwell-demo', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name), now(), now(),
      '', '', '', '', '', '', '', ''
    )
    on conflict (id) do update set encrypted_password = excluded.encrypted_password, email_confirmed_at = now();

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id::uuid, u.id, 'email',
            jsonb_build_object('sub', u.id, 'email', u.email, 'email_verified', true), now(), now(), now())
    on conflict do nothing;
  end loop;

  insert into public.profiles (id, full_name, neighbourhood_id) values
  ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'Elif Yılmaz', 'istinye'),
  ('6f1c2a4e-0002-4a8a-9d1e-000000000002', 'Selin Arslan', 'istinye'),
  ('6f1c2a4e-0003-4a8a-9d1e-000000000003', 'Murat Kaya', 'emirgan'),
  ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'Can Demir', 'emirgan'),
  ('6f1c2a4e-0005-4a8a-9d1e-000000000005', 'Deniz Aydın', 'istinye')
  on conflict (id) do update set full_name = excluded.full_name, neighbourhood_id = excluded.neighbourhood_id;

  delete from public.staff_roles where user_id in ('6f1c2a4e-0001-4a8a-9d1e-000000000001', '6f1c2a4e-0002-4a8a-9d1e-000000000002', '6f1c2a4e-0003-4a8a-9d1e-000000000003', '6f1c2a4e-0004-4a8a-9d1e-000000000004', '6f1c2a4e-0005-4a8a-9d1e-000000000005');
  insert into public.staff_roles (user_id, role, neighbourhood_id) values
  ('6f1c2a4e-0002-4a8a-9d1e-000000000002', 'problem_manager', 'istinye'),
  ('6f1c2a4e-0002-4a8a-9d1e-000000000002', 'problem_manager', 'emirgan'),
  ('6f1c2a4e-0002-4a8a-9d1e-000000000002', 'problem_manager', 'pinar'),
  ('6f1c2a4e-0002-4a8a-9d1e-000000000002', 'problem_manager', 'resitpasa'),
  ('6f1c2a4e-0003-4a8a-9d1e-000000000003', 'outage_manager', 'istinye'),
  ('6f1c2a4e-0003-4a8a-9d1e-000000000003', 'outage_manager', 'emirgan'),
  ('6f1c2a4e-0005-4a8a-9d1e-000000000005', 'problem_reviewer', 'istinye'),
  ('6f1c2a4e-0005-4a8a-9d1e-000000000005', 'problem_reviewer', 'emirgan'),
  ('6f1c2a4e-0005-4a8a-9d1e-000000000005', 'problem_reviewer', 'pinar'),
  ('6f1c2a4e-0005-4a8a-9d1e-000000000005', 'problem_reviewer', 'resitpasa');

  delete from public.problems;
  delete from public.outages;

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'road', 'İstinye Caddesi’nde eczanenin önündeki kaldırımda derin bir çukur var. Akşamları fark edilmiyor, bu hafta iki kişi tökezledi.', 41.1145, 29.0525, 'istinye',
          'open', null, null,
          now() - interval '52 hours', now() - interval '52 hours', null)
  returning id into pid;

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'lighting', 'Çocuk parkı girişindeki iki sokak lambası bir haftadır yanmıyor; park akşam tamamen karanlık kalıyor.', 41.1166, 29.0572, 'istinye',
          'in_review', 'Arıza kaydı açıldı, aydınlatma ekibine yönlendirildi.', 'Problem Yönetimi · Selin',
          now() - interval '96 hours', now() - interval '20 hours', null)
  returning id into pid;
  insert into public.problem_updates (problem_id, status, note, actor_label, created_at)
  values (pid, 'in_review', 'Arıza kaydı açıldı, aydınlatma ekibine yönlendirildi.', 'Problem Yönetimi · Selin', now() - interval '20 hours');
  insert into public.problem_resolutions (problem_id, neighbourhood_id, submitted_by, submitter_label, note, no_photo_reason, created_at)
  select pid, neighbourhood_id, '6f1c2a4e-0002-4a8a-9d1e-000000000002', 'Problem Yönetimi · Selin', 'İki armatür değiştirildi; lambalar akşam yeniden yanıyor.', 'Onarım gündüz yapıldı, lambaların yandığı gece kontrolünde görülecek.', now() - interval '3 hours' from public.problems where id = pid;

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'waste', 'Cami arkasındaki çöp konteyneri her sabah taşıyor, çöpler sokağa dağılıyor.', 41.1153, 29.0534, 'istinye',
          'resolved', 'Noktaya ikinci konteyner eklendi, toplama sabah 07:00’ye alındı.', 'Problem Yönetimi · Selin',
          now() - interval '140 hours', now() - interval '5 hours', now() - interval '5 hours')
  returning id into pid;
  insert into public.problem_updates (problem_id, status, note, actor_label, created_at)
  values (pid, 'in_review', 'Toplama saatleri kontrol ediliyor.', 'Problem Yönetimi · Selin', now() - interval '30 hours');
  insert into public.problem_updates (problem_id, status, note, actor_label, created_at)
  values (pid, 'resolved', 'Noktaya ikinci konteyner eklendi, toplama sabah 07:00’ye alındı.', 'Problem Yönetimi · Selin', now() - interval '5 hours');

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'road', 'Yokuşa çıkan merdivenin demir korkuluğu kopmuş; yaşlılar tutunacak yer bulamıyor.', 41.1129, 29.051, 'istinye',
          'open', null, null,
          now() - interval '7 hours', now() - interval '7 hours', null)
  returning id into pid;

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'park', 'Emirgan korusunun alt girişindeki oturma bankının tahtaları kırık, çivileri dışarıda.', 41.1036, 29.0541, 'istinye',
          'open', null, null,
          now() - interval '30 hours', now() - interval '30 hours', null)
  returning id into pid;

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'lighting', 'Vapur iskelesine inen merdivenin aydınlatması yanmıyor.', 41.1057, 29.0558, 'istinye',
          'open', null, null,
          now() - interval '12 hours', now() - interval '12 hours', null)
  returning id into pid;

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'traffic', 'Okul önündeki yaya geçidinin çizgileri tamamen silinmiş, sabahları sürücüler yavaşlamıyor.', 41.1121, 29.0336, 'istinye',
          'in_review', 'Yol çizgi ekibinin programına alındı.', 'Problem Yönetimi · Selin',
          now() - interval '75 hours', now() - interval '40 hours', null)
  returning id into pid;
  insert into public.problem_updates (problem_id, status, note, actor_label, created_at)
  values (pid, 'in_review', 'Yol çizgi ekibinin programına alındı.', 'Problem Yönetimi · Selin', now() - interval '40 hours');

  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'water', 'Yolun ortasındaki rögar kapağı yerinden oynamış; araçlar geçerken yüksek ses çıkarıyor.', 41.1062, 29.0402, 'istinye',
          'open', null, null,
          now() - interval '18 hours', now() - interval '18 hours', null)
  returning id into pid;

  insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by) values
  ('water', 'emirgan', 'Ana hat bakım çalışması nedeniyle Emirgan’ın sahil kesiminde su verilemeyecek.', now() + interval '-2 hours', now() + interval '4 hours', '6f1c2a4e-0003-4a8a-9d1e-000000000003');
end
$seed$;
