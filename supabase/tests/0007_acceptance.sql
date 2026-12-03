-- 0007 kabul testi (kesinti bölgesi, mükerrer kayıt, sütun bazında ekleme yetkisi).
-- SQL Editor'de çalıştırın. Sonunda bilerek hata fırlatır: sonuçlar hata mesajında döner, her şey geri alınır.
do $t$
declare
  elif  uuid := '6f1c2a4e-0001-4a8a-9d1e-000000000001';
  selin uuid := '6f1c2a4e-0002-4a8a-9d1e-000000000002';
  murat uuid := '6f1c2a4e-0003-4a8a-9d1e-000000000003';
  can   uuid := '6f1c2a4e-0004-4a8a-9d1e-000000000004';
  deniz uuid := '6f1c2a4e-0005-4a8a-9d1e-000000000005';
  -- İstinye içinde noktalar (sınır içinde olduğu doğrulandı); 0.0001° enlem ≈ 11 m.
  lat0 double precision := 41.1145;
  lng0 double precision := 29.0525;
  inside text := 'SRID=4326;MULTIPOLYGON(((29.0515 41.1140,29.0530 41.1140,29.0530 41.1150,29.0515 41.1150,29.0515 41.1140)))';
  outside text := 'SRID=4326;MULTIPOLYGON(((29.0300 41.1000,29.0320 41.1000,29.0320 41.1010,29.0300 41.1000)))';
  r text[] := '{}';
  o1 uuid; p1 uuid; p2 uuid; p3 uuid; p4 uuid; p5 uuid; h uuid; m1 uuid; m2 uuid; h2 uuid; m3 uuid; res uuid;
  n int; s text; j jsonb;
