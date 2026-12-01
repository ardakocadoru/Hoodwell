/// <reference types="node" />
// Demo hesaplarını ve başlangıç verisini supabase/seed.sql olarak üretir.
//
//   npm run seed:sql
//
// Üretilen dosya Supabase SQL Editor'de (ya da MCP execute_sql ile) çalıştırılır.
// Her çalıştırmada problem ve kesinti kayıtlarını silip demo verisini baştan kurar.

import { writeFileSync } from 'node:fs';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../src/lib/demoAccounts.ts';
import { SEED_OUTAGES, SEED_PROBLEMS } from '../src/lib/seedData.ts';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const ago = (h: number) => `now() - interval '${h} hours'`;
const idOf = (email: string) => DEMO_ACCOUNTS.find((a) => a.email === email)!.id;

const users = DEMO_ACCOUNTS.map(
  (a) => `  (${q(a.id)}, ${q(a.email)}, ${q(a.fullName)})`,
).join(',\n');

const profiles = DEMO_ACCOUNTS.map((a) => `  (${q(a.id)}, ${q(a.fullName)}, ${q(a.neighbourhoodId)})`).join(',\n');

const roles = DEMO_ACCOUNTS.flatMap((a) =>
  a.grants.map((g) => `  (${q(a.id)}, ${q(g.role)}, ${q(g.neighbourhoodId)})`),
).join(',\n');

const manager = DEMO_ACCOUNTS.find((a) => a.grants.some((g) => g.role === 'problem_manager'))!;

// Kontrol yetkilisinin onayını bekleyen çözüm (ikinci yetkili onayı demosu için).
const pending = (p: (typeof SEED_PROBLEMS)[number]) =>
  p.pendingResolution
    ? `\n  insert into public.problem_resolutions (problem_id, neighbourhood_id, submitted_by, submitter_label, note, no_photo_reason, created_at)\n` +
      `  select pid, neighbourhood_id, ${q(manager.id)}, 'Problem Yönetimi · Selin', ${q(p.pendingResolution.note)}, ` +
      `${q(p.pendingResolution.noPhotoReason)}, ${ago(p.pendingResolution.hoursAgo)} from public.problems where id = pid;`
    : '';

const problems = SEED_PROBLEMS.map((p) => {
  const last = p.history.at(-1);
  const response = [...p.history].reverse().find((h) => h.note)?.note ?? null;
  const history = p.history
    .map(
      (h) =>
        `  insert into public.problem_updates (problem_id, status, note, actor_label, created_at)\n` +
        `  values (pid, ${q(h.status)}, ${h.note ? q(h.note) : 'null'}, 'Problem Yönetimi · Selin', ${ago(h.hoursAgo)});`,
    )
    .join('\n');
  return `  insert into public.problems (created_by, category, description, lat, lng, neighbourhood_id, status, response, responder_label, created_at, updated_at, resolved_at)
  values (${q(idOf(p.reporter))}, ${q(p.category)}, ${q(p.description)}, ${p.lat}, ${p.lng}, 'istinye',
          ${q(last?.status ?? 'open')}, ${response ? q(response) : 'null'}, ${last ? q('Problem Yönetimi · Selin') : 'null'},
          ${ago(p.hoursAgo)}, ${last ? ago(last.hoursAgo) : ago(p.hoursAgo)}, ${last?.status === 'resolved' ? ago(last.hoursAgo) : 'null'})
  returning id into pid;${history ? '\n' + history : ''}${pending(p)}`;
}).join('\n\n');

const outageManager = DEMO_ACCOUNTS.find((a) => a.grants.some((g) => g.role === 'outage_manager'))!;
const outages = SEED_OUTAGES.map(
  (o) =>
    `  (${q(o.type)}, ${q(o.neighbourhoodId)}, ${q(o.description)}, now() + interval '${o.startsInHours} hours', ` +
    `${o.durationHours == null ? 'null' : `now() + interval '${o.startsInHours + o.durationHours} hours'`}, ${q(outageManager.id)})`,
).join(',\n');

const sql = `-- Hoodwell demo verisi · scripts/build-seed-sql.ts tarafından üretildi, elle düzenlemeyin.
-- Demo hesapları (şifre: ${DEMO_PASSWORD}), roller, örnek bildirimler ve kesintiler.
-- Çalıştırıldığında mevcut problem ve kesinti kayıtları silinir; prova sonrası sıfırlamak için de kullanılır.

do $seed$
declare
  pid uuid;
  u record;
begin
  for u in select * from (values
${users}
  ) as t(id, email, full_name) loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, phone_change, phone_change_token, reauthentication_token
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
      extensions.crypt(${q(DEMO_PASSWORD)}, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name), now(), now(),
      '', '', '', '', '', '', '', ''
    )
    on conflict (id) do update set encrypted_password = excluded.encrypted_password, email_confirmed_at = now();

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id::uuid, u.id, 'email',
            jsonb_build_object('sub', u.id, 'email', u.email, 'email_verified', true), now(), now(), now())
    on conflict do nothing;
  end loop;

  insert into public.profiles (id, full_name, neighbourhood_id) values
${profiles}
  on conflict (id) do update set full_name = excluded.full_name, neighbourhood_id = excluded.neighbourhood_id;

  delete from public.staff_roles where user_id in (${DEMO_ACCOUNTS.map((a) => q(a.id)).join(', ')});
  insert into public.staff_roles (user_id, role, neighbourhood_id) values
${roles};

  delete from public.problems;
  delete from public.outages;

${problems}

  insert into public.outages (type, neighbourhood_id, description, starts_at, ends_at, created_by) values
${outages};
end
$seed$;
`;

writeFileSync(new URL('../supabase/seed.sql', import.meta.url), sql);
console.log('supabase/seed.sql yazıldı.');
