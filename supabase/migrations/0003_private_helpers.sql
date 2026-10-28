-- Yardımcı ve tetikleyici fonksiyonlar API'ye açık olmayan private şemasına taşınır.
-- RLS politikaları fonksiyonlara OID ile bağlı olduğu için taşıma onları bozmaz.

create schema if not exists private;
grant usage on schema private to authenticated;

alter function public.has_staff_role(public.staff_role, text) set schema private;
alter function public.my_neighbourhood() set schema private;
alter function public.problems_before_insert() set schema private;
alter function public.problems_after_insert() set schema private;
alter function public.touch_updated_at() set schema private;

revoke all on all functions in schema private from public, anon, authenticated;
-- RLS politikaları bu ikisini sorgulayan kullanıcının yetkisiyle çalıştırır.
grant execute on function private.has_staff_role(public.staff_role, text) to authenticated;
grant execute on function private.my_neighbourhood() to authenticated;

-- Bilerek API'ye açık tek fonksiyon: problem durumu yalnızca buradan değişir.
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

  return v_problem;
end;
$$;

revoke execute on function public.update_problem_status(uuid, public.problem_status, text) from public, anon;
grant execute on function public.update_problem_status(uuid, public.problem_status, text) to authenticated;
