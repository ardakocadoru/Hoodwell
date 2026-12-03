-- Faz 2 · Push bildirim (sözleşme bölüm 7, HW-RES-001 TR-06)
-- Olaylar private.push_outbox kuyruğuna yazılır; pg_cron her dakika kuyruğu Expo Push API'ye gönderir (pg_net).
-- Gizli anahtar gerekmez: Expo, uygulamanın kendi push token'larıyla kimlik doğrulaması olmadan bildirim kabul eder.
-- Bildirim metninde kişisel veri ve açıklama yer almaz; yalnızca olay türü ve mahalle adı.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Cihaz token'ları
-- ---------------------------------------------------------------------------

create table public.user_push_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  token        text not null unique check (token ~ '^Expo(nent)?PushToken\[[^\]]+\]$'),
  platform     text not null check (platform in ('ios', 'android')),
  locale       text not null default 'tr' check (locale in ('tr', 'en')),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index user_push_tokens_user_idx on public.user_push_tokens (user_id);

alter table public.user_push_tokens enable row level security;
revoke all on public.user_push_tokens from anon, authenticated;
grant select (id, token, platform, locale, created_at, last_seen_at) on public.user_push_tokens to authenticated;

create policy "read own push tokens"
  on public.user_push_tokens for select to authenticated
  using (user_id = (select auth.uid()));

-- Uygulama her açılışta çağırır. Aynı cihaz başka hesapla giriş yaptıysa token yeni hesaba geçer.
create or replace function public.register_push_token(p_token text, p_platform text, p_locale text default 'tr')
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_member() then
    raise exception 'Hesabınıza bağlı bir mahalle profili bulunamadı.' using errcode = '42501';
  end if;

  insert into public.user_push_tokens (user_id, token, platform, locale)
  values ((select auth.uid()), p_token, p_platform, coalesce(nullif(p_locale, ''), 'tr'))
  on conflict (token) do update set
    user_id      = excluded.user_id,
    platform     = excluded.platform,
    locale       = excluded.locale,
    last_seen_at = now();
end;
$$;

-- Çıkışta çağrılır; yalnızca kendi token'ını silebilir.
create or replace function public.unregister_push_token(p_token text)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.user_push_tokens where token = p_token and user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Kuyruk
-- ---------------------------------------------------------------------------

create table private.push_outbox (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users on delete cascade,
  kind       text not null,
  data       jsonb not null,
  title_tr   text not null,
  body_tr    text not null,
  title_en   text not null,
  body_en    text not null,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);

create index push_outbox_pending_idx on private.push_outbox (id) where sent_at is null;

-- Gönderilen her istek, yanıttaki hatalı token'ları silebilmek için token sırasıyla saklanır.
create table private.push_requests (
  request_id bigint primary key,
  tokens     text[] not null,
  created_at timestamptz not null default now(),
  checked_at timestamptz
);

revoke all on private.push_outbox, private.push_requests from public, anon, authenticated;

create or replace function private.enqueue_push(
  p_users uuid[],
  p_kind text,
  p_data jsonb,
  p_title_tr text, p_body_tr text,
  p_title_en text, p_body_en text
)
returns void
language sql security definer set search_path = ''
as $$
  insert into private.push_outbox (user_id, kind, data, title_tr, body_tr, title_en, body_en)
  select distinct u, p_kind, p_data, p_title_tr, p_body_tr, p_title_en, p_body_en
  from unnest(p_users) as u
  where u is not null;
$$;

create or replace function private.neighbourhood_name(p_id text)
returns text
language sql stable security definer set search_path = ''
as $$
  select name from public.neighbourhoods where id = p_id;
$$;

-- ---------------------------------------------------------------------------
-- Olaylar
-- ---------------------------------------------------------------------------

-- Kesinti yayımlandı: kayıt adresi o mahallede olan sakinler (kesintiyi giren yetkili hariç).
create or replace function private.push_on_outage()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_hood text := private.neighbourhood_name(new.neighbourhood_id);
  v_tr text := case when new.type = 'water' then 'Su kesintisi' else 'Elektrik kesintisi' end;
  v_en text := case when new.type = 'water' then 'Water outage' else 'Power outage' end;
begin
  perform private.enqueue_push(
    array(select id from public.profiles where neighbourhood_id = new.neighbourhood_id and id <> new.created_by),
    'outage', jsonb_build_object('type', 'outage', 'id', new.id),
    v_tr || ' · ' || v_hood, 'Mahallende bir kesinti duyuruldu. Saatleri görmek için dokun.',
    v_en || ' · ' || v_hood, 'An outage was announced for your area. Tap to see the times.'
  );
  return new;
end;
$$;

create trigger push_on_outage
after insert on public.outages
for each row execute function private.push_on_outage();

-- Bildirimin durumu değişti: bildirimi açan kişi. İlk "Açık" satırı ve Açık'a geri alma bildirim göndermez.
create or replace function private.push_on_problem_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if new.status not in ('in_review', 'resolved') then
    return new;
  end if;

  select created_by into v_owner from public.problems where id = new.problem_id and cancelled_at is null;

  if new.status = 'in_review' then
    perform private.enqueue_push(
      array[v_owner], 'problem', jsonb_build_object('type', 'problem', 'id', new.problem_id),
      'Bildirimin incelemede', 'Yetkililer bildirimini incelemeye aldı.',
      'Your report is in review', 'Staff have started reviewing your report.'
    );
  else
    perform private.enqueue_push(
      array[v_owner], 'problem', jsonb_build_object('type', 'problem', 'id', new.problem_id),
      'Bildirimin çözüldü', 'Çözüm açıklamasını görmek için dokun.',
      'Your report was resolved', 'Tap to see what was done.'
    );
  end if;
  return new;
