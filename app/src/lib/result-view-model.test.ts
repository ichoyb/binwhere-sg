import assert from 'node:assert/strict';
import { buildResultPlan, t, type ClassifyResult } from '@binwhere/core';
import { buildResultViewModel } from './result-view-model';

const result: ClassifyResult = { item: 'Books', status: 'consider_donating', channel: 'donation', reason: 'Reuse', confidence: 1 };
const primary = buildResultPlan(result);
const furniture = buildResultPlan({ ...result, status: 'special_handling', channel: 'bulky_waste' });
const location = { lat: 1.35, lng: 103.8 };
const context = { source: 'result_inline', locale: 'zh', userLocation: location } as const;
const points = Array.from({ length: 6 }, (_, i) => ({
  ...location, name: String(i), address: '', postalCode: '', distanceKm: i,
}));
const found = { points, loading: false, error: null };
const empty = { ...found, points: [] };
const page = { ...context, source: 'nearby_page' } as const;

for (const [userLocation, geoLoading, kind] of [
  [null, false, 'needs_location'],
  [null, true, 'locating'],
  [{ lat: 0, lng: 0 }, false, 'outside_singapore'],
] as const) {
  const input = { ...context, userLocation, geoLoading };
  assert.equal(buildResultViewModel(primary, empty, input).state.kind, kind);
  assert.equal(buildResultViewModel(furniture, empty, input).state.kind, 'idle');
}
const noQuery = buildResultPlan({ ...result, status: 'not_sure', channel: null });
assert.equal(buildResultViewModel(noQuery, empty, context).state.kind, 'idle');
console.log('PASS only primary inline destinations request location or show region notices');

assert.deepEqual(buildResultViewModel(primary, found, context), {
  state: { kind: 'found' },
  heading: `${t('zh', 'result.nearby')} ${t('zh', 'result.nearbyDonationPoints')}`,
  points,
});
assert.deepEqual(buildResultViewModel(furniture, found, context), {
  state: { kind: 'found' }, heading: t('zh', 'result.considerDonating'), points: points.slice(0, 5),
});
assert.deepEqual(buildResultViewModel(furniture, found, page), { state: { kind: 'found' }, heading: null, points });
for (const source of [context, page]) {
  assert.equal(buildResultViewModel(primary, empty, source).state.kind, 'empty');
  assert.deepEqual(buildResultViewModel(primary, { ...empty, error: 'RATE_LIMITED' }, source).state,
    { kind: 'error', code: 'RATE_LIMITED' });
  const refreshing = buildResultViewModel(primary, { ...found, loading: true }, source);
  assert.equal(refreshing.state.kind, 'loading');
  assert.deepEqual(refreshing.points, points);
}
console.log('PASS inline-only donation limit, localized headings, empty, error and refresh states');
