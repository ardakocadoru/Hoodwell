-- Faz 2 · Kötüye kullanım sınırı (HW-RES-001 TR-05) ve yetkili rol yönetimi
-- 1. Kişi başı sınırlara ek olarak aynı kişi 100 metre içinde saatte en fazla 5 bildirim yapabilir.
--    Rapordaki "100 m'de saatte 5" kişi başı uygulanır: genel bir sınır, gerçek bir olayda (patlak ana boru gibi)
--    aynı sokaktaki sakinlerin bildirmesini engellerdi; bunu mükerrer gruplaması zaten karşılıyor.
-- 2. Yönetici, yetkili rollerini uygulamadan verip alabilir; her değişiklik kayıt altına alınır.

-- ---------------------------------------------------------------------------
-- 1. Bildirim ekleme kuralları
-- ---------------------------------------------------------------------------

create or replace function private.problems_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_neighbourhood text;
  v_recent integer;
  v_point extensions.geography := extensions.st_setsrid(extensions.st_makepoint(new.lng, new.lat), 4326)::extensions.geography;
begin
  if auth.uid() is not null then
    select count(*) into v_recent
    from public.problems
    where created_by = auth.uid() and created_at > now() - interval '1 hour';
    if v_recent >= 10 then
      raise exception 'Kısa sürede çok fazla bildirim gönderdiniz. Lütfen biraz sonra tekrar deneyin.' using errcode = '22023';
    end if;

    select count(*) into v_recent
    from public.problems
    where created_by = auth.uid()
      and created_at > now() - interval '1 hour'
      and extensions.st_dwithin(location, v_point, 100);
    if v_recent >= 5 then
      raise exception 'Bu çevre için kısa sürede çok fazla bildirim gönderdiniz. Lütfen biraz sonra tekrar deneyin.' using errcode = '22023';
    end if;

    new.created_by := auth.uid();
    new.status := 'open';
    new.response := null;
    new.responder_label := null;
    new.resolved_at := null;
    new.resolution_photo_path := null;
    new.cancelled_at := null;
    new.created_at := now();
  end if;
  new.updated_at := coalesce(new.updated_at, new.created_at, now());

  select n.id into v_neighbourhood
  from public.neighbourhoods n
  where extensions.st_covers(n.boundary, v_point)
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
-- 2. Yönetici ve rol yönetimi
-- ---------------------------------------------------------------------------

-- Yöneticiler API'ye kapalı private şemasında tutulur; yalnızca service role ekleyebilir:
--   insert into private.admins (user_id) values ('<kullanıcı uuid>');
create table private.admins (
  user_id    uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table private.staff_role_audit (
  id               bigint generated always as identity primary key,
  actor            uuid not null references auth.users,
  target           uuid not null references auth.users on delete cascade,
  role             public.staff_role not null,
  neighbourhood_id text not null references public.neighbourhoods,
  granted          boolean not null,
  created_at       timestamptz not null default now()
);

revoke all on private.admins, private.staff_role_audit from public, anon, authenticated;

create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()));
$$;
revoke all on function private.is_admin() from public, anon, authenticated;

-- Yetkili listesi: her satır bir rol ataması.
create or replace function public.admin_list_staff()
returns table (user_id uuid, email text, full_name text, role public.staff_role, neighbourhood_id text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Bu işlem için yönetici yetkisi gerekli.' using errcode = '42501';
  end if;

  return query
  select s.user_id, u.email::text, p.full_name, s.role, s.neighbourhood_id
  from public.staff_roles s
  join auth.users u on u.id = s.user_id
  left join public.profiles p on p.id = s.user_id
  order by p.full_name, s.role, s.neighbourhood_id;
end;
$$;

-- Rol verir (p_grant = true) ya da alır. Kullanıcı e-postasıyla bulunur ve bir mahalle profili olmalıdır.
create or replace function public.admin_set_staff_role(
  p_email text,
  p_role public.staff_role,
  p_neighbourhood text,
  p_grant boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not private.is_admin() then
    raise exception 'Bu işlem için yönetici yetkisi gerekli.' using errcode = '42501';
  end if;

  select u.id into v_user
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(p_email));
  if v_user is null then
    raise exception 'Bu e-postayla kayıtlı bir kullanıcı bulunamadı.' using errcode = 'P0002';
  end if;

  if not exists (select 1 from public.neighbourhoods where id = p_neighbourhood) then
    raise exception 'Mahalle bulunamadı.' using errcode = 'P0002';
  end if;

  if p_grant then
    insert into public.staff_roles (user_id, role, neighbourhood_id)
    values (v_user, p_role, p_neighbourhood)
    on conflict do nothing;
  else
    delete from public.staff_roles
    where user_id = v_user and role = p_role and neighbourhood_id = p_neighbourhood;
  end if;

  if found then
    insert into private.staff_role_audit (actor, target, role, neighbourhood_id, granted)
    values ((select auth.uid()), v_user, p_role, p_neighbourhood, p_grant);
  end if;
end;
$$;

revoke all on function public.admin_list_staff() from public, anon;
revoke all on function public.admin_set_staff_role(text, public.staff_role, text, boolean) from public, anon;
grant execute on function public.admin_list_staff() to authenticated;
grant execute on function public.admin_set_staff_role(text, public.staff_role, text, boolean) to authenticated;
