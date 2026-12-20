import assert from 'node:assert/strict';
import {
  getNearbySearchPolicy, resolveNearbyWithPolicy, NearbyChannelSchema, ItemKindSchema, isDonationItemKind,
  type NearbyOutcome,
} from '../src';

async function main() {
  const filters = [
    ...NearbyChannelSchema.options.map(channel => ({ channel })),
    { channel: 'ewaste', itemKind: 'ict_equipment' },
    { channel: 'ewaste', itemKind: 'other_electrical' },
    ...ItemKindSchema.options.filter(isDonationItemKind).map(itemKind => ({ channel: 'donation' as const, itemKind })),
    { channel: 'donation', acceptedItem: 'Furniture' },
  ] as const;
  for (const profile of ['web', 'mobile'] as const) {
    for (const filter of filters) {
      const policy = getNearbySearchPolicy(filter, profile);
      const start = filter.channel === 'donation' || ('itemKind' in filter && filter.itemKind === 'other_electrical') ? 2 : 1;
      const limit = profile === 'web' ? 20 : 1;
      assert.deepEqual(policy, { profile, filter, limit, radiiKm: [start, 5] });
      for (const hit of [start, 5, null]) {
        const calls: unknown[] = [];
        const outcome: NearbyOutcome<string> = await resolveNearbyWithPolicy(policy, async (query) => {
          calls.push(query);
          return query.radius === hit ? ['match'] : [];
        });
        const radii = hit === start ? [start] : [start, 5];
        assert.deepEqual(calls, radii.map(radius => ({ ...filter, limit, radius })));
        assert.deepEqual(outcome, hit === null ? { status: 'empty', searchedRadiusKm: 5, expanded: true }
          : { status: 'found', points: ['match'], searchedRadiusKm: hit, expanded: hit === 5 });
      }
    }
  }
  console.log('PASS web/mobile limits, all channels, donation kinds and legacy filters at 1/5 or 2/5 km');

  for (const filter of [
    ...filters,
    { channel: 'ewaste', itemKind: 'large_household_appliance' },
    { channel: 'ewaste', itemKind: 'electric_mobility_device' },
  ] as const) {
    assert.deepEqual(getNearbySearchPolicy(filter, 'mcp'), { profile: 'mcp', filter, radiiKm: [1, 5], limit: 5 });
  }
  console.log('PASS MCP preserves 1/5 km and default limit 5 across all channels and item kinds');

  const filter = { channel: 'textile' } as const;
  const policy = getNearbySearchPolicy(filter, 'mobile');
  assert.deepEqual(await resolveNearbyWithPolicy({ ...policy, radiiKm: [1] }, async () => []),
    { status: 'empty', searchedRadiusKm: 1, expanded: false });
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
