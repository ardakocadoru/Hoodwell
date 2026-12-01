-- 0006 kabul testi. Migration ile aynı işlemde çalışır ve sonunda bilerek hata fırlatır:
-- sonuçlar hata mesajında döner, her şey geri alınır.
do $t$
declare
  elif  uuid := '6f1c2a4e-0001-4a8a-9d1e-000000000001';
  selin uuid := '6f1c2a4e-0002-4a8a-9d1e-000000000002';
  murat uuid := '6f1c2a4e-0003-4a8a-9d1e-000000000003';
  can   uuid := '6f1c2a4e-0004-4a8a-9d1e-000000000004';
  r text[] := '{}';
  p1 uuid; p2 uuid; p3 uuid; p4 uuid; p5 uuid; o1 uuid;
  res1 uuid; res2 uuid; res3 uuid;
  n int; s text; j jsonb;
begin
  insert into public.staff_roles values (murat, 'problem_reviewer', 'istinye'), (selin, 'problem_reviewer', 'istinye');

  -- Elif bildirim açar
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'road', 'Test çukuru: kaldırımda derin bir çukur var.', 41.1145, 29.0525, 'istinye') returning id into p1;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'waste', 'İptal testi için açılan bildirim metni.', 41.1146, 29.0526, 'istinye') returning id into p2;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'lighting', 'Geri alma testi için açılan bildirim.', 41.1147, 29.0527, 'istinye') returning id into p3;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'park', 'Fotoğraf testi için açılan bildirim metni.', 41.1148, 29.0528, 'istinye') returning id into p4;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'road', 'Çözüm fotoğrafı testi için bildirim metni.', 41.1149, 29.0529, 'istinye') returning id into p5;
  execute 'reset role';

  -- T1 Selin doğrudan Çözüldü yapamaz
  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.update_problem_status(p1, 'resolved', 'not');
    r := r || 'T1 FAIL direct resolve allowed'::text;
  exception when others then r := r || ('T1 ok: ' || sqlerrm);
  end;

  -- T2 kanıtsız gönderim reddedilir
  begin
    perform public.submit_resolution(p1, 'Ekip çukuru asfaltla kapattı.', null, null);
    r := r || 'T2 FAIL no evidence accepted'::text;
  exception when others then r := r || ('T2 ok: ' || sqlerrm);
  end;

  -- T3 gerekçeli gönderim kabul edilir, kayıt İncelemede olur
  j := public.submit_resolution(p1, 'Ekip çukuru asfaltla kapattı.', null, 'Gece çalışması, ışık yetersizdi.');
  res1 := (j->>'id')::uuid;
  select status::text into s from public.problems where id = p1;
  r := r || ('T3 ' || case when s = 'in_review' and j->>'status' = 'pending' then 'ok' else 'FAIL ' || s end);

  -- T4 ikinci bekleyen gönderim reddedilir
  begin
    perform public.submit_resolution(p1, 'Tekrar gönderim denemesi.', null, 'Gerekçe metni burada.');
    r := r || 'T4 FAIL second pending'::text;
  exception when others then r := r || ('T4 ok: ' || sqlerrm);
  end;

  -- T5 bekleyen gönderim varken Açık'a geri alınamaz
  begin
    perform public.update_problem_status(p1, 'open', null);
    r := r || 'T5 FAIL revert with pending'::text;
  exception when others then r := r || ('T5 ok: ' || sqlerrm);
  end;

  -- T6 gönderen kendi çözümünü onaylayamaz
  begin
    perform public.review_resolution(res1, true, null);
    r := r || 'T6 FAIL self approval'::text;
  exception when others then r := r || ('T6 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  -- T7 sakin onay kuyruğunu göremez; created_by kapalı
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.problem_resolutions;
  r := r || ('T7 ' || case when n = 0 then 'ok' else 'FAIL resident sees ' || n end);
  begin
    execute 'select created_by from public.problems limit 1';
    r := r || 'T7b FAIL created_by readable'::text;
  exception when others then r := r || ('T7b ok: ' || sqlerrm);
  end;
  execute 'reset role';

  -- T8 bildirimi açan kişi kontrol yetkisi olsa da onaylayamaz
  insert into public.staff_roles values (elif, 'problem_reviewer', 'istinye');
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.review_resolution(res1, true, null);
    r := r || 'T8 FAIL reporter approval'::text;
  exception when others then r := r || ('T8 ok: ' || sqlerrm);
  end;
  execute 'reset role';
  delete from public.staff_roles where user_id = elif and role = 'problem_reviewer';

  -- T9 gerekçesiz ret reddedilir, gerekçeli ret kabul edilir; kayıt İncelemede kalır
  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.review_resolution(res1, false, null);
    r := r || 'T9 FAIL reject without reason'::text;
  exception when others then r := r || ('T9 ok: ' || sqlerrm);
  end;
  j := public.review_resolution(res1, false, 'Fotoğraf olmadan kabul edilemez, yerinde kontrol edin.');
  select status::text into s from public.problems where id = p1;
  r := r || ('T9b ' || case when j->>'status' = 'rejected' and s = 'in_review' then 'ok' else 'FAIL ' || s end);
  execute 'reset role';

  -- T10 düzeltip yeniden gönderim, onay; geçmiş korunur
  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  j := public.submit_resolution(p1, 'Çukur asfaltlandı, ekip ertesi gün tekrar kontrol etti.', null, 'Gece çalışması, fotoğraf çekilemedi.');
  res2 := (j->>'id')::uuid;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  j := public.review_resolution(res2, true, null);
  begin
    perform public.review_resolution(res2, true, null);
    r := r || 'T10b FAIL double review'::text;
  exception when others then r := r || ('T10b ok: ' || sqlerrm);
  end;
  execute 'reset role';
  select status::text || '|' || coalesce(response, '') into s from public.problems where id = p1;
  select count(*) into n from public.problem_resolutions where problem_id = p1;
  r := r || ('T10 ' || case when s like 'resolved|Çukur asfaltlandı%' and n = 2 then 'ok' else 'FAIL ' || s || ' n=' || n end);

  -- T11 sakin geçmişte açık, inceleme ve çözüldü görür; red bilgisini görmez
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select string_agg(status::text, ',' order by created_at, status) into s from public.problem_updates where problem_id = p1;
  r := r || ('T11 ' || s);
  execute 'reset role';

  -- T12 iptal: başkası iptal edemez, sahibi edebilir, sonra kimse göremez
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.cancel_problem(p2);
    r := r || 'T12 FAIL others can cancel'::text;
  exception when others then r := r || ('T12 ok: ' || sqlerrm);
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.cancel_problem(p2);
  begin
    perform public.cancel_problem(p1);
    r := r || 'T12c FAIL resolved cancelled'::text;
  exception when others then r := r || ('T12c ok: ' || sqlerrm);
  end;
  select count(*) into n from public.my_problem_ids() x where x = p2;
  r := r || ('T12d ' || case when n = 0 then 'ok' else 'FAIL still in mine' end);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.problems where id = p2;
  r := r || ('T12b ' || case when n = 0 then 'ok' else 'FAIL cancelled visible' end);
  select count(*) into n from public.nearby_open_problems(41.1146, 29.0526, 50) x where x.id = p2;
  r := r || ('T12e ' || case when n = 0 then 'ok' else 'FAIL cancelled in nearby' end);
  execute 'reset role';

  -- T13 İncelemede → Açık geri alma
  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.update_problem_status(p3, 'in_review', null);
  perform public.update_problem_status(p3, 'open', 'Yanlışlıkla incelemeye alındı.');
  select status::text into s from public.problems where id = p3;
  r := r || ('T13 ' || case when s = 'open' then 'ok' else 'FAIL ' || s end);
  execute 'reset role';

  -- T14 problem fotoğrafı: sahibi kendi klasörüne yükler ve bağlar; başkası yükleyemez; diğer üye görür
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into storage.objects (bucket_id, name, owner_id) values ('problem-evidence', p4 || '/a.jpg', elif::text);
  j := public.attach_problem_photo(p4, p4 || '/a.jpg');
  r := r || ('T14 ' || case when j->>'storage_path' = p4 || '/a.jpg' then 'ok' else 'FAIL' end);
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('problem-evidence', p1 || '/b.jpg', elif::text);
    r := r || 'T14b FAIL upload to non-open problem'::text;
  exception when others then r := r || ('T14b ok: ' || sqlerrm);
  end;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('problem-evidence', 'free/b.jpg', elif::text);
    r := r || 'T14c FAIL arbitrary folder'::text;
  exception when others then r := r || ('T14c ok: ' || sqlerrm);
  end;
  insert into storage.objects (bucket_id, name, owner_id) values ('problem-evidence', p4 || '/b.jpg', elif::text), ('problem-evidence', p4 || '/c.jpg', elif::text), ('problem-evidence', p4 || '/d.jpg', elif::text);
  perform public.attach_problem_photo(p4, p4 || '/b.jpg');
  perform public.attach_problem_photo(p4, p4 || '/c.jpg');
  begin
    perform public.attach_problem_photo(p4, p4 || '/d.jpg');
    r := r || 'T14d FAIL fourth photo'::text;
  exception when others then r := r || ('T14d ok: ' || sqlerrm);
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id = 'problem-evidence' and name like p4 || '/%';
  r := r || ('T14e member sees attached photos: ' || n || ' (expect 3)');
  select count(*) into n from public.problem_photos where problem_id = p4;
  r := r || ('T14f photo rows: ' || n || ' (expect 3)');
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('problem-evidence', p4 || '/x.jpg', can::text);
    r := r || 'T14g FAIL non-owner upload'::text;
  exception when others then r := r || ('T14g ok: ' || sqlerrm);
  end;
  execute 'reset role';

  -- T15 çözüm fotoğrafı: görevli yükler; onaya kadar sakin göremez, onaydan sonra görür
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('resolution-evidence', p5 || '/r.jpg', elif::text);
    r := r || 'T15a FAIL resident uploads resolution photo'::text;
  exception when others then r := r || ('T15a ok: ' || sqlerrm);
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into storage.objects (bucket_id, name, owner_id) values ('resolution-evidence', p5 || '/r.jpg', selin::text);
  begin
    perform public.submit_resolution(p5, 'Kaldırım onarıldı.', p1 || '/r.jpg', null);
    r := r || 'T15b FAIL foreign path'::text;
  exception when others then r := r || ('T15b ok: ' || sqlerrm);
  end;
  j := public.submit_resolution(p5, 'Kaldırım onarıldı.', p5 || '/r.jpg', null);
  res3 := (j->>'id')::uuid;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id = 'resolution-evidence' and name = p5 || '/r.jpg';
  r := r || ('T15c ' || case when n = 0 then 'ok' else 'FAIL pending photo visible' end);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id = 'resolution-evidence' and name = p5 || '/r.jpg';
  r := r || ('T15d ' || case when n = 1 then 'ok' else 'FAIL reviewer cannot see photo' end);
  perform public.review_resolution(res3, true, null);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id = 'resolution-evidence' and name = p5 || '/r.jpg';
  select resolution_photo_path into s from public.problems where id = p5;
  r := r || ('T15e ' || case when n = 1 and s = p5 || '/r.jpg' then 'ok' else 'FAIL n=' || n || ' path=' || coalesce(s, 'null') end);
  execute 'reset role';

  -- T16 kesinti: kapatma, ikinci kapatma, yetkisiz silme, yetkili silme, kapalı alan doğrudan değişmez
  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by)
  values ('water', 'istinye', 'Test kesintisi açıklaması.', now() - interval '1 hour', now() + interval '2 hours', murat) returning id into o1;
  j := public.close_outage(o1);
  r := r || ('T16 ' || case when j->>'closed_at' is not null and j ? 'created_by' = false then 'ok' else 'FAIL ' || j::text end);
  begin
    perform public.close_outage(o1);
    r := r || 'T16b FAIL double close'::text;
  exception when others then r := r || ('T16b ok: ' || sqlerrm);
  end;
  begin
    update public.outages set closed_at = null where id = o1;
    r := r || 'T16c FAIL closed_at writable'::text;
  exception when others then r := r || ('T16c ok: ' || sqlerrm);
  end;
  update public.outages set ends_at = now() + interval '3 hours' where id = o1;
  r := r || 'T16d ok: ends_at still editable'::text;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.outages where id = o1 and closed_at is not null;
  r := r || ('T16e ' || case when n = 1 then 'ok' else 'FAIL resident cannot see closed outage' end);
  begin
    perform public.delete_outage(o1);
    r := r || 'T16f FAIL resident deletes'::text;
  exception when others then r := r || ('T16f ok: ' || sqlerrm);
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.delete_outage(o1);
  execute 'reset role';
  select count(*) into n from public.outages where id = o1;
  r := r || ('T16g ' || case when n = 0 then 'ok' else 'FAIL not deleted' end);

  raise exception 'TEST RESULTS:%', E'\n' || array_to_string(r, E'\n');
end;
$t$;
