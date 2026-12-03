-- Faz 2 · Kesinti bölgesi (sözleşme bölüm 9) ve mükerrer kayıt (bölüm 11, TR-02, RSK-04)
-- 1. outages.area: mahallenin tamamı yerine çizilen alan. Seçilen mahallenin sınırı içinde olmak zorunda.
-- 2. problems.duplicate_of: aynı sorun için gelen bildirimler grubun ilk kaydına bağlanır.
--    Kural HW-RES-001 TR-02: 35 m ve 72 saat içinde, benzerlik = 0,45·konum + 0,30·metin + 0,25·kategori ≥ 0,78.
--    Yetkili yanlış birleştirmeyi tek tıkla ayırır (RSK-04); grubun başı onaylanınca üyeler de çözülür.
-- 3. Ekleme yetkileri sütun bazına indirildi: istemci durum, iptal, kapanış ve grup alanlarını yazamaz.

-- ---------------------------------------------------------------------------
-- 1. Kesinti bölgesi
-- ---------------------------------------------------------------------------

-- geography yerine geometry: PostgREST, PostGIS 3'te geometry'yi GeoJSON olarak döndürür, geography'yi WKB (hex) olarak.
alter table public.outages add column area extensions.geometry(MultiPolygon, 4326);

grant select (area) on public.outages to authenticated;
grant update (area) on public.outages to authenticated;

create or replace function private.outages_check_area()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.area is null then
    return new;
  end if;

  if not extensions.st_isvalid(new.area) then
    raise exception 'Kesinti bölgesi geçerli bir alan değil.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.neighbourhoods n
    where n.id = new.neighbourhood_id
      and extensions.st_coveredby(new.area, n.boundary::extensions.geometry)
  ) then
    raise exception 'Kesinti bölgesi seçilen mahallenin sınırı dışında.' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger outages_check_area
before insert or update of area, neighbourhood_id on public.outages
for each row execute function private.outages_check_area();

-- ---------------------------------------------------------------------------
-- 2. Mükerrer kayıt
-- ---------------------------------------------------------------------------

alter table public.problems
  add column duplicate_of     uuid references public.problems on delete set null,
  -- Yetkilinin ayırdığı kayıt bir daha otomatik gruplanmaz.
  add column duplicate_locked boolean not null default false;

create index problems_duplicate_of_idx on public.problems (duplicate_of) where duplicate_of is not null;

grant select (duplicate_of) on public.problems to authenticated;

-- Metin benzerliği, embedding tabanlı benzerlik gelene kadar sözcük örtüşmesiyle hesaplanır.
-- src/lib/duplicates.ts içindeki tokens() ile birebir aynıdır: Türkçe küçük harf, harf/rakam dışı ayraç,
-- 3 harften kısa ve dolgu sözcükleri atılır, ekleri kabaca atmak için ilk 5 harf alınır.
create or replace function private.text_tokens(p text)
returns text[]
language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(distinct left(w, 5)), '{}')
  from regexp_split_to_table(
    regexp_replace(lower(translate(coalesce(p, ''), 'Iİ', 'ıi')), '[^a-z0-9çğıöşüâîû]+', ' ', 'g'),
    ' '
  ) as w
  where char_length(w) >= 3
    and w <> all (array['için', 'gibi', 'olan', 'olarak', 'daha', 'çok', 'ama', 'veya', 'bir', 'bu', 'şu',
                        'var', 'yok', 've', 'ile', 'the', 'and', 'for', 'with']);
$$;

-- Örtüşme katsayısı: ortak sözcük sayısı / kısa metindeki sözcük sayısı.
create or replace function private.text_overlap(a text, b text)
returns double precision
language sql immutable set search_path = ''
as $$
  select case
    when cardinality(ta) = 0 or cardinality(tb) = 0 then 0
    else (select count(*) from unnest(ta) x where x = any (tb))::double precision / least(cardinality(ta), cardinality(tb))
  end
  from (select private.text_tokens(a) as ta, private.text_tokens(b) as tb) t;
$$;

-- Konum yakınlığı 1 − (d / 35)²: aynı noktada 1, 35 metrede 0.
create or replace function private.duplicate_score(
  p_distance_m double precision,
  p_same_category boolean,
  p_text_a text,
  p_text_b text
)
returns double precision
language sql immutable set search_path = ''
as $$
  select case
    when p_distance_m > 35 then 0
    else 0.45 * (1 - power(p_distance_m / 35.0, 2))
       + 0.30 * private.text_overlap(p_text_a, p_text_b)
       + 0.25 * case when p_same_category then 1 else 0 end
  end;
$$;

-- Yeni bildirim, kuralı sağlayan en eski açık grubun başına bağlanır. İstemcinin gönderdiği değer yok sayılır.
-- problems_before_insert'ten sonra çalışır (tetikleyiciler ada göre sıralanır): saat ve mahalle o anda kesindir.
create or replace function private.problems_detect_duplicate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_point extensions.geography := extensions.st_setsrid(extensions.st_makepoint(new.lng, new.lat), 4326)::extensions.geography;
begin
  if auth.uid() is not null then
    new.duplicate_locked := false;
  end if;

  if new.duplicate_locked then
    new.duplicate_of := null;
    return new;
  end if;

  select p.id into new.duplicate_of
  from public.problems p
  where p.duplicate_of is null
    and p.cancelled_at is null
    and p.status <> 'resolved'
    and p.created_at <= new.created_at
    and p.created_at >= new.created_at - interval '72 hours'
    and extensions.st_dwithin(p.location, v_point, 35)
    and private.duplicate_score(
          extensions.st_distance(p.location, v_point),
          p.category = new.category,
          p.description,
          new.description
        ) >= 0.78
  order by p.created_at
  limit 1;

  return new;
