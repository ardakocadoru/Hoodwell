-- Hoodwell · ilk hafta demo şeması
-- Yetki kuralları yalnızca arayüzde değil, burada (RLS + security definer RPC) uygulanır.

create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipler
-- ---------------------------------------------------------------------------

create type public.problem_status as enum ('open', 'in_review', 'resolved');
create type public.problem_category as enum (
  'road', 'lighting', 'waste', 'water', 'park', 'traffic', 'noise', 'other'
);
create type public.outage_type as enum ('water', 'power');
create type public.staff_role as enum ('outage_manager', 'problem_manager');

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

create table public.neighbourhoods (
  id        text primary key,
  name      text not null,
  district  text not null,
  center    extensions.geography(point, 4326) not null,
  boundary  extensions.geography(polygon, 4326) not null
);

create table public.profiles (
  id               uuid primary key references auth.users on delete cascade,
  full_name        text not null check (char_length(trim(full_name)) between 2 and 80),
  neighbourhood_id text not null references public.neighbourhoods,
  created_at       timestamptz not null default now()
);

-- Rol ataması yalnızca service role ile yapılır; istemcide insert/update politikası yoktur.
create table public.staff_roles (
  user_id          uuid not null references auth.users on delete cascade,
  role             public.staff_role not null,
  neighbourhood_id text not null references public.neighbourhoods,
  primary key (user_id, role, neighbourhood_id)
);

create table public.problems (
  id               uuid primary key default gen_random_uuid(),
  created_by       uuid not null default auth.uid() references auth.users,
  neighbourhood_id text not null references public.neighbourhoods,
  category         public.problem_category not null,
  description      text not null check (char_length(trim(description)) between 10 and 1000),
  lat              double precision not null check (lat between -90 and 90),
  lng              double precision not null check (lng between -180 and 180),
  location         extensions.geography(point, 4326)
                   generated always as (extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) stored,
  status           public.problem_status not null default 'open',
  response         text,
  responder_label  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  resolved_at      timestamptz
);

create index problems_location_idx on public.problems using gist (location);
create index problems_neighbourhood_status_idx on public.problems (neighbourhood_id, status);

create table public.problem_updates (
  id          uuid primary key default gen_random_uuid(),
  problem_id  uuid not null references public.problems on delete cascade,
  status      public.problem_status not null,
  note        text,
  actor_label text not null,
  created_at  timestamptz not null default now()
);

create index problem_updates_problem_idx on public.problem_updates (problem_id, created_at);

create table public.outages (
  id               uuid primary key default gen_random_uuid(),
  type             public.outage_type not null,
  neighbourhood_id text not null references public.neighbourhoods,
  description      text not null check (char_length(trim(description)) between 5 and 500),
  starts_at        timestamptz not null,
  ends_at          timestamptz,
  created_by       uuid not null default auth.uid() references auth.users,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint outages_window_check check (ends_at is null or ends_at > starts_at)
);

create index outages_neighbourhood_idx on public.outages (neighbourhood_id, starts_at desc);

-- ---------------------------------------------------------------------------
-- Yardımcı fonksiyonlar
-- ---------------------------------------------------------------------------

create or replace function public.has_staff_role(p_role public.staff_role, p_neighbourhood text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.staff_roles
    where user_id = auth.uid() and role = p_role and neighbourhood_id = p_neighbourhood
  );
$$;

create or replace function public.my_neighbourhood()
returns text
language sql stable security definer set search_path = ''
as $$
  select neighbourhood_id from public.profiles where id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Problem oluşturma: mahalleyi konumdan bulur, istemcinin durum alanlarını yok sayar
-- ---------------------------------------------------------------------------

create or replace function public.problems_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_neighbourhood text;
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.status := 'open';
    new.response := null;
    new.responder_label := null;
    new.resolved_at := null;
    new.created_at := now();
  end if;
  new.updated_at := coalesce(new.updated_at, new.created_at, now());

  select n.id into v_neighbourhood
  from public.neighbourhoods n
  where extensions.st_covers(
    n.boundary,
    extensions.st_setsrid(extensions.st_makepoint(new.lng, new.lat), 4326)::extensions.geography
  )
  limit 1;

  if v_neighbourhood is null then
    raise exception 'Seçilen konum hizmet bölgesinin dışında.' using errcode = '22023';
  end if;

  new.neighbourhood_id := v_neighbourhood;
  return new;
end;
$$;

create trigger problems_before_insert
before insert on public.problems
for each row execute function public.problems_before_insert();

create or replace function public.problems_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.problem_updates (problem_id, status, note, actor_label, created_at)
  values (new.id, 'open', null, 'Bildirim oluşturuldu', new.created_at);
  return new;
end;
$$;

create trigger problems_after_insert
after insert on public.problems
for each row execute function public.problems_after_insert();

