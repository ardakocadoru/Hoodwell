-- Role-based authorization tests (Task 3) — pgTAP.
--
-- Run ONLY against the isolated local stack:
--   supabase db reset && supabase test db supabase/tests/rls
--
-- Each request is executed the way PostgREST executes it: as the
-- `authenticated` role with the user's id in `request.jwt.claims`, so Row
-- Level Security, column privileges and SECURITY DEFINER checks all apply.
-- Everything runs in one transaction and is rolled back at the end.

begin;

-- ---------------------------------------------------------------------------
-- Guard: abort unless this is a disposable database containing only the
-- synthetic seed accounts. A shared or production database would contain
-- real accounts, so the tests refuse to run there.
-- ---------------------------------------------------------------------------
do $guard$
begin
  if exists (select 1 from auth.users where email not like '%@hoodwell.test') then
    raise exception 'ABORT: non-synthetic accounts found; run these tests only on the isolated local Supabase stack';
  end if;
  if not exists (select 1 from auth.users where id = '6f1c2a4e-0001-4a8a-9d1e-000000000001') then
    raise exception 'ABORT: seed data not loaded; run `supabase db reset` first';
  end if;
end
$guard$;

select plan(47);

-- Seed accounts (supabase/seed.sql):
--   sakin   6f1c…0001  resident, İstinye
--   sorun   6f1c…0002  problem_manager (istinye, emirgan, pinar, resitpasa)
--   kesinti 6f1c…0003  outage_manager (istinye, emirgan) — NOT pinar/resitpasa
--   emirgan 6f1c…0004  resident, Emirgan
--   kontrol 6f1c…0005  problem_reviewer (4 neighbourhoods)

-- ===========================================================================
-- Setup: the resident reports two problems in İstinye.
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;

with p as (
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'road', 'QA authorization test problem A, pothole near the pier.', 41.1145, 29.0525, 'istinye')
  returning id
) select set_config('qa.pa', id::text, true) from p;

with p as (
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'lighting', 'QA authorization test problem B, broken street lamp.', 41.1160, 29.0540, 'istinye')
  returning id
) select set_config('qa.pb', id::text, true) from p;

reset role;

select isnt(current_setting('qa.pa', true), null, 'setup: resident created problem A');
select is((select status::text from public.problems where id = current_setting('qa.pa')::uuid), 'open', 'setup: problem A starts as open');

-- ===========================================================================
-- S1 — A resident must not be able to change the status of a reported issue
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$ update public.problems set status = 'resolved' where id = current_setting('qa.pa')::uuid $$,
  '42501', null,
  'S1-N1 resident cannot UPDATE problems.status directly (even on own report)');

select throws_ok(
  $$ update public.problems set status = 'in_review' where id = current_setting('qa.pa')::uuid $$,
  '42501', null,
  'S1-N1b resident cannot move own report to in_review directly');

select throws_ok(
  $$ select public.update_problem_status(current_setting('qa.pa')::uuid, 'in_review', 'resident attempt') $$,
  '42501', null,
  'S1-N2 resident cannot call update_problem_status');

select throws_ok(
  $$ select public.submit_resolution(current_setting('qa.pa')::uuid, 'Resident claims it is fixed.', null, 'No photo available.') $$,
  '42501', null,
  'S1-N3 resident cannot call submit_resolution');

select throws_ok(
  $$ insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status)
     values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'road', 'QA attempt to insert a pre-resolved report.', 41.1150, 29.0530, 'istinye', 'resolved') $$,
  '42501', null,
  'S1-N4 resident cannot supply status when creating a report');

select throws_ok(
  $$ delete from public.problems where id = current_setting('qa.pa')::uuid $$,
  '42501', null,
  'S1-N5 resident cannot DELETE a report');

select lives_ok(
  $$ select public.cancel_problem(current_setting('qa.pb')::uuid) $$,
  'S1-P1 resident CAN cancel own open report (legitimate operation)');

reset role;

select is((select status::text from public.problems where id = current_setting('qa.pa')::uuid), 'open',
  'S1-N* problem A status is still open after all resident attempts');
select isnt((select cancelled_at from public.problems where id = current_setting('qa.pb')::uuid), null,
  'S1-P1 cancel only set cancelled_at');
select is((select status::text from public.problems where id = current_setting('qa.pb')::uuid), 'open',
  'S1-P1 cancel did not change status');

-- Positive control: the problem manager can change the status in an assigned neighbourhood.
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0002-4a8a-9d1e-000000000002","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.update_problem_status(current_setting('qa.pa')::uuid, 'in_review', 'Team assigned.') $$,
  'S1-P2 problem manager CAN change status in an assigned neighbourhood');

select throws_ok(
  $$ select public.update_problem_status(current_setting('qa.pa')::uuid, 'resolved', 'Done.') $$,
  '22023', null,
  'S1-N6 even the problem manager cannot set resolved directly (second approval required)');

reset role;

select is((select status::text from public.problems where id = current_setting('qa.pa')::uuid), 'in_review',
  'S1-P2 status changed to in_review by the problem manager');