end;
$$;

create trigger problems_detect_duplicate
before insert on public.problems
for each row execute function private.problems_detect_duplicate();

-- Grubun başı iptal edilirse en eski üye başa geçer, diğer üyeler ona bağlanır.
create or replace function private.promote_duplicate_members(p_head uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_new_head uuid;
begin
  select id into v_new_head
  from public.problems
  where duplicate_of = p_head and cancelled_at is null
  order by created_at
  limit 1;

  if v_new_head is null then
    return;
  end if;

  update public.problems set duplicate_of = null where id = v_new_head;
  update public.problems set duplicate_of = v_new_head where duplicate_of = p_head and id <> v_new_head;
end;
$$;

-- Yetkili, yanlışlıkla gruplanan kaydı gruptan ayırır (RSK-04).
create or replace function public.split_duplicate(p_problem_id uuid)
returns jsonb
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

  if not private.has_staff_role('problem_manager', v_problem.neighbourhood_id) then
    raise exception 'Bu bildirimi yönetme yetkiniz yok.' using errcode = '42501';
  end if;

  if v_problem.duplicate_of is null then
    raise exception 'Bu bildirim bir gruba bağlı değil.' using errcode = '22023';
  end if;

  update public.problems set duplicate_of = null, duplicate_locked = true, updated_at = now()
  where id = p_problem_id
  returning * into v_problem;

  return to_jsonb(v_problem) - 'created_by' - 'location' - 'duplicate_locked';
end;
$$;

-- ---------------------------------------------------------------------------
-- İptal: grubun başı iptal edilirse üyeler yeni başa bağlanır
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

  if v_problem.duplicate_of is null then
    perform private.promote_duplicate_members(p_problem_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Onay: grubun başı çözülünce henüz çözülmemiş üyeler de aynı çözümle kapanır
-- (HW-RES-001 TR-02: mükerrer bildirim sahibi çözüm güncellemelerini alır).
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
  v_member  uuid;
begin
  select * into v_res from public.problem_resolutions where id = p_resolution_id for update;
  if not found then
    raise exception 'Çözüm kaydı bulunamadı.' using errcode = 'P0002';
  end if;

  if not private.has_staff_role('problem_reviewer', v_res.neighbourhood_id) then
    raise exception 'Bu çözümü değerlendirme yetkiniz yok.' using errcode = '42501';
  end if;

  select * into v_problem from public.problems where id = v_res.problem_id for update;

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

    if v_problem.duplicate_of is null then
      for v_member in
        select id from public.problems
        where duplicate_of = v_res.problem_id and cancelled_at is null and status <> 'resolved'
        for update
      loop
        -- Üyenin onay bekleyen kendi gönderimi varsa artık geçersizdir; değerlendirilmiş sayılmaz, reddedilir.
        update public.problem_resolutions set
          status = 'rejected', reviewed_by = (select auth.uid()), reviewer_label = v_label,
          review_note = 'Grubun ilk bildirimi çözüldüğü için kapatıldı.', reviewed_at = now()
        where problem_id = v_member and status = 'pending';

        update public.problems set
          status                = 'resolved',
          response              = v_res.note,
          responder_label       = v_res.submitter_label,
          resolution_photo_path = v_res.photo_path,
          resolved_at           = now(),
          updated_at            = now()
        where id = v_member;

        insert into public.problem_updates (problem_id, status, note, actor_label)
        values (v_member, 'resolved', v_res.note, v_res.submitter_label);
      end loop;
    end if;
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
-- 3. Sütun bazında ekleme yetkisi
-- ---------------------------------------------------------------------------

-- 0001'deki tablo düzeyi ekleme yetkisi, sonradan eklenen iptal, kapanış ve grup sütunlarını da kapsıyordu.
revoke insert on public.problems from authenticated;
grant insert (created_by, neighbourhood_id, category, description, lat, lng) on public.problems to authenticated;

revoke insert on public.outages from authenticated;
grant insert (type, neighbourhood_id, description, starts_at, ends_at, area, created_by) on public.outages to authenticated;

-- ---------------------------------------------------------------------------
-- Fonksiyon yetkileri
-- ---------------------------------------------------------------------------

revoke all on function private.outages_check_area() from public, anon, authenticated;
revoke all on function private.problems_detect_duplicate() from public, anon, authenticated;
revoke all on function private.promote_duplicate_members(uuid) from public, anon, authenticated;
revoke all on function private.text_tokens(text) from public, anon, authenticated;
revoke all on function private.text_overlap(text, text) from public, anon, authenticated;
revoke all on function private.duplicate_score(double precision, boolean, text, text) from public, anon, authenticated;

revoke all on function public.split_duplicate(uuid) from public, anon;
revoke all on function public.cancel_problem(uuid) from public, anon;
revoke all on function public.review_resolution(uuid, boolean, text) from public, anon;
grant execute on function public.split_duplicate(uuid) to authenticated;
grant execute on function public.cancel_problem(uuid) to authenticated;
grant execute on function public.review_resolution(uuid, boolean, text) to authenticated;
