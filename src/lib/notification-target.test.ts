import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { notificationTarget } from './notification-target.ts';

const id = '6f1c2a4e-0001-4a8a-9d1e-000000000001';

test('notification data selects the matching report or outage screen', () => {
  assert.deepEqual(notificationTarget({ type: 'problem', id }), { pathname: '/problem/[id]', params: { id } });
  assert.deepEqual(notificationTarget({ type: 'resolution', problemId: id }), { pathname: '/problem/[id]', params: { id } });
  assert.deepEqual(notificationTarget({ type: 'outage', id }), { pathname: '/outage/[id]', params: { id } });
});

test('invalid notification data cannot open an arbitrary route', () => {
  assert.equal(notificationTarget(null), null);
  assert.equal(notificationTarget({ type: 'external', id }), null);
  assert.equal(notificationTarget({ type: 'problem', id: '/profile' }), null);
  assert.equal(notificationTarget({ type: 'resolution', id }), null);
});
