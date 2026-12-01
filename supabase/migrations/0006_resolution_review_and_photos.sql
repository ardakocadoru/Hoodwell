-- Faz 2 · HW-PM-003 kararları
-- 1. İkinci yetkili onayı: görevli çözümü onaya gönderir, farklı bir kontrol yetkilisi onaylar ya da reddeder.
--    Sakin onaya kadar "İncelemede" görür; gönderim, ret ve yeniden gönderim geçmişi silinmez (F-08, bölüm 3).
-- 2. Fotoğraflar: herkese kapalı depolama alanları, süreli imzalı bağlantılar, 450 KB ve JPEG sınırı (F-01…F-07).
-- 3. Demo bulguları: İncelemede → Açık geri alma (BUG-003), kesinti kapatma ve silme (BUG-002),
--    sakinin kendi açık bildirimini iptal etmesi (BUG-006), kesintide yalnızca izinli alanların değişmesi (BUG-001).

-- ---------------------------------------------------------------------------
-- Yeni alanlar
-- ---------------------------------------------------------------------------

alter table public.problems
  add column cancelled_at          timestamptz,
  add column resolution_photo_path text;

-- Gerçekleşen bitiş. Planlanan bitiş (ends_at) ile karıştırılmaz; 24 saatlik görünürlük buradan sayılır.
alter table public.outages
  add column closed_at timestamptz;

grant select (cancelled_at, resolution_photo_path) on public.problems to authenticated;
grant select (closed_at) on public.outages to authenticated;

-- Kesintide istemci yalnızca bu alanları değiştirebilir; kapatma ve silme RPC üzerinden yapılır.
revoke update on public.outages from authenticated;
grant update (type, neighbourhood_id, description, starts_at, ends_at) on public.outages to authenticated;