-- ===========================================================================
-- S2 — An outage officer may only create outages in assigned neighbourhoods
--      (kesinti: istinye + emirgan; NOT pinar)
-- ===========================================================================
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0003-4a8a-9d1e-000000000003","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by)
     values ('water', 'istinye', 'QA test outage in İstinye (assigned).', now() - interval '1 hour', now() + interval '3 hours',
             '6f1c2a4e-0003-4a8a-9d1e-000000000003') $$,
  'S2-P1 officer CAN create an outage in an assigned neighbourhood (İstinye)');

select lives_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by)
     values ('power', 'emirgan', 'QA test outage in Emirgan (assigned).', now(), now() + interval '2 hours',
             '6f1c2a4e-0003-4a8a-9d1e-000000000003') $$,
  'S2-P2 officer CAN create an outage in the second assigned neighbourhood (Emirgan)');

select throws_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by)
     values ('water', 'pinar', 'QA test outage in Pınar (NOT assigned).', now(), now() + interval '2 hours',
             '6f1c2a4e-0003-4a8a-9d1e-000000000003') $$,
  '42501', null,
  'S2-N1 officer cannot create an outage in an unassigned neighbourhood (Pınar)');

select throws_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by)
     values ('water', 'resitpasa', 'QA test outage in Reşitpaşa (NOT assigned).', now(), now() + interval '2 hours',
             '6f1c2a4e-0003-4a8a-9d1e-000000000003') $$,
  '42501', null,
  'S2-N2 officer cannot create an outage in an unassigned neighbourhood (Reşitpaşa)');

select throws_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by)
     values ('water', 'istinye', 'QA outage impersonating another creator.', now(), now() + interval '2 hours',
             '6f1c2a4e-0002-4a8a-9d1e-000000000002') $$,
  '42501', null,
  'S2-N3 officer cannot create an outage on behalf of another user');

select set_config('qa.o_ist',
  (select id::text from public.outages where description = 'QA test outage in İstinye (assigned).'), true);

select throws_ok(
  $$ update public.outages set neighbourhood_id = 'pinar' where id = current_setting('qa.o_ist')::uuid $$,
  '42501', null,
  'S2-N4 officer cannot move an outage into an unassigned neighbourhood');

reset role;

select is((select count(*)::int from public.outages where neighbourhood_id in ('pinar', 'resitpasa')), 0,
  'S2-N* no outage exists in unassigned neighbourhoods after the attempts');
select is((select neighbourhood_id from public.outages where id = current_setting('qa.o_ist')::uuid), 'istinye',
  'S2-N4 the İstinye outage still belongs to İstinye');

-- Users without the outage_manager role cannot create outages at all.
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, created_by)
     values ('water', 'istinye', 'QA outage by a resident.', now(), '6f1c2a4e-0001-4a8a-9d1e-000000000001') $$,
  '42501', null,
  'S2-N5 resident cannot create an outage');
reset role;

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0002-4a8a-9d1e-000000000002","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into public.outages (type, neighbourhood_id, description, starts_at, created_by)
     values ('water', 'istinye', 'QA outage by a problem manager.', now(), '6f1c2a4e-0002-4a8a-9d1e-000000000002') $$,
  '42501', null,
  'S2-N6 problem manager (no outage role) cannot create an outage');
reset role;

-- ===========================================================================
-- S3 — An Emirgan resident must not view İstinye outages
-- ===========================================================================
-- Positive control: the İstinye resident sees the İstinye outage.
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.outages where id = current_setting('qa.o_ist')::uuid), 1,
  'S3-P1 İstinye resident CAN see the İstinye outage');
select is((select count(*)::int from public.outages where neighbourhood_id = 'emirgan'), 0,
  'S3-N0 İstinye resident does not see Emirgan outages (symmetry)');
reset role;

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0004-4a8a-9d1e-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.outages where id = current_setting('qa.o_ist')::uuid), 0,
  'S3-N1 Emirgan resident cannot read the İstinye outage by id');
select is((select count(*)::int from public.outages where neighbourhood_id = 'istinye'), 0,
  'S3-N2 Emirgan resident cannot list any İstinye outage');
select ok((select count(*) from public.outages where neighbourhood_id = 'emirgan') >= 1,
  'S3-P2 Emirgan resident CAN see Emirgan outages (positive control)');
select throws_ok(
  $$ select public.close_outage(current_setting('qa.o_ist')::uuid) $$,
  '42501', null,
  'S3-N3 Emirgan resident cannot close the İstinye outage');
select throws_ok(
  $$ select public.delete_outage(current_setting('qa.o_ist')::uuid) $$,
  '42501', null,
  'S3-N4 Emirgan resident cannot delete the İstinye outage');
reset role;

select is((select count(*)::int from public.outages where id = current_setting('qa.o_ist')::uuid and closed_at is null), 1,
  'S3-N3/N4 the İstinye outage is unchanged');