-- ---------------------------------------------------------------------------
-- Problem yönetimi: durum güncelleme tek kapıdan geçer
-- Açık → İncelemede → Çözüldü. Çözülen kayıt silinmez, yanıt ve zaman saklanır.
-- ---------------------------------------------------------------------------

create or replace function public.update_problem_status(
  p_problem_id uuid,
  p_status public.problem_status,
  p_note text default null
)
returns public.problems
language plpgsql security definer set search_path = ''
as $$
declare
  v_problem public.problems;
  v_label   text;
  v_note    text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into v_problem from public.problems where id = p_problem_id for update;
  if not found then
    raise exception 'Bildirim bulunamadı.' using errcode = 'P0002';
  end if;

  if not public.has_staff_role('problem_manager', v_problem.neighbourhood_id) then
    raise exception 'Bu bildirimi yönetme yetkiniz yok.' using errcode = '42501';
  end if;

  if v_problem.status = 'resolved' then
    raise exception 'Çözülmüş bildirim yeniden açılamaz.' using errcode = '22023';
  end if;

  if p_status = 'open' or p_status = v_problem.status then
    raise exception 'Geçersiz durum geçişi.' using errcode = '22023';
  end if;

  if p_status = 'resolved' and v_note is null then
    raise exception 'Kapatmak için çözüm açıklaması gerekli.' using errcode = '22023';
  end if;

  select 'Problem Yönetimi · ' || split_part(full_name, ' ', 1)
  into v_label from public.profiles where id = auth.uid();

  update public.problems set
    status          = p_status,
    response        = coalesce(v_note, response),
    responder_label = coalesce(v_label, 'Problem Yönetimi'),
    updated_at      = now(),
    resolved_at     = case when p_status = 'resolved' then now() else null end
  where id = p_problem_id
  returning * into v_problem;

  insert into public.problem_updates (problem_id, status, note, actor_label)
  values (p_problem_id, p_status, v_note, coalesce(v_label, 'Problem Yönetimi'));

  return v_problem;
end;
$$;

-- 50 m içindeki açık bildirimler (birleştirme motorunun temeli)
create or replace function public.nearby_open_problems(p_lat double precision, p_lng double precision, p_radius_m integer default 50)
returns setof public.problems
language sql stable security invoker set search_path = ''
as $$
  select * from public.problems
  where status <> 'resolved'
    and extensions.st_dwithin(
      location,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      least(greatest(p_radius_m, 1), 500)
    )
  order by created_at desc
  limit 10;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger outages_touch before update on public.outages
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Satır düzeyi güvenlik
-- ---------------------------------------------------------------------------

-- Supabase varsayılan olarak tablolara geniş izin verir (TRUNCATE dahil, RLS'e tabi değil).
-- Önce hepsini kaldırıp yalnızca uygulamanın gerçekten kullandıklarını açıyoruz.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant insert on public.problems, public.outages to authenticated;
grant update on public.outages to authenticated;

alter table public.neighbourhoods  enable row level security;
alter table public.profiles        enable row level security;
alter table public.staff_roles     enable row level security;
alter table public.problems        enable row level security;
alter table public.problem_updates enable row level security;
alter table public.outages         enable row level security;

create policy "neighbourhoods are public to members"
  on public.neighbourhoods for select to authenticated using (true);

create policy "read own profile"
  on public.profiles for select to authenticated using (id = auth.uid());

-- Mahalle değiştirilemez: yalnızca ad sütununa güncelleme izni verilir.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
create policy "update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "read own staff roles"
  on public.staff_roles for select to authenticated using (user_id = auth.uid());

create policy "members read problems"
  on public.problems for select to authenticated using (true);

create policy "members create own problems"
  on public.problems for insert to authenticated with check (created_by = auth.uid());

-- Problemler doğrudan güncellenemez/silinemez; tek yol update_problem_status().
revoke update, delete on public.problems from authenticated, anon;

create policy "members read problem updates"
  on public.problem_updates for select to authenticated using (true);
revoke insert, update, delete on public.problem_updates from authenticated, anon;

create policy "residents read outages in their neighbourhood"
  on public.outages for select to authenticated
  using (
    neighbourhood_id = public.my_neighbourhood()
    or public.has_staff_role('outage_manager', neighbourhood_id)
  );

create policy "outage managers create outages"
  on public.outages for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.has_staff_role('outage_manager', neighbourhood_id)
  );

create policy "outage managers update outages"
  on public.outages for update to authenticated
  using (public.has_staff_role('outage_manager', neighbourhood_id))
  with check (public.has_staff_role('outage_manager', neighbourhood_id));

revoke delete on public.outages from authenticated, anon;

revoke execute on function public.update_problem_status(uuid, public.problem_status, text) from public, anon;
grant execute on function public.update_problem_status(uuid, public.problem_status, text) to authenticated;
grant execute on function public.nearby_open_problems(double precision, double precision, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.problems, public.problem_updates, public.outages;