-- ---------------------------------------------------------------------------
-- Yardımcılar (API'ye kapalı private şeması)
-- ---------------------------------------------------------------------------

create or replace function private.try_uuid(p text)
returns uuid
language sql immutable set search_path = ''
as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end;
$$;

-- "Problem Yönetimi · Selin" biçimindeki görünen etiket. Ad bilinmiyorsa yalnızca rol yazılır.
create or replace function private.staff_label(p_prefix text)
returns text
language sql stable security definer set search_path = ''
as $$
  select p_prefix || coalesce(
    ' · ' || (select nullif(split_part(full_name, ' ', 1), '') from public.profiles where id = (select auth.uid())),
    ''
  );
$$;

create or replace function private.is_problem_staff(p_neighbourhood text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_staff_role('problem_manager', p_neighbourhood)
      or private.has_staff_role('problem_reviewer', p_neighbourhood);
$$;

-- created_by istemciye kapalı olduğu için sahiplik kontrolleri definer fonksiyonlarla yapılır.
create or replace function private.can_add_problem_photo(p_problem_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.problems
    where id = p_problem_id
      and created_by = (select auth.uid())
      and status = 'open'
      and cancelled_at is null
  );
$$;

create or replace function private.can_manage_problem(p_problem_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.problems p
    where p.id = p_problem_id
      and p.cancelled_at is null
      and private.has_staff_role('problem_manager', p.neighbourhood_id)
  );
$$;

create or replace function private.problem_visible(p_problem_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_member()
     and exists (select 1 from public.problems where id = p_problem_id and cancelled_at is null);
$$;

-- ---------------------------------------------------------------------------
-- Çözüm gönderimleri (ikinci yetkili onayı)
-- ---------------------------------------------------------------------------

create type public.resolution_status as enum ('pending', 'approved', 'rejected');

create table public.problem_resolutions (
  id               uuid primary key default gen_random_uuid(),
  problem_id       uuid not null references public.problems on delete cascade,
  neighbourhood_id text not null references public.neighbourhoods,
  submitted_by     uuid not null references auth.users,
  submitter_label  text not null,
  note             text not null check (char_length(trim(note)) between 5 and 600),
  photo_path       text unique,
  no_photo_reason  text check (no_photo_reason is null or char_length(trim(no_photo_reason)) between 5 and 300),
  status           public.resolution_status not null default 'pending',
  reviewed_by      uuid references auth.users,
  reviewer_label   text,
  review_note      text check (review_note is null or char_length(trim(review_note)) <= 600),
  created_at       timestamptz not null default now(),
  reviewed_at      timestamptz,
  -- Fotoğrafla gösterilemeyen çözümde gerekçe zorunlu (bölüm 2.1).
  constraint problem_resolutions_evidence check (photo_path is not null or no_photo_reason is not null),
  constraint problem_resolutions_reject_reason check (status <> 'rejected' or char_length(trim(coalesce(review_note, ''))) >= 5),
  constraint problem_resolutions_reviewed check ((status = 'pending') = (reviewed_at is null))
);

-- Bir bildirimde aynı anda tek bir onay bekleyen gönderim olabilir.
create unique index problem_resolutions_one_pending on public.problem_resolutions (problem_id) where status = 'pending';
create index problem_resolutions_problem_idx on public.problem_resolutions (problem_id, created_at);
create index problem_resolutions_queue_idx on public.problem_resolutions (neighbourhood_id, status);

alter table public.problem_resolutions enable row level security;
revoke all on public.problem_resolutions from anon, authenticated;
grant select on public.problem_resolutions to authenticated;

-- Onay bekleyen ve reddedilen gönderimler yalnızca ilgili mahallenin problem personeline açıktır.
-- Sakinler onaylanan çözümü problems.response ve problem_updates üzerinden görür.
create policy "problem staff read resolutions"
  on public.problem_resolutions for select to authenticated
  using ((select private.is_member()) and private.is_problem_staff(neighbourhood_id));

-- ---------------------------------------------------------------------------
-- Problem fotoğrafları
-- ---------------------------------------------------------------------------

create table public.problem_photos (
  id           uuid primary key default gen_random_uuid(),
  problem_id   uuid not null references public.problems on delete cascade,
  storage_path text not null unique,
  created_by   uuid not null default auth.uid() references auth.users,
  created_at   timestamptz not null default now()
);

create index problem_photos_problem_idx on public.problem_photos (problem_id, created_at);

alter table public.problem_photos enable row level security;
revoke all on public.problem_photos from anon, authenticated;
grant select (id, problem_id, storage_path, created_at) on public.problem_photos to authenticated;

create policy "members read photos of visible problems"
  on public.problem_photos for select to authenticated
  using (private.problem_visible(problem_id));

create or replace function private.problem_photo_visible(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_member() and exists (
    select 1
    from public.problem_photos ph
    join public.problems p on p.id = ph.problem_id
    where ph.storage_path = p_path and p.cancelled_at is null
  );
$$;

create or replace function private.resolution_photo_visible(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_member() and exists (
    select 1 from public.problem_resolutions r
    where r.photo_path = p_path
      and (r.status = 'approved' or private.is_problem_staff(r.neighbourhood_id))
  );
$$;

-- ---------------------------------------------------------------------------
-- Depolama: iki özel alan. Dosya yolu "{problem_id}/{rastgele}.jpg".
-- Dosyalar değiştirilemez ve silinemez (update/delete politikası yok).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('problem-evidence', 'problem-evidence', false, 460800, array['image/jpeg']),
  ('resolution-evidence', 'resolution-evidence', false, 460800, array['image/jpeg'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "reporters upload problem photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'problem-evidence'
    and array_length(storage.foldername(name), 1) = 1
    and private.can_add_problem_photo(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "members read problem photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'problem-evidence'
    and (owner_id = (select auth.uid())::text or private.problem_photo_visible(name))
  );

create policy "problem managers upload resolution photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'resolution-evidence'
    and array_length(storage.foldername(name), 1) = 1
    and private.can_manage_problem(private.try_uuid((storage.foldername(name))[1]))
  );

create policy "staff and members read resolution photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resolution-evidence'
    and (owner_id = (select auth.uid())::text or private.resolution_photo_visible(name))
  );

-- ---------------------------------------------------------------------------
-- Görünürlük politikaları
-- ---------------------------------------------------------------------------

drop policy "members read problems" on public.problems;
create policy "members read problems"
  on public.problems for select to authenticated
  using ((select private.is_member()) and cancelled_at is null);

create or replace function public.my_problem_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.problems where created_by = (select auth.uid()) and cancelled_at is null;
$$;

create or replace function public.nearby_open_problems(p_lat double precision, p_lng double precision, p_radius_m integer default 50)
returns table (id uuid, category public.problem_category, description text, created_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.category, p.description, p.created_at
  from public.problems p
  where p.status <> 'resolved'
    and p.cancelled_at is null
    and extensions.st_dwithin(
      p.location,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
      least(greatest(p_radius_m, 1), 500)
    )
  order by p.created_at desc
  limit 10;
$$;

-- ---------------------------------------------------------------------------
-- Durum güncelleme: Açık ⇄ İncelemede. Çözüldü yalnızca ikinci onayla olur.
-- ---------------------------------------------------------------------------

create or replace function public.update_problem_status(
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
  select * into v_problem from public.problems
  where id = p_problem_id and cancelled_at is null
  for update;
  if not found then
    raise exception 'Bildirim bulunamadı.' using errcode = 'P0002';
  end if;

  if not private.has_staff_role('problem_manager', v_problem.neighbourhood_id) then
    raise exception 'Bu bildirimi yönetme yetkiniz yok.' using errcode = '42501';
  end if;

  if v_problem.status = 'resolved' then
    raise exception 'Çözülmüş bildirim yeniden açılamaz.' using errcode = '22023';
  end if;

  if p_status = 'resolved' then
    raise exception 'Çözüm ikinci yetkili onayıyla kapanır.' using errcode = '22023';
  end if;

  if p_status = v_problem.status then
    raise exception 'Geçersiz durum geçişi.' using errcode = '22023';
  end if;

  if p_status = 'open' and exists (
    select 1 from public.problem_resolutions where problem_id = p_problem_id and status = 'pending'
  ) then
    raise exception 'Onay bekleyen bir çözüm var.' using errcode = '22023';
  end if;

  v_label := private.staff_label('Problem Yönetimi');

  update public.problems set
    status          = p_status,
    response        = coalesce(v_note, response),
    responder_label = case when v_note is not null then v_label else responder_label end,
    updated_at      = now()
  where id = p_problem_id
  returning * into v_problem;

  insert into public.problem_updates (problem_id, status, note, actor_label)
  values (p_problem_id, p_status, v_note, v_label);

  return to_jsonb(v_problem) - 'created_by' - 'location';
end;
$$;

-- ---------------------------------------------------------------------------
-- Çözümü onaya gönderme
-- ---------------------------------------------------------------------------

create or replace function public.submit_resolution(
  p_problem_id uuid,
  p_note text,
  p_photo_path text default null,
  p_no_photo_reason text default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_problem public.problems;
  v_res     public.problem_resolutions;
  v_label   text;
  v_note    text := nullif(trim(coalesce(p_note, '')), '');
  v_reason  text := nullif(trim(coalesce(p_no_photo_reason, '')), '');
  v_photo   text := nullif(trim(coalesce(p_photo_path, '')), '');
begin
  select * into v_problem from public.problems
  where id = p_problem_id and cancelled_at is null
  for update;
  if not found then
    raise exception 'Bildirim bulunamadı.' using errcode = 'P0002';
  end if;

  if not private.has_staff_role('problem_manager', v_problem.neighbourhood_id) then
    raise exception 'Bu bildirimi yönetme yetkiniz yok.' using errcode = '42501';
  end if;

  if v_problem.status = 'resolved' then
    raise exception 'Çözülmüş bildirim yeniden açılamaz.' using errcode = '22023';
  end if;

  if exists (select 1 from public.problem_resolutions where problem_id = p_problem_id and status = 'pending') then
    raise exception 'Onay bekleyen bir çözüm var.' using errcode = '22023';
  end if;

  if v_note is null or char_length(v_note) < 5 then
    raise exception 'Kapatmak için çözüm açıklaması gerekli.' using errcode = '22023';
  end if;

  if v_photo is null and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'Çözüm fotoğrafı ya da fotoğraf eklenememe gerekçesi gerekli.' using errcode = '22023';
  end if;

  -- Fotoğraf, bu kullanıcının bu bildirim klasörüne yüklediği ve daha önce kullanılmamış bir dosya olmalı.
  if v_photo is not null and (
    split_part(v_photo, '/', 1) <> p_problem_id::text
    or not exists (
      select 1 from storage.objects
      where bucket_id = 'resolution-evidence' and name = v_photo and owner_id = (select auth.uid())::text
    )
    or exists (select 1 from public.problem_resolutions where photo_path = v_photo)
  ) then
    raise exception 'Çözüm fotoğrafı bulunamadı.' using errcode = '22023';
  end if;

  v_label := private.staff_label('Problem Yönetimi');

  -- Açık kayıt için gönderim, kaydı sakinlerin gözünde İncelemede durumuna alır.
  if v_problem.status = 'open' then
    update public.problems set status = 'in_review', updated_at = now() where id = p_problem_id;
    insert into public.problem_updates (problem_id, status, note, actor_label)
    values (p_problem_id, 'in_review', null, v_label);
  end if;

  insert into public.problem_resolutions (
    problem_id, neighbourhood_id, submitted_by, submitter_label, note, photo_path, no_photo_reason
  ) values (
    p_problem_id, v_problem.neighbourhood_id, (select auth.uid()), v_label, v_note, v_photo, v_reason
  )
  returning * into v_res;

  return to_jsonb(v_res);
end;
$$;

-- ---------------------------------------------------------------------------
-- İkinci yetkili kararı
-- ---------------------------------------------------------------------------

create or replace function public.review_resolution(
  p_resolution_id uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_res     public.problem_resolutions;
  v_problem public.problems;
  v_label   text;
  v_note    text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into v_res from public.problem_resolutions where id = p_resolution_id for update;
  if not found then
    raise exception 'Çözüm kaydı bulunamadı.' using errcode = 'P0002';
  end if;

  if not private.has_staff_role('problem_reviewer', v_res.neighbourhood_id) then
    raise exception 'Bu çözümü değerlendirme yetkiniz yok.' using errcode = '42501';
  end if;

  select * into v_problem from public.problems where id = v_res.problem_id for update;

  -- Bildirimi açan da çözümü gönderen de kendi kaydını onaylayamaz (bölüm 3.1).
  if v_res.submitted_by = (select auth.uid()) or v_problem.created_by = (select auth.uid()) then
    raise exception 'Kendi bildiriminizi ya da gönderdiğiniz çözümü değerlendiremezsiniz.' using errcode = '42501';
  end if;

  if v_res.status <> 'pending' then
    raise exception 'Bu çözüm zaten değerlendirildi.' using errcode = '22023';
  end if;

  if v_problem.cancelled_at is not null or v_problem.status <> 'in_review' then
    raise exception 'Geçersiz durum geçişi.' using errcode = '22023';
  end if;

  v_label := private.staff_label('Kontrol');

  if p_approve then
    update public.problem_resolutions set
      status = 'approved', reviewed_by = (select auth.uid()), reviewer_label = v_label,
      review_note = v_note, reviewed_at = now()
    where id = p_resolution_id
    returning * into v_res;

    update public.problems set
      status                = 'resolved',
      response              = v_res.note,
      responder_label       = v_res.submitter_label,
      resolution_photo_path = v_res.photo_path,
      resolved_at           = now(),
      updated_at            = now()
    where id = v_res.problem_id;

    insert into public.problem_updates (problem_id, status, note, actor_label)
    values (v_res.problem_id, 'resolved', v_res.note, v_res.submitter_label);
  else
    if v_note is null or char_length(v_note) < 5 then
      raise exception 'Ret için gerekçe yazın.' using errcode = '22023';
    end if;

    update public.problem_resolutions set
      status = 'rejected', reviewed_by = (select auth.uid()), reviewer_label = v_label,
      review_note = v_note, reviewed_at = now()
    where id = p_resolution_id
    returning * into v_res;
  end if;

  return to_jsonb(v_res);
end;
$$;

-- ---------------------------------------------------------------------------
-- Sakinin kendi açık bildirimini iptali. Kayıt silinmez, listelerden kalkar.
-- ---------------------------------------------------------------------------

create or replace function public.cancel_problem(p_problem_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_problem public.problems;
begin
  select * into v_problem from public.problems
  where id = p_problem_id and cancelled_at is null
  for update;
  if not found then
    raise exception 'Bildirim bulunamadı.' using errcode = 'P0002';
  end if;

  if v_problem.created_by is distinct from (select auth.uid()) then
    raise exception 'Yalnızca kendi bildiriminizi iptal edebilirsiniz.' using errcode = '42501';
  end if;

  if v_problem.status <> 'open' then
    raise exception 'Yalnızca açık durumdaki bildirim iptal edilebilir.' using errcode = '22023';
  end if;

  update public.problems set cancelled_at = now(), updated_at = now() where id = p_problem_id;
end;
$$;

-- Fotoğrafı bildirime bağlama: dosya bildirim sahibinin bu bildirim klasörüne yüklediği bir dosya olmalı.
create or replace function public.attach_problem_photo(p_problem_id uuid, p_path text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_photo public.problem_photos;
begin
  if not private.can_add_problem_photo(p_problem_id) then
    raise exception 'Bu bildirime fotoğraf eklenemez.' using errcode = '42501';
  end if;

  if (select count(*) from public.problem_photos where problem_id = p_problem_id) >= 3 then
    raise exception 'Bir bildirime en fazla 3 fotoğraf eklenebilir.' using errcode = '22023';
  end if;

  if split_part(p_path, '/', 1) <> p_problem_id::text or not exists (
    select 1 from storage.objects
    where bucket_id = 'problem-evidence' and name = p_path and owner_id = (select auth.uid())::text
  ) then
    raise exception 'Fotoğraf bulunamadı.' using errcode = '22023';
  end if;

  insert into public.problem_photos (problem_id, storage_path, created_by)
  values (p_problem_id, p_path, (select auth.uid()))
  returning * into v_photo;

  return to_jsonb(v_photo) - 'created_by';
end;
$$;

-- ---------------------------------------------------------------------------
-- Kesinti kapatma ve silme (BUG-002)
-- ---------------------------------------------------------------------------

create or replace function public.close_outage(p_outage_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_outage public.outages;
begin
  select * into v_outage from public.outages where id = p_outage_id for update;
  if not found then
    raise exception 'Kesinti kaydı bulunamadı.' using errcode = 'P0002';
  end if;

  if not private.has_staff_role('outage_manager', v_outage.neighbourhood_id) then
    raise exception 'Bu kesinti kaydını değiştirme yetkiniz yok.' using errcode = '42501';
  end if;

  if v_outage.closed_at is not null then
    raise exception 'Kesinti zaten kapatılmış.' using errcode = '22023';
  end if;

  update public.outages set closed_at = now() where id = p_outage_id returning * into v_outage;
  return to_jsonb(v_outage) - 'created_by';
end;
$$;

-- Hatalı kayıt içindir; arayüz onay ister. Gerçek silme, Realtime'ın herkese kaldırma olayı göndermesini sağlar.
create or replace function public.delete_outage(p_outage_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_outage public.outages;
begin
  select * into v_outage from public.outages where id = p_outage_id for update;
  if not found then
    raise exception 'Kesinti kaydı bulunamadı.' using errcode = 'P0002';
  end if;

  if not private.has_staff_role('outage_manager', v_outage.neighbourhood_id) then
    raise exception 'Bu kesinti kaydını değiştirme yetkiniz yok.' using errcode = '42501';
  end if;

  delete from public.outages where id = p_outage_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fonksiyon yetkileri
-- ---------------------------------------------------------------------------

revoke all on function private.try_uuid(text) from public, anon;
revoke all on function private.staff_label(text) from public, anon, authenticated;
revoke all on function private.is_problem_staff(text) from public, anon;
revoke all on function private.can_add_problem_photo(uuid) from public, anon;
revoke all on function private.can_manage_problem(uuid) from public, anon;
revoke all on function private.problem_visible(uuid) from public, anon;
revoke all on function private.problem_photo_visible(text) from public, anon;
revoke all on function private.resolution_photo_visible(text) from public, anon;
-- Politikalar bunları sorgulayan kullanıcının yetkisiyle çağırır.
grant execute on function private.try_uuid(text) to authenticated;
grant execute on function private.is_problem_staff(text) to authenticated;
grant execute on function private.can_add_problem_photo(uuid) to authenticated;
grant execute on function private.can_manage_problem(uuid) to authenticated;
grant execute on function private.problem_visible(uuid) to authenticated;
grant execute on function private.problem_photo_visible(text) to authenticated;
grant execute on function private.resolution_photo_visible(text) to authenticated;

revoke all on function public.my_problem_ids() from public, anon;
revoke all on function public.nearby_open_problems(double precision, double precision, integer) from public, anon;
revoke all on function public.update_problem_status(uuid, public.problem_status, text) from public, anon;
revoke all on function public.submit_resolution(uuid, text, text, text) from public, anon;
revoke all on function public.review_resolution(uuid, boolean, text) from public, anon;
revoke all on function public.cancel_problem(uuid) from public, anon;
revoke all on function public.attach_problem_photo(uuid, text) from public, anon;
revoke all on function public.close_outage(uuid) from public, anon;
revoke all on function public.delete_outage(uuid) from public, anon;
grant execute on function public.my_problem_ids() to authenticated;
grant execute on function public.nearby_open_problems(double precision, double precision, integer) to authenticated;
grant execute on function public.update_problem_status(uuid, public.problem_status, text) to authenticated;
grant execute on function public.submit_resolution(uuid, text, text, text) to authenticated;
grant execute on function public.review_resolution(uuid, boolean, text) to authenticated;
grant execute on function public.cancel_problem(uuid) to authenticated;
grant execute on function public.attach_problem_photo(uuid, text) to authenticated;
grant execute on function public.close_outage(uuid) to authenticated;
grant execute on function public.delete_outage(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: personel onay kuyruğunu canlı izler (satırlar RLS ile süzülür).
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.problem_resolutions;
