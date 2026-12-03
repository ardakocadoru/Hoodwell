-- TR-07: one write per account and operation, including a retry after a lost response.
create table private.problem_sync_receipts (
  user_id uuid not null references auth.users on delete cascade,
  operation_id uuid not null,
  problem_id uuid not null references public.problems on delete cascade,
  primary key (user_id, operation_id)
);

revoke all on private.problem_sync_receipts from public, anon, authenticated;

create or replace function public.sync_problem_change(
  p_user_id uuid,
  p_operation_id uuid,
  p_change jsonb
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_problem_id uuid;
  v_problem public.problems;
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id or not private.is_member() then
    raise exception 'Bu işlem için geçerli oturum gerekiyor.' using errcode = '42501';
  end if;
  if p_operation_id is null then
    raise exception 'İşlem kimliği eksik.' using errcode = '22023';
  end if;

  -- Serialize requests using the same operation without blocking unrelated writes.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_operation_id::text, 0));
  select problem_id into v_problem_id
  from private.problem_sync_receipts
  where user_id = p_user_id and operation_id = p_operation_id;

  if not found then
    if p_change->>'kind' = 'create' then
      -- The existing insert triggers set the owner, validate location and enforce rate limits.
      insert into public.problems (created_by, neighbourhood_id, category, description, lat, lng)
      values (
        p_user_id, 'istinye', (p_change->>'category')::public.problem_category,
        trim(p_change->>'description'), (p_change->>'lat')::double precision, (p_change->>'lng')::double precision
      )
      returning id into v_problem_id;
    elsif p_change->>'kind' = 'status' then
      v_problem_id := (p_change->>'problemId')::uuid;
      -- The existing RPC authorizes the role and writes the status and audit entry.
      perform public.update_problem_status(v_problem_id, (p_change->>'status')::public.problem_status, p_change->>'note');
    else
      raise exception 'Geçersiz çevrimdışı işlem.' using errcode = '22023';
    end if;

    insert into private.problem_sync_receipts (user_id, operation_id, problem_id)
    values (p_user_id, p_operation_id, v_problem_id);
  end if;

  select * into v_problem from public.problems where id = v_problem_id and cancelled_at is null;
  if not found then
    raise exception 'Bildirim bulunamadı.' using errcode = 'P0002';
  end if;
  return to_jsonb(v_problem) - 'created_by' - 'location' - 'duplicate_locked';
end;
$$;

revoke all on function public.sync_problem_change(uuid, uuid, jsonb) from public, anon;
grant execute on function public.sync_problem_change(uuid, uuid, jsonb) to authenticated;
