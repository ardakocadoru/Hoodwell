-- 0009 kabul testi (push kuyruğu). SQL Editor'de çalıştırın; sonunda her şey geri alınır, hiçbir bildirim gönderilmez.
do $t$
declare
  elif  uuid := '6f1c2a4e-0001-4a8a-9d1e-000000000001';
  selin uuid := '6f1c2a4e-0002-4a8a-9d1e-000000000002';
  murat uuid := '6f1c2a4e-0003-4a8a-9d1e-000000000003';
  can   uuid := '6f1c2a4e-0004-4a8a-9d1e-000000000004';
  deniz uuid := '6f1c2a4e-0005-4a8a-9d1e-000000000005';
  r text[] := '{}';
  p1 uuid; n int; s text;
begin
  delete from private.push_outbox;

  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.register_push_token('ExponentPushToken[test-elif]', 'ios', 'en');
  begin
    perform public.register_push_token('not-a-token', 'ios', 'tr');
    r := r || 'P1 FAIL invalid token accepted'::text;
  exception when others then r := r || ('P1 ok: ' || sqlerrm);
  end;
  select count(*) into n from public.user_push_tokens;
  r := r || ('P2 own tokens visible: ' || n || ' (expect 1)');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.user_push_tokens;
  r := r || ('P3 others'' tokens hidden: ' || n || ' (expect 0)');
  perform public.unregister_push_token('ExponentPushToken[test-elif]');
  execute 'reset role';
  select count(*) into n from public.user_push_tokens where token = 'ExponentPushToken[test-elif]';
  r := r || ('P4 cannot remove another user''s token: ' || n || ' (expect 1)');

  perform set_config('request.jwt.claims', json_build_object('sub', murat, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.outages (type, neighbourhood_id, description, starts_at, created_by)
  values ('power', 'istinye', 'Push testi için kesinti.', now(), murat);
  execute 'reset role';
  select count(*) into n from private.push_outbox where kind = 'outage' and user_id = elif;
  r := r || ('P5 outage queued for İstinye resident: ' || n || ' (expect 1)');
  select count(*) into n from private.push_outbox where kind = 'outage' and user_id in (murat, can);
  r := r || ('P6 not queued for other neighbourhoods: ' || n || ' (expect 0)');

  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'park', 'Push testi için bildirim metni.', 41.1160, 29.0500, 'istinye') returning id into p1;
  execute 'reset role';
  select count(*) into n from private.push_outbox where kind = 'problem';
  r := r || ('P7 no push for the reporter''s own new report: ' || n || ' (expect 0)');

  perform set_config('request.jwt.claims', json_build_object('sub', selin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.submit_resolution(p1, 'Bank tamir edildi, tahtalar değişti.', null, 'Fotoğraf test ortamında yok.');
  execute 'reset role';
  select count(*) into n from private.push_outbox where kind = 'problem' and user_id = elif and data ->> 'id' = p1::text;
  r := r || ('P8 reporter told it is in review: ' || n || ' (expect 1)');
  select count(*) into n from private.push_outbox where kind = 'resolution' and user_id = deniz;
  r := r || ('P9 reviewer told a resolution waits: ' || n || ' (expect 1)');
  select count(*) into n from private.push_outbox where kind = 'resolution' and user_id = selin;
  r := r || ('P10 submitter not told about own submission: ' || n || ' (expect 0)');
  select title_en into s from private.push_outbox where kind = 'problem' and user_id = elif limit 1;
  r := r || ('P11 English text: ' || coalesce(s, 'null'));

  n := private.dispatch_push();
  r := r || ('P12 messages sent to devices with a token: ' || n || ' (expect 2: outage + in review for Elif)');
  select count(*) into n from private.push_outbox where sent_at is null;
  r := r || ('P13 queue drained: ' || n || ' (expect 0)');
  select count(*) into n from private.push_requests;
  r := r || ('P14 request recorded for token cleanup: ' || n || ' (expect 1)');

  raise exception 'TEST RESULTS:%', E'\n' || array_to_string(r, E'\n');
end;
$t$;
