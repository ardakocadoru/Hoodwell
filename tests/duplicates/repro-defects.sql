-- Minimal reproductions for the duplicate-detection issue drafts (QA-002, QA-003, QA-004).
-- Run ONLY against the isolated local stack after `supabase db reset`:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -X -f tests/duplicates/repro-defects.sql
-- Every scenario runs in its own transaction and is rolled back.
\pset footer off
\set base_lat 41.1145
\set base_lng 29.0525
-- 1 m of latitude = 1/111320 degree.

\echo '== QA-002: identical reports, same category, 30 m apart (requirement: <= 35 m => duplicate)'
begin;
delete from public.problems;
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'road', 'Yolda büyük bir çukur var', :base_lat, :base_lng, 'istinye', now() - interval '1 hour');
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'road', 'Yolda büyük bir çukur var', :base_lat + 30.0 / 111320, :base_lng, 'istinye', now());
select round(extensions.st_distance(b.location, n.location)::numeric, 2) as distance_m,
       n.duplicate_of is not null as grouped_as_duplicate
from public.problems b, public.problems n
where b.created_by = '6f1c2a4e-0001-4a8a-9d1e-000000000001' and n.created_by = '6f1c2a4e-0004-4a8a-9d1e-000000000004';
rollback;

\echo '== QA-002 control: same pair 20 m apart'
begin;
delete from public.problems;
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'road', 'Yolda büyük bir çukur var', :base_lat, :base_lng, 'istinye', now() - interval '1 hour');
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'road', 'Yolda büyük bir çukur var', :base_lat + 20.0 / 111320, :base_lng, 'istinye', now());
select round(extensions.st_distance(b.location, n.location)::numeric, 2) as distance_m,
       n.duplicate_of is not null as grouped_as_duplicate
from public.problems b, public.problems n
where b.created_by = '6f1c2a4e-0001-4a8a-9d1e-000000000001' and n.created_by = '6f1c2a4e-0004-4a8a-9d1e-000000000004';
rollback;

\echo '== QA-003: different issues sharing generic words, 4 m apart (requirement: NOT duplicate)'
begin;
delete from public.problems;
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'lighting', 'Sokak lambası yanmıyor', :base_lat, :base_lng, 'istinye', now() - interval '1 hour');
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'lighting', 'Sokak lambası direği eğilmiş', :base_lat + 4.0 / 111320, :base_lng, 'istinye', now());
select b.description as earlier, n.description as later,
       round(private.text_overlap(b.description, n.description)::numeric, 3) as text_overlap,
       n.duplicate_of is not null as grouped_as_duplicate
from public.problems b, public.problems n
where b.created_by = '6f1c2a4e-0001-4a8a-9d1e-000000000001' and n.created_by = '6f1c2a4e-0004-4a8a-9d1e-000000000004';
rollback;

\echo '== QA-004: same English text, different letter case, 3 m apart (requirement: duplicate)'
begin;
delete from public.problems;
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0001-4a8a-9d1e-000000000001', 'lighting', 'LIGHTS FLICKERING', :base_lat, :base_lng, 'istinye', now() - interval '1 hour');
insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, created_at)
values ('6f1c2a4e-0004-4a8a-9d1e-000000000004', 'lighting', 'lights flickering', :base_lat + 3.0 / 111320, :base_lng, 'istinye', now());
select private.text_overlap('LIGHTS FLICKERING', 'lights flickering') as text_overlap,
       n.duplicate_of is not null as grouped_as_duplicate
from public.problems n
where n.created_by = '6f1c2a4e-0004-4a8a-9d1e-000000000004';
rollback;