begin
  -- Puan fonksiyonu
  r := r || ('S1 same text, same spot, same category: ' || round(private.duplicate_score(0, true, 'Yolda büyük bir çukur var', 'Yolda büyük bir çukur var')::numeric, 3) || ' (expect 1)');
  r := r || ('S2 same category, unrelated text: ' || round(private.duplicate_score(0, true, 'Yolda çukur', 'Gece müzik sesi')::numeric, 3) || ' (expect 0.70, below 0.78)');
  r := r || ('S3 different category, same text: ' || round(private.duplicate_score(0, false, 'Yolda çukur', 'Yolda çukur')::numeric, 3) || ' (expect 0.75, below 0.78)');
  r := r || ('S4 Turkish suffixes: ' || round(private.text_overlap('ÇUKUR büyük', 'çukurdan büyükçe')::numeric, 3) || ' (expect 1)');

  -- Kesinti bölgesi
  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by, area)
  values ('water', 'istinye', 'Bölgesel su kesintisi testi.', now(), now() + interval '2 hours', murat, inside::extensions.geometry)
  returning id into o1;
  select to_jsonb(o.area) ->> 'type' into s from public.outages o where id = o1;
  r := r || ('A1 area reads as GeoJSON: ' || coalesce(s, 'null') || ' (expect MultiPolygon)');
  begin
    insert into public.outages (type, neighbourhood_id, description, starts_at, created_by, area)
    values ('power', 'istinye', 'Sınır dışı alan testi.', now(), murat, outside::extensions.geometry);
    r := r || 'A2 FAIL area outside neighbourhood accepted'::text;
  exception when others then r := r || ('A2 ok: ' || sqlerrm);
  end;
  update public.outages set area = null where id = o1;
  r := r || 'A3 ok: manager clears area'::text;
  j := public.close_outage(o1);
  r := r || ('A4 close_outage returns area key: ' || (j ? 'area')::text);
  begin
    insert into public.outages (type, neighbourhood_id, description, starts_at, created_by, closed_at)
    values ('power', 'istinye', 'Kapanış alanı testi.', now(), murat, now());
    r := r || 'A5 FAIL client wrote closed_at'::text;
  exception when others then r := r || ('A5 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  -- Mükerrer kayıt
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'road', 'Yolda büyük bir çukur var', lat0, lng0, 'istinye') returning id into p1;
  begin
    insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, cancelled_at)
    values (elif, 'road', 'İptal alanı yazma denemesi', lat0, lng0, 'istinye', now());
    r := r || 'D0 FAIL client wrote cancelled_at'::text;
  exception when others then r := r || ('D0 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'road', 'Yolda büyük çukur oluşmuş', lat0 + 0.0001, lng0, 'istinye') returning id into p2;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'noise', 'Yolda büyük bir çukur var', lat0, lng0, 'istinye') returning id into p3;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'road', 'Yolda büyük bir çukur var', lat0 + 0.0004, lng0, 'istinye') returning id into p4;
  select string_agg(coalesce(duplicate_of::text, 'null'), ',' order by created_at) into s
  from public.problems where id in (p2, p3, p4);
  r := r || ('D1 p2 grouped, p3 (other category) and p4 (44 m) apart: '
    || case when (select duplicate_of from public.problems where id = p2) = p1
             and (select duplicate_of from public.problems where id = p3) is null
             and (select duplicate_of from public.problems where id = p4) is null then 'ok' else 'FAIL ' || s end);
  select count(*) into n from public.problems where id = p2 and duplicate_of = p1;
  r := r || ('D2 resident can read duplicate_of: ' || n || ' (expect 1)');
  begin
    perform public.split_duplicate(p2);
    r := r || 'D3 FAIL resident split'::text;
  exception when others then r := r || ('D3 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  j := public.split_duplicate(p2);
  r := r || ('D4 split: ' || case when j->>'duplicate_of' is null and not (j ? 'duplicate_locked') then 'ok' else 'FAIL ' || j::text end);
  begin
    perform public.split_duplicate(p2);
    r := r || 'D5 FAIL split twice'::text;
  exception when others then r := r || ('D5 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  -- Çözülmüş başa yeni kayıt bağlanmaz
  update public.problems set status = 'resolved', resolved_at = now() where id = p1;
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'road', 'Yolda büyük bir çukur var yine', lat0, lng0 + 0.00005, 'istinye') returning id into p5;
  select duplicate_of::text into s from public.problems where id = p5;
  r := r || ('D6 resolved head takes no members: ' || case when s is null or s <> p1::text then 'ok' else 'FAIL' end);
  execute 'reset role';

  -- Grubun başı iptal edilince en eski üye başa geçer
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'lighting', 'Sokak lambası yanmıyor karanlık', 41.1160, 29.0500, 'istinye') returning id into h;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'lighting', 'Sokak lambası yanmıyor', 41.1160, 29.0500, 'istinye') returning id into m1;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'lighting', 'Lamba yanmıyor sokak karanlık', 41.1160, 29.0500, 'istinye') returning id into m2;
  execute 'reset role';
  select count(*) into n from public.problems where duplicate_of = h;
  r := r || ('D7 two members under head: ' || n || ' (expect 2)');
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.cancel_problem(h);
  execute 'reset role';
  r := r || ('D8 promotion: '
    || case when (select duplicate_of from public.problems where id = m1) is null
             and (select duplicate_of from public.problems where id = m2) = m1 then 'ok' else 'FAIL' end);

  -- Grubun başı onaylanınca üyeler de çözülür
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'waste', 'Konteyner taşıyor çöpler sokakta', 41.1129, 29.0510, 'istinye') returning id into h2;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (can, 'waste', 'Konteyner taşıyor', 41.1129, 29.0510, 'istinye') returning id into m3;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  j := public.submit_resolution(h2, 'Konteyner boşaltıldı, ikinci konteyner kondu.', null, 'Fotoğraf test ortamında yok.');
  res := (j->>'id')::uuid;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', deniz, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.review_resolution(res, true, null);
  execute 'reset role';
  select status::text || '|' || coalesce(response, '') into s from public.problems where id = m3;
  r := r || ('D9 member resolved with head: ' || case when s like 'resolved|Konteyner boşaltıldı%' then 'ok' else 'FAIL ' || s end);
  select count(*) into n from public.problem_updates where problem_id = m3 and status = 'resolved';
  r := r || ('D10 member history has resolved entry: ' || n || ' (expect 1)');

  raise exception 'TEST RESULTS:%', E'\n' || array_to_string(r, E'\n');
end;
$t$;
