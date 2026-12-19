import assert from 'node:assert/strict';
import { getNearbySearchPolicy, resolveNearbyWithPolicy, NearbyChannelSchema } from '../src';

async function main() {
  for (const channel of NearbyChannelSchema.options) {
    const web = getNearbySearchPolicy({ channel }, 'web');
    const mobile = getNearbySearchPolicy({ channel }, 'mobile');
    assert.deepEqual(web.radiiKm, [1]);
    assert.equal(web.limit, 20);
    assert.deepEqual(mobile.radiiKm, [1, 5]);
    assert.equal(mobile.limit, 1);
    assert.deepEqual(await resolveNearbyWithPolicy(web, async () => []), { status: 'empty', searchedRadiusKm: 1 });
    assert.deepEqual(await resolveNearbyWithPolicy(mobile, async () => []), { status: 'empty', searchedRadiusKm: 5 });
  }

  for (const filter of [
    { channel: 'donation', itemKind: 'ict_equipment' },
    { channel: 'ewaste', itemKind: 'ict_equipment' },
    { channel: 'ewaste', itemKind: 'other_electrical' },
    { channel: 'donation', itemKind: 'furniture' },
    { channel: 'donation', acceptedItem: 'Furniture' },
  ] as const) {
    const policy = getNearbySearchPolicy(filter, 'mobile');
    const calls: unknown[] = [];
    const outcome = await resolveNearbyWithPolicy(policy, async (query) => {
      calls.push(query);
      return query.radius === 1 ? [] : ['second'];
    });
    assert.deepEqual(calls, [1, 5].map(radius => ({ ...filter, limit: 1, radius })));
    assert.deepEqual(outcome, { status: 'found', points: ['second'], searchedRadiusKm: 5, expanded: true });
  }
  console.log('PASS nearby profiles preserve channel, item eligibility, limit and radius through expansion');

  const filter = { channel: 'textile' } as const;
  const policy = getNearbySearchPolicy(filter, 'mobile');
  const calls: number[] = [];
  const first = await resolveNearbyWithPolicy(policy, async ({ radius }) => {
    calls.push(radius);
    return ['first'];
  }, { nearest: async () => assert.fail('unexpected fallback') });
  assert.deepEqual(first, { status: 'found', points: ['first'], searchedRadiusKm: 1, expanded: false });
  assert.deepEqual(calls, [1]);

  const nearest = await resolveNearbyWithPolicy(policy, async ({ radius }) => {
    calls.push(radius);
    return [];
  }, { nearest: async (query) => {
    assert.deepEqual(query, { ...filter, limit: 1 });
    return ['distant'];
  } });
  assert.deepEqual(calls, [1, 1, 5]);
  assert.deepEqual(nearest, { status: 'nearest', points: ['distant'], beyondRadiusKm: 5 });
  console.log('PASS first match stops search, nearest requires explicit opt-in and exhausted radii');

  for (const code of ['RATE_LIMITED', 'NETWORK_ERROR', 'INVALID_RESPONSE', 'DATA_UNAVAILABLE']) {
    const failure = Object.assign(new Error('failure'), { code, retryAfterSeconds: 9 });
    let count = 0;
    const result = await resolveNearbyWithPolicy(policy, async () => {
      count++;
      throw failure;
    }, { nearest: async () => assert.fail('unexpected fallback') });
    assert.equal(count, 1);
    assert.equal(result.status, 'error');
    assert.equal(result.code, code);
    assert.equal(result.error, failure);
  }

  const cancellation = new Error('cancelled');
  let cancelled = false;
  const attempts: number[] = [];
  const stopped = await resolveNearbyWithPolicy(policy, async ({ radius }) => {
    attempts.push(radius);
    cancelled = true;
    return [];
  }, {
    throwIfCancelled() { if (cancelled) throw cancellation; },
    nearest: async () => assert.fail('unexpected fallback'),
  });
  assert.equal(stopped.status, 'error');
  assert.equal(stopped.error, cancellation);
  assert.deepEqual(attempts, [1]);
  console.log('PASS errors retain their original cause and cancellation prevents further attempts');
}

void main();