-- ===========================================================================
-- S4 — A user must not access another user's photos without authorization
--      (database/RLS level; HTTP signed-URL tests are in tests/integration)
-- ===========================================================================
-- Owner (resident) has three uploads in the folder of open problem A' (new problem):
--   unattached.jpg — uploaded but never attached to the report
--   attached.jpg   — attached to the active report (visible to members by design)
-- Problem B is cancelled; its attached photo must become owner-only.
-- New problem for photos (problem A is now in_review, photos require an open report).
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
with p as (
  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id)
  values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'park', 'QA authorization test problem C, damaged park bench.', 41.1170, 29.0550, 'istinye')
  returning id
) select set_config('qa.pc', id::text, true) from p;
reset role;

-- Objects are created as the storage service would: with owner_id = uploader.
insert into storage.objects (bucket_id, name, owner, owner_id) values
  ('problem-evidence', current_setting('qa.pc') || '/unattached.jpg', '6f1c2a4e-0001-4a8a-9d1e-000000000001', '6f1c2a4e-0001-4a8a-9d1e-000000000001'),
  ('problem-evidence', current_setting('qa.pc') || '/attached.jpg',   '6f1c2a4e-0001-4a8a-9d1e-000000000001', '6f1c2a4e-0001-4a8a-9d1e-000000000001');

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ select public.attach_problem_photo(current_setting('qa.pc')::uuid, current_setting('qa.pc') || '/attached.jpg') $$,
  'S4-P1 owner CAN attach own upload to own open report');
select is((select count(*)::int from storage.objects where bucket_id = 'problem-evidence' and name like current_setting('qa.pc') || '/%'), 2,
  'S4-P2 owner CAN read both own uploads (attached and unattached)');
reset role;

-- Another user (Emirgan resident) tries to access the owner's photos.
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0004-4a8a-9d1e-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'problem-evidence' and name = current_setting('qa.pc') || '/unattached.jpg'), 0,
  'S4-N1 other user cannot read the owner''s UNATTACHED upload');
select is((select count(*)::int from storage.objects where bucket_id = 'problem-evidence' and name = current_setting('qa.pc') || '/attached.jpg'), 1,
  'S4-I1 other member CAN read a photo ATTACHED to an active report (documented design, see 0010_muhtar_assistant.sql)');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner, owner_id)
     values ('problem-evidence', current_setting('qa.pc') || '/intruder.jpg', '6f1c2a4e-0004-4a8a-9d1e-000000000004', '6f1c2a4e-0004-4a8a-9d1e-000000000004') $$,
  '42501', null,
  'S4-N2 other user cannot upload into the owner''s report folder');
select throws_ok(
  $$ select public.attach_problem_photo(current_setting('qa.pc')::uuid, current_setting('qa.pc') || '/unattached.jpg') $$,
  '42501', null,
  'S4-N3 other user cannot attach the owner''s upload to the report');
reset role;

-- After the owner cancels the report, its photos become owner-only.
select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$ select public.cancel_problem(current_setting('qa.pc')::uuid) $$, 'S4-setup owner cancels report C');
reset role;

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0004-4a8a-9d1e-000000000004","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'problem-evidence' and name = current_setting('qa.pc') || '/attached.jpg'), 0,
  'S4-N4 other user cannot read photos of a CANCELLED report');
select is((select count(*)::int from public.problem_photos where problem_id = current_setting('qa.pc')::uuid), 0,
  'S4-N5 other user cannot list photo records of a cancelled report');
reset role;

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'problem-evidence' and name = current_setting('qa.pc') || '/attached.jpg'), 1,
  'S4-P3 owner can still read own photo of the cancelled report');
reset role;

-- Pending resolution photo: visible to problem staff of that neighbourhood only.
insert into storage.objects (bucket_id, name, owner, owner_id) values
  ('resolution-evidence', current_setting('qa.pa') || '/resolution.jpg', '6f1c2a4e-0002-4a8a-9d1e-000000000002', '6f1c2a4e-0002-4a8a-9d1e-000000000002');

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0002-4a8a-9d1e-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ select public.submit_resolution(current_setting('qa.pa')::uuid, 'Pothole filled with asphalt.', current_setting('qa.pa') || '/resolution.jpg', null) $$,
  'S4-setup problem manager submits a resolution with photo');
reset role;

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0001-4a8a-9d1e-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'resolution-evidence' and name = current_setting('qa.pa') || '/resolution.jpg'), 0,
  'S4-N6 resident cannot read a PENDING resolution photo');
reset role;

select set_config('request.jwt.claims', '{"sub":"6f1c2a4e-0005-4a8a-9d1e-000000000005","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'resolution-evidence' and name = current_setting('qa.pa') || '/resolution.jpg'), 1,
  'S4-P4 reviewer (problem staff of the neighbourhood) CAN read the pending resolution photo');
reset role;

-- anon has no access to storage objects at all.
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id in ('problem-evidence', 'resolution-evidence')), 0,
  'S4-N7 anonymous client cannot read any evidence photo');
reset role;

select * from finish();
rollback;
