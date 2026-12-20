import assert from 'node:assert/strict';
import { buildResultPlan, t, type ClassifyResult } from '@binwhere/core';
import { buildResultViewModel, getDestinationLocation } from './result-view-model';

const result: ClassifyResult = { item: 'Books', status: 'consider_donating', channel: 'donation', reason: 'Reuse', confidence: 1 };
const primary = buildResultPlan(result);
const furniture = buildResultPlan({ ...result, status: 'special_handling', channel: 'bulky_waste' });
const location = { lat: 1.35, lng: 103.8 };
const context = { source: 'result_inline', locale: 'zh', location: getDestinationLocation({ status: 'granted', location }) } as const;
const points = Array.from({ length: 6 }, (_, i) => ({
  ...location, name: String(i), address: '', postalCode: '', distanceKm: i,
}));
const found = { points, loading: false, error: null, searchedRadiusKm: 1, expanded: false, retryAfterSeconds: 0 };
const empty = { ...found, points: [] };
const page = { ...context, source: 'nearby_page' } as const;

for (const [geo, kind] of [
  [{ status: 'idle' }, 'needs_location'],
  [{ status: 'locating' }, 'locating'],
  [{ status: 'denied' }, 'location_denied'],
  [{ status: 'unavailable' }, 'location_unavailable'],
  [{ status: 'unsupported' }, 'location_unsupported'],
  [{ status: 'granted', location: { lat: 0, lng: 0 } }, 'outside_singapore'],
] as const) {
  const input = { ...context, location: getDestinationLocation(geo) };
  assert.equal(buildResultViewModel(primary, found, input).state.kind, kind);
  assert.deepEqual(buildResultViewModel(primary, found, input).points, []);
  assert.equal(buildResultViewModel(furniture, found, input).state.kind, 'idle');
  assert.equal(buildResultViewModel(primary, empty, { ...input, source: 'nearby_page' }).state.kind, kind);
}
const noQuery = buildResultPlan({ ...result, status: 'not_sure', channel: null });
assert.equal(buildResultViewModel(noQuery, empty, context).state.kind, 'idle');
console.log('PASS only primary inline destinations request location or show region notices');

assert.deepEqual(buildResultViewModel(primary, found, context), {
  state: { kind: 'found', radiusHint: null },
  heading: `${t('zh', 'result.nearby')} ${t('zh', 'result.nearbyDonationPoints')}`,
  points,
});
assert.deepEqual(buildResultViewModel(furniture, found, context), {
  state: { kind: 'found', radiusHint: null }, heading: t('zh', 'result.considerDonating'), points: points.slice(0, 5),
});
assert.deepEqual(buildResultViewModel(furniture, found, page), { state: { kind: 'found', radiusHint: null }, heading: null, points });
assert.equal(buildResultViewModel(furniture, empty, context).state.kind, 'idle');
assert.deepEqual(buildResultViewModel(furniture, { ...empty, error: 'NETWORK_ERROR' }, context).state,
  { kind: 'error', code: 'NETWORK_ERROR', alternative: true, retryAfterSeconds: 0 });
for (const source of [context, page]) {
  assert.deepEqual(buildResultViewModel(primary, empty, source).state, { kind: 'empty', radiusKm: 1 });
  assert.deepEqual(buildResultViewModel(primary, { ...empty, error: 'RATE_LIMITED' }, source).state,
    { kind: 'error', code: 'RATE_LIMITED', alternative: false, retryAfterSeconds: 0 });
  const refreshing = buildResultViewModel(primary, { ...found, loading: true }, source);
  assert.equal(refreshing.state.kind, 'loading');
  assert.deepEqual(refreshing.points, points);
}
console.log('PASS inline-only donation limit, localized headings, empty, error and refresh states');
