-- Run with the demo seed and migration 0013 applied. All test changes roll back.
begin;
do $test$
declare
  resident uuid := '6f1c2a4e-0001-4a8a-9d1e-000000000001';
  manager uuid := '6f1c2a4e-0002-4a8a-9d1e-000000000002';
  operation uuid := gen_random_uuid();
  test_description text := 'Offline queue test ' || operation::text;
  create_change jsonb := jsonb_build_object(
    'kind', 'create', 'category', 'road', 'description', test_description, 'lat', 41.1145, 'lng', 29.0525
  );
  first_reply jsonb;
  second_reply jsonb;
  problem uuid;
  status_change jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', resident, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  first_reply := public.sync_problem_change(resident, operation, create_change);
  second_reply := public.sync_problem_change(resident, operation, create_change);
  problem := (first_reply->>'id')::uuid;
  if problem is null or problem is distinct from (second_reply->>'id')::uuid
    or (select count(*) from public.problems where description = test_description) <> 1 then
    raise exception 'Replaying a create operation must return the same single report';
  end if;
  if first_reply ? 'created_by' or first_reply ? 'location' then
    raise exception 'The response exposed internal report fields';
  end if;

  status_change := jsonb_build_object('kind', 'status', 'problemId', problem, 'status', 'in_review', 'note', 'Queued review');
  begin
    perform public.sync_problem_change(resident, gen_random_uuid(), status_change);
    raise exception 'A resident was able to change the status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sync_problem_change(manager, operation, status_change);
    raise exception 'A resident was able to reuse another account ID';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', manager, 'role', 'authenticated')::text, true);
  first_reply := public.sync_problem_change(manager, operation, status_change);
  second_reply := public.sync_problem_change(manager, operation, status_change);
  if first_reply->>'status' is distinct from 'in_review' or second_reply->>'status' is distinct from 'in_review'
    or (select count(*) from public.problem_updates where problem_id = problem and status = 'in_review') <> 1 then
    raise exception 'Replaying a status operation must write one history entry';
  end if;

  execute 'set local role anon';
  begin
    perform public.sync_problem_change(resident, gen_random_uuid(), create_change);
    raise exception 'An anonymous caller was able to sync a report';
  exception when insufficient_privilege then null;
  end;
end;
$test$;
rollback;
