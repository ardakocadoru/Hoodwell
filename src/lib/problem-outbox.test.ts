import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createProblemOutbox, type DeliveredProblemChange, type PendingProblemChange } from './problem-outbox.ts';
import { AppError } from './types.ts';

const change: PendingProblemChange['change'] = {
  kind: 'status', problemId: 'report-1', status: 'in_review', note: 'İnceleme başladı',
};
const first: PendingProblemChange = { id: 'first', change };
const second: PendingProblemChange = { id: 'second', change };
const delivery: DeliveredProblemChange = {
  problem: {
    id: 'report-1', neighbourhoodId: 'istinye', category: 'road', description: 'Broken sidewalk',
    lat: 41.11, lng: 29.05, status: 'in_review', mine: false, response: null, responderLabel: null,
    createdAt: '', updatedAt: '', resolvedAt: null, resolutionPhotoPath: null, duplicateOf: null,
  },
  photoFailed: false,
};

function fixture() {
  const disk = new Map<string, PendingProblemChange[]>();
  const sends: [string, string][] = [];
  const disposed: string[] = [];
  let connectedOwner: string | null = null;
  let send = async (_entry: PendingProblemChange) => delivery;
  const create = () => createProblemOutbox({
    read: async (owner) => disk.get(owner) ?? [],
    write: async (owner, entries) => { disk.set(owner, entries); },
    canSend: (owner) => connectedOwner === owner,
    send: async (owner, entry) => {
      sends.push([owner, entry.id]);
      return send(entry);
    },
    changed: () => undefined,
    delivered: () => undefined,
    dispose: (_owner, entry) => { disposed.push(entry.id); },
  });
  return {
    create, disk, sends, disposed,
    connect: (owner: string) => { connectedOwner = owner; },
    intercept: (fn: typeof send) => { send = fn; },
  };
}

test('persists offline submissions across a restart and only flushes for the active account', async () => {
  const f = fixture();
  assert.deepEqual(await f.create().submit('a', first), { state: 'queued' });
  assert.deepEqual(await f.create().submit('b', second), { state: 'queued' });
  assert.deepEqual(f.sends, []);

  const restarted = f.create();
  f.connect('b');
  await restarted.flush('a');
  await restarted.flush('b');
  assert.deepEqual(f.sends, [['b', 'second']]);
  assert.deepEqual(f.disk.get('a'), [first]);
  assert.deepEqual(f.disk.get('b'), []);

  f.connect('a');
  await restarted.flush('a');
  assert.deepEqual(f.sends, [['b', 'second'], ['a', 'first']]);
  assert.deepEqual(f.disk.get('a'), []);
});

test('uses the same operation ID on a retry and serializes reconnect events', async () => {
  const f = fixture();
  f.connect('a');
  f.intercept(async () => { throw new AppError('network', 'network'); });
  const outbox = f.create();
  assert.deepEqual(await outbox.submit('a', first), { state: 'queued' });
  assert.deepEqual(f.disk.get('a'), [first]);

  f.intercept(async () => delivery);
  await Promise.all([outbox.flush('a'), outbox.flush('a'), outbox.flush('a')]);
  assert.deepEqual(f.sends, [['a', 'first'], ['a', 'first']]);
  assert.deepEqual(f.disposed, ['first']);
});

test('keeps rejected background entries visible and continues delivering later changes', async () => {
  const f = fixture();
  const outbox = f.create();
  await outbox.submit('a', first);
  await outbox.submit('a', second);
  f.connect('a');
  f.intercept(async (entry) => {
    if (entry.id === first.id) throw new AppError('manageForbidden', 'forbidden');
    return delivery;
  });

  await outbox.flush('a');
  assert.deepEqual(f.disk.get('a'), [{ ...first, error: 'manageForbidden' }]);
  assert.deepEqual(f.disposed, ['second']);
  await outbox.discardRejected('a');
  assert.deepEqual(f.disk.get('a'), []);
  assert.deepEqual(f.disposed, ['second', 'first']);
});

test('returns an immediate validation error to the current form', async () => {
  const f = fixture();
  const outbox = f.create();
  f.connect('a');
  f.intercept(async () => { throw new AppError('invalidTransition', 'validation'); });
  assert.deepEqual(await outbox.submit('a', first), { state: 'rejected', error: 'invalidTransition' });
  assert.deepEqual(f.disk.get('a'), []);
});

test('can save a new offline change while a previous request is still in flight', async () => {
  const f = fixture();
  const outbox = f.create();
  f.connect('a');
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<DeliveredProblemChange>();
  f.intercept(async () => {
    started.resolve();
    return response.promise;
  });
  const sending = outbox.submit('a', first);
  await started.promise;
  f.connect('b');
  assert.deepEqual(await outbox.submit('a', second), { state: 'queued' });
  assert.deepEqual(f.disk.get('a'), [first, second]);
  response.resolve(delivery);
  assert.equal((await sending).state, 'sent');
  assert.deepEqual(f.disk.get('a'), [second]);
});
