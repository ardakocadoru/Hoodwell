// HTTP-level authorization tests against the isolated local Supabase stack.
//
//   supabase db reset
//   supabase status -o env > .env.test.local
//   npm run test:integration
//
// Covers authentication (invalid credentials, unauthenticated access) and
// Task 3 scenario 4 through the real Storage API, including signed URLs.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ACCOUNTS, SEED_PASSWORD, TINY_JPEG, loadLocalEnv } from './env.ts';

const env = loadLocalEnv();
const BUCKET = 'problem-evidence';

function newClient(): SupabaseClient {
  return createClient(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function signIn(email: string): Promise<SupabaseClient> {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({ email, password: SEED_PASSWORD });
  assert.equal(error, null, `sign-in failed for ${email}: ${error?.message}`);
  return client;
}

async function createProblem(client: SupabaseClient, userId: string, description: string, lat: number, lng: number) {
  const { data, error } = await client
    .from('problems')
    .insert({ created_by: userId, category: 'road', description, lat, lng, neighbourhood_id: 'istinye' })
    .select('id')
    .single();
  assert.equal(error, null, `problem insert failed: ${error?.message}`);
  return data!.id as string;
}

async function upload(client: SupabaseClient, path: string) {
  return client.storage.from(BUCKET).upload(path, TINY_JPEG, { contentType: 'image/jpeg', upsert: false });
}

const runId = Date.now().toString(36);

describe('Authentication', () => {
  test('AUTH-P1 valid seed credentials sign in', async () => {
    const client = newClient();
    const { data, error } = await client.auth.signInWithPassword({ email: ACCOUNTS.resident, password: SEED_PASSWORD });
    assert.equal(error, null);
    assert.ok(data.session?.access_token);
  });

  test('AUTH-N1 wrong password is rejected and no session is issued', async () => {
    const client = newClient();
    const { data, error } = await client.auth.signInWithPassword({ email: ACCOUNTS.resident, password: 'wrong-password' });
    assert.ok(error, 'expected an authentication error');
    assert.equal(data.session, null);
  });

  test('AUTH-N2 unknown account is rejected', async () => {
    const client = newClient();
    const { data, error } = await client.auth.signInWithPassword({ email: `nobody-${runId}@hoodwell.test`, password: SEED_PASSWORD });
    assert.ok(error);
    assert.equal(data.session, null);
  });

  test('AUTH-N3 unauthenticated client cannot read problems', async () => {
    const { data, error } = await newClient().from('problems').select('id').limit(1);
    assert.ok(error !== null || (data ?? []).length === 0, 'anonymous read returned rows');
  });

  test('AUTH-N4 unauthenticated client cannot read outages', async () => {
    const { data, error } = await newClient().from('outages').select('id').limit(1);
    assert.ok(error !== null || (data ?? []).length === 0, 'anonymous read returned rows');
  });

  test('AUTH-N5 unauthenticated client cannot call a status-changing RPC', async () => {
    const { error } = await newClient().rpc('update_problem_status', {
      p_problem_id: '00000000-0000-0000-0000-000000000000',
      p_status: 'in_review',
    });
    assert.ok(error, 'anonymous RPC call was accepted');
  });
});

describe('Photo access and signed URLs (scenario 4)', () => {
  let owner: SupabaseClient;
  let other: SupabaseClient;
  let ownerId: string;
  let problemId: string;
  let unattachedPath: string;
  let attachedPath: string;

  before(async () => {
    owner = await signIn(ACCOUNTS.resident);
    other = await signIn(ACCOUNTS.emirganResident);
    ownerId = (await owner.auth.getUser()).data.user!.id;
    problemId = await createProblem(owner, ownerId, `QA signed URL test report ${runId}, loose paving stones.`, 41.1165, 29.0545);
    unattachedPath = `${problemId}/unattached-${runId}.jpg`;
    attachedPath = `${problemId}/attached-${runId}.jpg`;
  });

  after(async () => {
    await owner?.auth.signOut();
    await other?.auth.signOut();
  });

  test('SU-P1 owner CAN upload to own open report and attach the photo', async () => {
    assert.equal((await upload(owner, unattachedPath)).error, null);
    assert.equal((await upload(owner, attachedPath)).error, null);
    const { error } = await owner.rpc('attach_problem_photo', { p_problem_id: problemId, p_path: attachedPath });
    assert.equal(error, null, String(error?.message));
  });

  test('SU-N1 other user cannot create a signed URL for the owner\'s unattached upload', async () => {
    const { data, error } = await other.storage.from(BUCKET).createSignedUrl(unattachedPath, 60);
    assert.ok(error, 'signed URL was issued to an unauthorized user');
    assert.equal(data, null);
  });

  test('SU-N2 other user cannot download the owner\'s unattached upload', async () => {
    const { data, error } = await other.storage.from(BUCKET).download(unattachedPath);
    assert.ok(error);
    assert.equal(data, null);
  });

  test('SU-N3 other user cannot upload into the owner\'s report folder', async () => {
    const { error } = await upload(other, `${problemId}/intruder-${runId}.jpg`);
    assert.ok(error, 'upload into another user\'s report folder was accepted');
  });

  test('SU-N4 unauthenticated client cannot create a signed URL', async () => {
    const { error } = await newClient().storage.from(BUCKET).createSignedUrl(attachedPath, 60);
    assert.ok(error);
  });

  test('SU-I1 other member CAN get a signed URL for a photo attached to an active report (documented design)', async () => {
    const { data, error } = await other.storage.from(BUCKET).createSignedUrl(attachedPath, 60);
    assert.equal(error, null, String(error?.message));
    assert.ok(data?.signedUrl);
  });

  test('SU-P2 a signed URL works without a session (bearer link) and returns the exact bytes', async () => {
    const { data, error } = await owner.storage.from(BUCKET).createSignedUrl(unattachedPath, 60);
    assert.equal(error, null);
    const response = await fetch(data!.signedUrl);
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), TINY_JPEG);
  });

  test('SU-N5 a signed URL is rejected after it expires', async () => {
    const { data, error } = await owner.storage.from(BUCKET).createSignedUrl(unattachedPath, 1);
    assert.equal(error, null);
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const response = await fetch(data!.signedUrl);
    assert.notEqual(response.status, 200, 'expired signed URL still served the file');
  });

  test('SU-N6 a signed URL with a tampered token is rejected', async () => {
    const { data } = await owner.storage.from(BUCKET).createSignedUrl(unattachedPath, 60);
    const url = new URL(data!.signedUrl);
    const token = url.searchParams.get('token')!;
    url.searchParams.set('token', token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA'));
    const response = await fetch(url);
    assert.notEqual(response.status, 200, 'tampered token was accepted');
  });

  test('SU-N7 a valid token cannot be reused for a different object path', async () => {
    const { data } = await owner.storage.from(BUCKET).createSignedUrl(attachedPath, 60);
    const url = new URL(data!.signedUrl);
    url.pathname = url.pathname.replace(attachedPath, unattachedPath);
    const response = await fetch(url);
    assert.notEqual(response.status, 200, 'token for one object opened another object');
  });

  test('SU-O1 (observation) a signed URL issued before cancellation keeps working until it expires', async (t) => {
    const { data } = await other.storage.from(BUCKET).createSignedUrl(attachedPath, 300);
    const cancel = await owner.rpc('cancel_problem', { p_problem_id: problemId });
    assert.equal(cancel.error, null, String(cancel.error?.message));

    const fresh = await other.storage.from(BUCKET).createSignedUrl(attachedPath, 60);
    assert.ok(fresh.error, 'after cancellation a NEW signed URL must not be issued to another user');

    const response = await fetch(data!.signedUrl);
    t.diagnostic(`pre-cancellation signed URL returned HTTP ${response.status} after cancellation`);
  });
});
