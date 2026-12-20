import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { t, type Locale, type ResultDestinationQuery, type ResultPlan } from '@binwhere/core';
import { destinationMapHref, parseMapParams } from '@/lib/island-map';
import { buildResultViewModel, type DestinationLocation } from '@/lib/result-view-model';
import { NearbyDestinationNotice } from './NearbyDestinationSection';

const origin = { lat: 1.33217, lng: 103.82056 };
const ready: DestinationLocation = { kind: 'ready', origin };
const empty = { loading: false, error: null, points: [], searchedRadiusKm: 1, expanded: false, retryAfterSeconds: 0 };
const found = { ...empty, points: [{ ...origin, name: 'Test', address: '', postalCode: '', distanceKm: 0.8 }] };
const modes = ['inline', 'list', 'map'] as const;
const primary = (query: ResultDestinationQuery): ResultPlan => ({ kind: 'drop_off', role: 'primary', query });

function render(
  plan: ResultPlan,
  nearby: Parameters<typeof buildResultViewModel>[1],
  location: DestinationLocation,
  mode: typeof modes[number],
  locale: Locale = 'en',
) {
  const source = mode === 'inline' ? 'result_inline' : 'nearby_page';
  const model = buildResultViewModel(plan, nearby, { location, source, locale });
  return renderToStaticMarkup(
    <NearbyDestinationNotice model={model} mode={mode} locale={locale} onRecovery={() => {}} retry={() => {}} onRequestLocation={() => {}} />,
  );
}

for (const [query, layer, filter] of [
  [{ channel: 'blue_bin' }, 'blue_bin'],
  [{ channel: 'return_point' }, 'return_point'],
  [{ channel: 'textile' }, 'textile'],
  [{ channel: 'ewaste' }, 'ewaste', 'ict'],
  [{ channel: 'ewaste', itemKind: 'ict_equipment' }, 'ewaste', 'ict'],
  [{ channel: 'ewaste', itemKind: 'other_electrical' }, 'ewaste', 'non_regulated'],
  [{ channel: 'ewaste_battery' }, 'ewaste', 'battery'],
  [{ channel: 'lighting' }, 'ewaste', 'lamp'],
  [{ channel: 'donation', itemKind: 'furniture' }, 'donation'],
  [{ channel: 'donation', itemKind: 'books' }, 'donation'],
] as const) {
  const href = '/map?layer=' + layer + (filter ? '&ewaste=' + filter : '');
  assert.equal(destinationMapHref(query), href);
  const parsed = parseMapParams(new URL(href, 'https://example.test').searchParams);
  assert.deepEqual(parsed.initialLayers, [layer]);
  assert.equal(parsed.initialEwaste, filter ?? 'all');
  const html = render(primary(query), empty, ready, 'inline');
  assert.ok(html.includes('href="' + href.replace('&', '&amp;') + '"'));
  assert.equal(html.includes(t('en', 'nearby.donationMapNote')), layer === 'donation');
}
for (const itemKind of ['large_household_appliance', 'electric_mobility_device'] as const) {
  assert.equal(destinationMapHref({ channel: 'ewaste', itemKind }), null);
}
console.log('PASS destination links round-trip through map filters without coordinates or donation promises');

const verify: ResultPlan = { kind: 'verify_container', query: { channel: 'return_point' }, action: 'try_return_point' };
const donation = primary({ channel: 'donation', itemKind: 'furniture' });
const bulky: ResultPlan = { kind: 'drop_off', role: 'donation_alternative', query: { channel: 'donation', itemKind: 'furniture' } };
for (const mode of modes) {
  for (const kind of ['location_denied', 'location_unavailable', 'location_unsupported', 'outside_singapore'] as const) {
    assert.ok(render(verify, empty, { kind }, mode).includes('href="/map?layer=return_point"'));
    assert.equal(render(bulky, empty, { kind }, mode), '');
  }
  for (const kind of ['locating', 'needs_location'] as const) {
    assert.ok(!render(verify, empty, { kind }, mode).includes('href='));
  }
  assert.equal(render(bulky, empty, ready, mode), '');
  assert.ok(!render(verify, { ...empty, error: 'NETWORK_ERROR' }, ready, mode).includes('href='));
  assert.ok(!render(verify, { ...empty, loading: true }, ready, mode).includes('href='));

  for (const locale of ['en', 'zh', 'ms', 'ta'] as const) {
    assert.equal(render(verify, found, ready, mode, locale), '');
    for (const [searchedRadiusKm, expanded, key] of [
      [2, false, 'nearby.searchRadius'],
      [5, true, 'nearby.expandedRadius'],
    ] as const) {
      const html = render(verify, { ...found, searchedRadiusKm, expanded }, ready, mode, locale);
      assert.ok(html.includes(t(locale, key).replace('{km}', String(searchedRadiusKm))));
      assert.ok(!html.includes('href='));
    }
    const html = render(donation, { ...empty, searchedRadiusKm: 5 }, ready, mode, locale);
    assert.ok(html.includes(t(locale, 'nearby.noMatchesWithin').replace('{km}', '5')));
    assert.ok(html.includes('href="/map?layer=donation"') && html.includes(t(locale, 'nearby.islandMap')));
    assert.ok(html.includes(t(locale, 'nearby.donationMapNote')));
    assert.ok(!html.includes('{km}'));
    const limited = render(verify, { ...empty, error: 'RATE_LIMITED', retryAfterSeconds: 9 }, ready, mode, locale);
    assert.ok(limited.includes(t(locale, 'error.rateLimitedSeconds').replace('{n}', '9')));
    assert.match(limited, /<button [^>]*disabled/);
  }
}
console.log('PASS inline, list and map notices in four locales, 1/2/5 km, location failures and silent bulky alternatives');
