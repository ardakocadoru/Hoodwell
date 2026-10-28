-- Güvenlik denetimi düzeltmeleri
-- 1. Üyelik: Supabase'de açık kayıt varsa dışarıdan oluşturulan, profili olmayan hesaplar hiçbir veriye erişemez.
-- 2. Anonimlik: bildirimi kimin yaptığı (created_by) API üzerinden hiçbir kullanıcıya dönmez.
-- 3. Kötüye kullanım: kişi başı saatte en fazla 10 bildirim.
-- 4. Performans: RLS içinde auth.uid() satır başına değil sorgu başına değerlendirilir; eksik indeksler.

create or replace function private.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;
revoke all on function private.is_member() from public, anon;
grant execute on function private.is_member() to authenticated;

-- ---------------------------------------------------------------------------
-- Politikalar (üyelik + initplan)
-- ---------------------------------------------------------------------------

drop policy "neighbourhoods are public to members" on public.neighbourhoods;
create policy "members read neighbourhoods"
  on public.neighbourhoods for select to authenticated using ((select private.is_member()));

drop policy "read own profile" on public.profiles;
create policy "read own profile"
  on public.profiles for select to authenticated using (id = (select auth.uid()));

drop policy "update own profile" on public.profiles;
create policy "update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy "read own staff roles" on public.staff_roles;
create policy "read own staff roles"
  on public.staff_roles for select to authenticated using (user_id = (select auth.uid()));

drop policy "members read problems" on public.problems;
create policy "members read problems"
  on public.problems for select to authenticated using ((select private.is_member()));

drop policy "members create own problems" on public.problems;
create policy "members create own problems"
  on public.problems for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.is_member()));

drop policy "members read problem updates" on public.problem_updates;
create policy "members read problem updates"
  on public.problem_updates for select to authenticated using ((select private.is_member()));

drop policy "residents read outages in their neighbourhood" on public.outages;
create policy "residents read outages in their neighbourhood"
  on public.outages for select to authenticated
  using (
    neighbourhood_id = (select private.my_neighbourhood())
    or private.has_staff_role('outage_manager', neighbourhood_id)
  );

drop policy "outage managers create outages" on public.outages;
create policy "outage managers create outages"
  on public.outages for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.has_staff_role('outage_manager', neighbourhood_id)
  );

-- ---------------------------------------------------------------------------
-- Anonimlik: created_by sütunu istemciye kapalı
-- ---------------------------------------------------------------------------

revoke select on public.problems from authenticated;
grant select (id, neighbourhood_id, category, description, lat, lng, location, status,
              response, responder_label, created_at, updated_at, resolved_at)
  on public.problems to authenticated;

revoke select on public.outages from authenticated;
grant select (id, type, neighbourhood_id, description, starts_at, ends_at, created_at, updated_at)
  on public.outages to authenticated;

-- Kullanıcı yalnızca kendi bildirimlerinin kimliklerini öğrenebilir ("senin bildirimin" rozeti için).
create or replace function public.my_problem_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.problems where created_by = (select auth.uid());
$$;
revoke all on function public.my_problem_ids() from public, anon;
grant execute on function public.my_problem_ids() to authenticated;

-- Yakındaki açık bildirimler: yalnızca birleştirme önerisi için gereken alanlar.
drop function public.nearby_open_problems(double precision, double precision, integer);
create function public.nearby_open_problems(p_lat double precision, p_lng double precision, p_radius_m integer default 50)
returns table (id uuid, category public.problem_category, description text, created_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.category, p.description, p.created_at
  from public.problems p
  where p.status <> 'resolved'
    and extensions.st_dwithin(
      p.location,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      least(greatest(p_radius_m, 1), 500)
    )
  order by p.created_at desc
  limit 10;
$$;
revoke all on function public.nearby_open_problems(double precision, double precision, integer) from public, anon;
grant execute on function public.nearby_open_problems(double precision, double precision, integer) to authenticated;

-- Durum güncelleme: dönen kayıtta created_by yer almaz.
drop function public.update_problem_status(uuid, public.problem_status, text);
create function public.update_problem_status(
  p_problem_id uuid,
  p_status public.problem_status,
  p_note text default null
)
returns jsonb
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

  if not private.has_staff_role('problem_manager', v_problem.neighbourhood_id) then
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

  return to_jsonb(v_problem) - 'created_by' - 'location';
end;
$$;
revoke all on function public.update_problem_status(uuid, public.problem_status, text) from public, anon;
grant execute on function public.update_problem_status(uuid, public.problem_status, text) to authenticated;

-- Realtime: problems tablosu yerine (created_by içeren) yalnızca geçmiş tablosu yayınlanır.
-- Her yeni bildirim ve durum değişikliği problem_updates'e satır ekler; istemci buna göre yeniler.
alter publication supabase_realtime drop table public.problems;

-- ---------------------------------------------------------------------------
-- Kötüye kullanım sınırı
-- ---------------------------------------------------------------------------

create or replace function private.problems_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_neighbourhood text;
  v_recent integer;
begin
  if auth.uid() is not null then
    select count(*) into v_recent
    from public.problems
    where created_by = auth.uid() and created_at > now() - interval '1 hour';
    if v_recent >= 10 then
      raise exception 'Kısa sürede çok fazla bildirim gönderdiniz. Lütfen biraz sonra tekrar deneyin.' using errcode = '22023';
    end if;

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
revoke all on function private.problems_before_insert() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- İndeksler
-- ---------------------------------------------------------------------------

create index if not exists problems_created_by_idx on public.problems (created_by, created_at desc);
create index if not exists outages_created_by_idx on public.outages (created_by);
create index if not exists profiles_neighbourhood_idx on public.profiles (neighbourhood_id);
create index if not exists staff_roles_neighbourhood_idx on public.staff_roles (neighbourhood_id);