end;
$$;

create trigger push_on_problem_update
after insert on public.problem_updates
for each row execute function private.push_on_problem_update();

-- Çözüm onaya gönderildi: o mahallenin kontrol yetkilileri (gönderen hariç).
-- Çözüm reddedildi: gönderen problem yöneticisi.
create or replace function private.push_on_resolution()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_hood text := private.neighbourhood_name(new.neighbourhood_id);
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform private.enqueue_push(
      array(
        select user_id from public.staff_roles
        where role = 'problem_reviewer' and neighbourhood_id = new.neighbourhood_id and user_id <> new.submitted_by
      ),
      'resolution', jsonb_build_object('type', 'resolution', 'problemId', new.problem_id),
      'Onay bekleyen çözüm · ' || v_hood, 'Bir çözüm onayına gönderildi.',
      'Resolution awaiting approval · ' || v_hood, 'A resolution was sent for your approval.'
    );
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'rejected' then
    perform private.enqueue_push(
      array[new.submitted_by], 'resolution', jsonb_build_object('type', 'resolution', 'problemId', new.problem_id),
      'Çözüm reddedildi · ' || v_hood, 'Kontrol yetkilisinin gerekçesini görmek için dokun.',
      'Resolution rejected · ' || v_hood, 'Tap to see the reviewer’s reason.'
    );
  end if;
  return new;
end;
$$;

create trigger push_on_resolution
after insert or update of status on public.problem_resolutions
for each row execute function private.push_on_resolution();

-- ---------------------------------------------------------------------------
-- Gönderim
-- ---------------------------------------------------------------------------

-- Önceki isteklerin yanıtlarındaki "DeviceNotRegistered" token'larını ve 60 gündür görülmeyen token'ları siler.
create or replace function private.prune_push_tokens()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_req record;
  v_ticket record;
begin
  for v_req in
    select q.request_id, q.tokens, r.content::jsonb as body
    from private.push_requests q
    join net._http_response r on r.id = q.request_id
    where q.checked_at is null and r.status_code = 200
  loop
    for v_ticket in
      select t.value, t.ordinality
      from jsonb_array_elements(coalesce(v_req.body -> 'data', '[]'::jsonb)) with ordinality as t(value, ordinality)
    loop
      if v_ticket.value -> 'details' ->> 'error' = 'DeviceNotRegistered' then
        delete from public.user_push_tokens where token = v_req.tokens[v_ticket.ordinality];
      end if;
    end loop;
    update private.push_requests set checked_at = now() where request_id = v_req.request_id;
  end loop;

  delete from private.push_requests where created_at < now() - interval '1 day';
  delete from public.user_push_tokens where last_seen_at < now() - interval '60 days';
end;
$$;

-- Kuyruktaki en fazla 100 iletiyi tek istekte Expo'ya gönderir. Token'ı olmayan kullanıcının iletisi atlanır.
create or replace function private.dispatch_push()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids bigint[];
  v_messages jsonb;
  v_tokens text[];
  v_request bigint;
begin
  select array_agg(id) into v_ids
  from (select id from private.push_outbox where sent_at is null order by id limit 100 for update skip locked) o;

  if v_ids is null then
    return 0;
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', case when t.locale = 'en' then o.title_en else o.title_tr end,
      'body', case when t.locale = 'en' then o.body_en else o.body_tr end,
      'data', o.data,
      'sound', 'default'
    ) order by o.id, t.token), '[]'::jsonb),
    coalesce(array_agg(t.token order by o.id, t.token), '{}')
  into v_messages, v_tokens
  from private.push_outbox o
  join public.user_push_tokens t on t.user_id = o.user_id
  where o.id = any (v_ids);

  if jsonb_array_length(v_messages) > 0 then
    v_request := net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
      timeout_milliseconds := 10000
    );
    insert into private.push_requests (request_id, tokens) values (v_request, v_tokens);
  end if;

  update private.push_outbox set sent_at = now() where id = any (v_ids);
  delete from private.push_outbox where sent_at < now() - interval '7 days';
  return jsonb_array_length(v_messages);
end;
$$;

create or replace function private.run_push()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.prune_push_tokens();
  perform private.dispatch_push();
end;
$$;

select cron.schedule('hoodwell-push', '* * * * *', 'select private.run_push()');

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

revoke all on function private.enqueue_push(uuid[], text, jsonb, text, text, text, text) from public, anon, authenticated;
revoke all on function private.neighbourhood_name(text) from public, anon, authenticated;
revoke all on function private.push_on_outage() from public, anon, authenticated;
revoke all on function private.push_on_problem_update() from public, anon, authenticated;
revoke all on function private.push_on_resolution() from public, anon, authenticated;
revoke all on function private.prune_push_tokens() from public, anon, authenticated;
revoke all on function private.dispatch_push() from public, anon, authenticated;
revoke all on function private.run_push() from public, anon, authenticated;

revoke all on function public.register_push_token(text, text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;
