-- 0010 kabul testi (Muhtar kaynak araması ve erişim). SQL Editor'de çalıştırın; sonunda her şey geri alınır.
do $t$
declare
  elif uuid := '6f1c2a4e-0001-4a8a-9d1e-000000000001';
  r text[] := '{}';
  n int; s text;
begin
  select string_agg(topic, ' | ') into s from (select topic from public.search_muhtar_sources('Bildirimimi nasıl iptal ederim?', 2)) x;
  r := r || ('M1 cancel question → ' || coalesce(s, 'none'));
  select string_agg(topic, ' | ') into s from (select topic from public.search_muhtar_sources('Elektrik kesintisi ne zaman biter', 2)) x;
  r := r || ('M2 outage question → ' || coalesce(s, 'none'));
  select string_agg(topic, ' | ') into s from (select topic from public.search_muhtar_sources('fotoğrafımda yüzler görünür mü', 2)) x;
  r := r || ('M3 photo question → ' || coalesce(s, 'none'));
  select count(*) into n from public.search_muhtar_sources('ve ile bu', 4);
  r := r || ('M4 stopwords only: ' || n || ' (expect 0)');

  perform set_config('request.jwt.claims', json_build_object('sub', elif, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform * from public.search_muhtar_sources('kesinti', 4);
    r := r || 'M5 FAIL client can call search directly'::text;
  exception when others then r := r || ('M5 ok: ' || sqlerrm);
  end;
  select count(*) into n from public.muhtar_sources;
  r := r || ('M6 member reads source list: ' || n || ' (expect 7)');
  begin
    execute 'select content from public.muhtar_sources limit 1';
    r := r || 'M7 FAIL source content readable by clients'::text;
  exception when others then r := r || ('M7 ok: ' || sqlerrm);
  end;
  begin
    insert into public.muhtar_questions (user_id, question, status) values (elif, 'deneme', 'answered');
    r := r || 'M8 FAIL client wrote question log'::text;
  exception when others then r := r || ('M8 ok: ' || sqlerrm);
  end;
  execute 'reset role';

  raise exception 'TEST RESULTS:%', E'\n' || array_to_string(r, E'\n');
end;
$t$;
