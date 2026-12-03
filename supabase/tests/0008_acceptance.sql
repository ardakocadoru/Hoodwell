-- 0008 kabul testi (100 m sınırı, yönetici rol yönetimi). SQL Editor'de çalıştırın; sonunda her şey geri alınır.
do $t$
declare
  elif uuid := '6f1c2a4e-0001-4a8a-9d1e-000000000001';
  can  uuid := '6f1c2a4e-0004-4a8a-9d1e-000000000004';
  cats text[] := array['road', 'lighting', 'waste', 'water', 'park', 'traffic'];
  r text[] := '{}';
  n int; i int;
begin
  -- 100 m içinde saatte 5
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  for i in 1..5 loop
    insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
    values (elif, cats[i]::public.problem_category, 'Sınır testi bildirimi numara ' || i, 41.1145 + i * 0.00005, 29.0525, 'istinye');
  end loop;
  begin
    insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
    values (elif, 'traffic', 'Altıncı yakın bildirim denemesi', 41.1146, 29.0525, 'istinye');
    r := r || 'R1 FAIL sixth report within 100 m accepted'::text;
  exception when others then r := r || ('R1 ok: ' || sqlerrm);
  end;
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values (elif, 'other', 'Uzaktaki bildirim yine kabul edilmeli', 41.1160, 29.0500, 'istinye');
  r := r || 'R2 ok: report 300 m away accepted'::text;
  execute 'reset role';

  -- Yönetici olmayan rol veremez
  perform set_config('request.jwt.claims', json_build_object('sub', can, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.admin_set_staff_role('emirgan@hoodwell.test', 'problem_reviewer', 'emirgan', true);
    r := r || 'A1 FAIL non-admin granted a role'::text;
  exception when others then r := r || ('A1 ok: ' || sqlerrm);
  end;
  begin
    perform * from public.admin_list_staff();
    r := r || 'A2 FAIL non-admin listed staff'::text;
  exception when others then r := r || ('A2 ok: ' || sqlerrm);
  end;
  begin
    execute 'select count(*) from private.admins';
    r := r || 'A3 FAIL admins table readable'::text;
  exception when others then r := r || ('A3 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  -- Yönetici rol verir ve alır; her değişiklik kayıt altına alınır
  insert into private.admins (user_id) values (elif);
  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.admin_set_staff_role('EMIRGAN@hoodwell.test', 'problem_reviewer', 'emirgan', true);
  select count(*) into n from public.admin_list_staff() s where s.email = 'emirgan@hoodwell.test' and s.role = 'problem_reviewer';
  r := r || ('A4 granted and listed: ' || n || ' (expect 1)');
  perform public.admin_set_staff_role('emirgan@hoodwell.test', 'problem_reviewer', 'emirgan', false);
  select count(*) into n from public.admin_list_staff() s where s.email = 'emirgan@hoodwell.test';
  r := r || ('A5 revoked: ' || n || ' (expect 0)');
  begin
    perform public.admin_set_staff_role('yok@hoodwell.test', 'problem_reviewer', 'emirgan', true);
    r := r || 'A6 FAIL unknown email accepted'::text;
  exception when others then r := r || ('A6 ok: ' || sqlerrm);
  end;
  execute 'reset role';
  select count(*) into n from private.staff_role_audit where target = can;
  r := r || ('A7 audit rows: ' || n || ' (expect 2)');

  raise exception 'TEST RESULTS:%', E'\n' || array_to_string(r, E'\n');
end;
$t$;
