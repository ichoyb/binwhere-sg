import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { act, createElement, Fragment, useEffect, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { getFriendlyApiError, t, type ClassifyResult, type NearbyChannel, type NearbyPoint } from '@binwhere/core';
import App from '@/components/App';
import ResultPage from '@/components/result/ResultPage';
import NearbyListPage from '@/components/nearby/NearbyListPage';
import type { DestinationLocation } from '@/lib/result-view-model';
import { ApiError, fetchNearby } from '@/lib/api-client';
import { useNearby } from './useNearby';

// React DOM runs the real effects and cleanup. Only text and delegated button clicks need a host.
const doc = {
  nodeType: 9,
  documentElement: { lang: '' },
  addEventListener() {},
  removeEventListener() {},
  createElement: (tag: string) => new ElementStub(tag),
  createElementNS: (_ns: string, tag: string) => new ElementStub(tag),
  createTextNode: (nodeValue: string) => ({ nodeValue }),
};
class ElementStub {
  nodeType = 1;
  ownerDocument = doc;
  style = {};
  children: (ElementStub | { nodeValue: string })[] = [];
  textContent = '';
  constructor(readonly tagName: string) {}
  setAttribute() {}
  hasAttribute() { return false; }
  removeAttribute() {}
  appendChild(child: ElementStub) { this.removeChild(child); this.children.push(child); }
  removeChild(child: ElementStub) {
    const index = this.children.indexOf(child);
    if (index !== -1) this.children.splice(index, 1);
  }
  insertBefore(child: ElementStub, before: ElementStub) {
    this.removeChild(child);
    this.children.splice(this.children.indexOf(before), 0, child);
  }
  click?: (event: object) => void;
  addEventListener(type: string, listener: (event: object) => void, capture: boolean) {
    if (type === 'click' && !capture) this.click = listener;
  }
  text(): string {
    return this.textContent + this.children.map(child => 'nodeValue' in child ? child.nodeValue : child.text()).join('');
  }
  button(label: string, tag = 'button'): ElementStub | undefined {
    if (this.tagName === tag && this.text() === label) return this;
    for (const child of this.children) {
      if (child instanceof ElementStub) {
        const match = child.button(label, tag);
        if (match) return match;
      }
    }
  }
}

const location = { lat: 1.33, lng: 103.82 };
const points: NearbyPoint[] = Array.from({ length: 6 }, (_, i) => ({
  ...location, name: `Stop ${i + 1}`, address: 'Park', postalCode: '', distanceKm: (i + 1) / 10,
}));
function success(channel: NearbyChannel, results: NearbyPoint[]) {
  return Response.json({ channel, center: location, count: results.length, radiusKm: 1, results });
}

async function main() {
  const events: unknown[][] = [];
  const searches: unknown[] = [];
  const recoveries: unknown[] = [];
  function gtag(...args: unknown[]) {
    if (args[1] === 'nearby_query') searches.push(args[2]);
    else if (args[1] === 'nearby_recovery') recoveries.push(args[2]);
    else events.push(args);
  }
  const globals = globalThis as { window?: unknown; document?: unknown; localStorage?: unknown; IS_REACT_ACT_ENVIRONMENT?: boolean };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(globalThis, { self: globalThis });
  globals.window = {
    document: doc, HTMLIFrameElement: class {}, gtag,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  const container = new ElementStub('div');
  const root = createRoot(container as unknown as HTMLElement);
  let now = Date.now();
  mock.method(Date, 'now', () => now);
  const requests: URL[] = [];
  let respond: () => Response | Promise<Response> = () => success('textile', points);
  const signals: AbortSignal[] = [];
  mock.method(globalThis, 'fetch', async (input: string, init?: RequestInit) => {
    if (init?.signal) signals.push(init.signal);
    requests.push(new URL(input, 'https://example.test'));
    return respond();
  });
  function expectQueries(...filters: Record<string, string>[]) {
    assert.deepEqual(
      requests.splice(0).map(url => [url.pathname, Object.fromEntries(url.searchParams)]),
      filters.map(filter => ['/api/v1/nearby', {
        lat: '1.33', lng: '103.82', limit: '20', radius: filter.channel === 'donation' ? '2' : '1', ...filter,
      }]),
    );
  }
  async function show(view: ReactElement | null) {
    await act(async () => root.render(view));
    return container.text();
  }
  async function click(label: string) {
    const target = container.button(label);
    assert.ok(target && container.click, `Missing button: ${label}`);
    await act(async () => container.click!({ target, type: 'click', button: 0 }));
    return container.text();
  }
  const list = () => click(t('en', 'shared.list'));
  const retry = () => click(t('en', 'shared.tryAgain'));
  let state: ReturnType<typeof useNearby>;
  const frames: (typeof state)[] = [];
  function Probe({ args }: { args: Parameters<typeof useNearby> }) {
    const value = useNearby(...args);
    useEffect(() => { state = value; frames.push(value); });
    return null;
  }
  async function query(...args: Parameters<typeof useNearby>) {
    frames.length = 0;
    await show(createElement(Probe, { args }));
    const { points, loading, error } = state;
    return { points, loading, error };
  }

  const textile: ClassifyResult = { item: 'Shirt', channel: 'textile', status: 'recyclable', confidence: 1, reason: 'Clean' };
  const ready = { kind: 'ready', origin: location } as const;
  const onRequestLocation = mock.fn();
  const onViewNearby = mock.fn();
  const inline = (result = textile, location: DestinationLocation = ready) =>
    createElement(ResultPage, { result, location, onRequestLocation, onViewNearby, capturedImage: null, locale: 'en', onScanAgain() {} });
  const page = (result = textile) =>
    createElement(NearbyListPage, { result, location: ready, onRequestLocation, locale: 'en', onBack() {} });

  try {
    assert.deepEqual(await query(null, 'textile'), { points: [], loading: false, error: null });
    await query(location, null);
    assert.ok((await show(inline(textile, { kind: 'needs_location' }))).includes(t('en', 'result.tapToFind')));
    assert.ok((await show(inline(textile, { kind: 'locating' }))).includes(t('en', 'result.gettingLocation')));
    assert.ok((await show(inline(textile, { kind: 'outside_singapore' }))).includes(t('en', 'result.onlyInSG')));
    const unsure: ClassifyResult = { ...textile, channel: null, status: 'not_sure', reason: 'Unsure why' };
    assert.ok((await show(inline(unsure))).includes(unsure.reason));
    assert.deepEqual(events, []);
    for (const key of ['result.itemGuide', 'result.recyclingMap'] as const) {
      const link = container.button(t('en', key), 'a');
      assert.ok(link && container.click);
      await act(async () => container.click!({ target: link, type: 'click', button: 0, metaKey: true }));
    }
    assert.deepEqual(events.splice(0), [
      ['event', 'uncertain_recovery', { destination: 'items' }],
      ['event', 'uncertain_recovery', { destination: 'map' }],
    ]);
    assert.equal(onRequestLocation.mock.callCount(), 0);
    expectQueries();
    assert.ok((await show(inline({ ...textile, channel: 'hazardous', status: 'special_handling' })))
      .includes(t('en', 'hazardous.title')));
    expectQueries();
    console.log('PASS no nearby query without a valid location and destination, with existing location and result prompts');

    const delayed = Promise.withResolvers<Response>();
    respond = () => delayed.promise;
    assert.equal((await query(location, 'donation', undefined, 'books')).loading, true);
    respond = () => success('donation', points);
    const found = await query(location, 'donation', undefined, 'furniture');
    assert.deepEqual(found, { points, loading: false, error: null });
    assert.equal(state!.expanded, false);
    const settled = state!;
    await act(async () => delayed.resolve(success('donation', [])));
    assert.deepEqual(state!, settled);
    respond = () => success('donation', []);
    assert.deepEqual((await query(location, 'donation', undefined, 'books')).points, []);
    await query(location, 'donation', 'Furniture');
    expectQueries(
      { channel: 'donation', itemKind: 'books' },
      { channel: 'donation', itemKind: 'furniture' },
      { channel: 'donation', itemKind: 'books' },
      { channel: 'donation', itemKind: 'books', radius: '5' },
      { channel: 'donation', acceptedItem: 'Furniture' },
      { channel: 'donation', acceptedItem: 'Furniture', radius: '5' },
    );
    console.log('PASS web nearby ignores stale completions and separates itemKind, acceptedItem and cancelled cache entries');

    respond = () => success('textile', []);
    assert.deepEqual(await query(location, 'textile'), { points: [], loading: false, error: null });
    now += 59_999;
    const empty = await show(inline());
    assert.ok(empty.includes(t('en', 'nearby.noMatchesWithin').replace('{km}', '5')) && empty.includes(t('en', 'result.nearbyTextileBins')));
    assert.ok(empty.includes(t('en', 'nearby.islandMap')));
    const listEmpty = await show(page());
    assert.ok(listEmpty.includes(t('en', 'nearby.noMatchesWithin').replace('{km}', '5')));
    assert.ok(listEmpty.includes(t('en', 'nearby.islandMap')));
    assert.ok((await click(t('en', 'shared.map'))).includes(t('en', 'nearby.islandMap')));
    const fallback = container.button(t('en', 'nearby.islandMap'), 'a');
    assert.ok(fallback && container.click);
    await act(async () => container.click!({ target: fallback, type: 'click', button: 0, metaKey: true }));
    assert.deepEqual(recoveries.pop(), { channel: 'textile', source: 'nearby_page', action: 'map_fallback' });
    expectQueries({ channel: 'textile' }, { channel: 'textile', radius: '5' });
    assert.deepEqual(searches, []);
    assert.deepEqual(events, []);
    console.log('PASS web searches 1 then 5 km once and shows cached empty results inline and on the nearby page');

    respond = () => Response.json({ code: 'DATA_UNAVAILABLE', error: 'Unavailable' }, { status: 503 });
    const blue: ClassifyResult = { ...textile, channel: 'blue_bin' };
    assert.deepEqual(await query(location, 'blue_bin'), { points: [], loading: false, error: 'DATA_UNAVAILABLE' });
    const message = getFriendlyApiError('DATA_UNAVAILABLE', 'en');
    assert.ok((await show(inline(blue))).includes(message));
    assert.ok((await show(page(blue))).includes(message));
    expectQueries({ channel: 'blue_bin' }, { channel: 'blue_bin' }, { channel: 'blue_bin' });
    respond = () => { throw new Error('offline'); };
    assert.equal((await query(location, 'lighting')).error, 'NETWORK_ERROR');
    respond = () => Response.json({ code: 'RATE_LIMITED', error: 'Busy' }, { status: 429 });
    assert.equal((await query(location, 'ewaste')).error, 'RATE_LIMITED');
    respond = () => Response.json({});
    assert.equal((await query(location, 'ewaste_battery')).error, 'INVALID_RESPONSE');
    expectQueries({ channel: 'lighting' }, { channel: 'ewaste' }, { channel: 'ewaste_battery' });
    assert.deepEqual(events, []);
    console.log('PASS HTTP, network and invalid response errors never expand or populate the success cache');

    now += 1;
    respond = () => success('textile', points);
    const map = await show(inline());
    assert.ok(map.includes(t('en', 'result.nearbyTextileBins')) && !map.includes('Stop 1'));
    assert.ok((await list()).includes('Stop 6'));
    assert.ok((await show(page())).includes('Stop 6'));
    await show(inline());
    expectQueries({ channel: 'textile' });
    assert.deepEqual(events, [
      ['event', 'nearby_view', { channel: 'textile', view_source: 'result_inline' }],
      ['event', 'nearby_view', { channel: 'textile', view_source: 'nearby_page' }],
    ]);
    console.log('PASS expired results refresh, inline defaults to map, page defaults to list, views deduplicate by source');

    await show(null);
    respond = () => success('donation', points);
    const bulky: ClassifyResult = { ...textile, channel: 'bulky_waste', status: 'special_handling' };
    const furniture = await show(inline(bulky));
    assert.ok(furniture.includes(t('en', 'result.considerDonating')));
    assert.ok(furniture.includes(t('en', 'nearby.searchRadius').replace('{km}', '2')));
    const donations = await list();
    assert.ok(donations.includes('Stop 5') && !donations.includes('Stop 6'));
    expectQueries({ channel: 'donation', itemKind: 'furniture' });
    assert.deepEqual(events.at(-1), ['event', 'nearby_view', { channel: 'donation', view_source: 'result_inline' }]);

    respond = () => success('return_point', points);
    for (const type of ['check_container_type', 'try_return_point'] as const) {
      const next_action = { type, channel: 'return_point', title: 'Check', instruction: 'Inspect', qualification: 'Scan first' } as const;
      const content = await show(inline({ ...unsure, next_action }));
      assert.ok(content.includes(next_action.qualification) && !content.includes(unsure.reason));
      assert.ok(content.includes(t('en', 'result.nearbyReturnPoints')));
    }
    expectQueries({ channel: 'return_point' });
    console.log('PASS bulky waste offers five furniture donors, both unconfirmed actions show return points');

    const verify: ClassifyResult = { ...unsure, next_action: {
      type: 'check_container_type', channel: 'return_point', title: 'Check', instruction: 'Inspect', qualification: 'Scan',
    } };
    const find = t('en', 'bcrs.findNearby');
    await show(inline(verify, { kind: 'needs_location' }));
    await click(find);
    assert.equal(onRequestLocation.mock.callCount(), 1);
    for (const [kind, key] of [
      ['locating', 'result.gettingLocation'],
      ['location_denied', 'nearby.locationDenied'],
      ['location_unsupported', 'nearby.locationUnsupported'],
      ['location_unavailable', 'map.locationUnavailable'],
      ['outside_singapore', 'result.onlyInSG'],
    ] as const) {
      const text = await show(inline(verify, { kind }));
      assert.ok(text.includes(t('en', key)) && !text.includes(t('en', 'result.tapToFind')));
      assert.ok(!container.button(find));
      if (kind === 'location_unavailable') await retry();
      else assert.ok(!container.button(t('en', 'shared.tryAgain')));
      assert.ok(!(await show(inline(bulky, { kind }))).includes(t('en', key)));
    }
    assert.equal(onRequestLocation.mock.callCount(), 2);
    assert.deepEqual(recoveries.pop(), { channel: 'return_point', source: 'result_inline', action: 'retry_location' });
    await show(inline(verify));
    await click(find);
    assert.equal(onViewNearby.mock.callCount(), 1);
    expectQueries();
    console.log('PASS next action and inline notices agree; only temporary location failures offer retry');

    await show(null);
    now += 60_000;
    const limited = () => Response.json({ code: 'RATE_LIMITED', error: 'Busy' }, { status: 429 });
    const rateMessage = getFriendlyApiError('RATE_LIMITED', 'en');
    const noMatch = t('en', 'nearby.noMatchesWithin').replace('{km}', '5');
    respond = limited;
    assert.ok((await show(inline(verify))).includes(rateMessage));
    respond = () => success('return_point', []);
    assert.ok((await retry()).includes(noMatch));
    respond = limited;
    assert.ok((await show(inline(blue))).includes(rateMessage));
    respond = () => success('blue_bin', points);
    assert.ok((await retry()).includes(t('en', 'result.nearbyBlueBins')));
    expectQueries({ channel: 'return_point' }, { channel: 'return_point' }, { channel: 'return_point', radius: '5' },
      { channel: 'blue_bin' }, { channel: 'blue_bin' });

    respond = () => { throw new Error('offline'); };
    const weak = await show(inline(bulky));
    assert.ok(weak.includes(t('en', 'nearby.donationUnavailable')) && !weak.includes(getFriendlyApiError('NETWORK_ERROR', 'en')));
    respond = () => success('donation', []);
    const silent = await retry();
    assert.ok(!silent.includes(noMatch) && !silent.includes(t('en', 'result.considerDonating')));
    assert.ok(!silent.includes(t('en', 'nearby.islandMap')));
    assert.ok(!container.button(t('en', 'shared.tryAgain')));
    expectQueries({ channel: 'donation', itemKind: 'furniture' }, { channel: 'donation', itemKind: 'furniture' },
      { channel: 'donation', itemKind: 'furniture', radius: '5' });
    console.log('PASS primary and verify-container errors recover; optional donation errors are quieter and empty stays silent');

    const nextTextile = { ...textile };
    const count = events.length;
    respond = limited;
    assert.ok((await show(page(nextTextile))).includes(rateMessage));
    assert.ok((await retry()).includes(rateMessage));
    assert.ok((await click(t('en', 'shared.map'))).includes(rateMessage));
    assert.equal(events.length, count);
    respond = () => success('textile', points);
    assert.ok(!(await retry()).includes(rateMessage));
    assert.ok((await list()).includes('Stop 6'));
    expectQueries({ channel: 'textile' }, { channel: 'textile' }, { channel: 'textile' });
    assert.deepEqual(events.slice(count), [['event', 'nearby_view', { channel: 'textile', view_source: 'nearby_page' }]]);
    assert.deepEqual(recoveries.slice(-2), Array(2).fill({ channel: 'textile', source: 'nearby_page', action: 'retry' }));
    console.log('PASS list and map retries requery without duplicate views');

    function expectPendingFrame() {
      const { points, error, loading } = frames[0];
      assert.deepEqual({ points, error, loading }, { points: [], error: null, loading: true });
    }
    now += 60_000;
    respond = () => success('donation', points);
    await query(location, 'donation', undefined, 'books');
    expectPendingFrame();
    respond = limited;
    await query(location, 'donation', undefined, 'furniture');
    expectPendingFrame();
    assert.equal(state!.error, 'RATE_LIMITED');
    await query(location, 'donation', undefined, 'books');
    assert.ok(frames.every(frame => !frame.error));
    assert.deepEqual(state!.points, points);
    respond = () => success('donation', points);
    await query(location, 'donation', 'Furniture');
    expectPendingFrame();
    await query(location, 'donation', 'Books');
    expectPendingFrame();
    const moved = { ...location, lat: 1.33001 };
    await query(moved, 'donation', 'Books');
    expectPendingFrame();
    respond = limited;
    await query(moved, 'blue_bin');
    expectPendingFrame();
    assert.equal(state!.error, 'RATE_LIMITED');
    assert.deepEqual(await query(null, 'blue_bin'), { points: [], loading: false, error: null });
    expectQueries(
      { channel: 'donation', itemKind: 'books' }, { channel: 'donation', itemKind: 'furniture' },
      { channel: 'donation', acceptedItem: 'Furniture' }, { channel: 'donation', acceptedItem: 'Books' },
      { channel: 'donation', acceptedItem: 'Books', lat: '1.33001' }, { channel: 'blue_bin', lat: '1.33001' },
    );
    await query(location, 'donation', undefined, 'books');
    const fresh = Promise.withResolvers<Response>();
    respond = () => fresh.promise;
    await act(async () => state!.retry());
    assert.ok(state!.loading && !state!.points.length && !state!.error);
    await act(async () => state!.retry());
    respond = () => success('donation', []);
    await act(async () => fresh.resolve(success('donation', [])));
    assert.equal(state!.searchedRadiusKm, 5);
    assert.equal(state!.expanded, true);
    assert.equal(state!.points.length, 0);
    expectQueries({ channel: 'donation', itemKind: 'books' }, { channel: 'donation', itemKind: 'books', radius: '5' });
    console.log('PASS first frames isolate every query dimension, cache clears errors and retry bypasses successful entries');

    await show(null);
    now += 60_000;
    globals.document = doc;
    const history = [textile, unsure].map((result, i) => ({
      ...result, id: String(i), item: 'Recent ' + i, timestamp: now, result,
    }));
    Object.defineProperty(globals, 'localStorage', { configurable: true, value: {
      getItem: (key: string) => key === 'binwhere_history' ? JSON.stringify(history) : 'en',
      setItem() {},
    } });
    mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    const advance = (ms: number) => act(async () => { mock.timers.tick(ms); });

    const pair = (left: ReactElement | null, right: ReactElement | null) => createElement(Fragment, null, left, right);
    const first = Promise.withResolvers<Response>();
    const second = Promise.withResolvers<Response>();
    searches.length = 0;
    respond = () => first.promise;
    await show(pair(inline(), page()));
    const signal = signals.at(-1)!;
    expectQueries({ channel: 'textile' });
    await show(pair(null, page()));
    assert.equal(signal.aborted, false);
    respond = () => second.promise;
    await act(async () => first.resolve(success('textile', [])));
    await show(pair(inline(), null));
    assert.equal(signals.at(-1), signal);
    assert.equal(signal.aborted, false);
    await act(async () => second.resolve(success('textile', points)));
    const expanded = t('en', 'nearby.expandedRadius').replace('{km}', '5');
    assert.ok(container.text().includes(expanded));
    assert.ok((await show(page())).includes(expanded));
    assert.ok((await click(t('en', 'shared.map'))).includes(expanded));
    expectQueries({ channel: 'textile', radius: '5' });
    assert.deepEqual(searches.splice(0), [
      { channel: 'textile', source: 'result_inline', status: 'found', radius_km: 5, expanded: 1 },
    ]);

    for (const cancelAt of [1, 5]) {
      const pending = Promise.withResolvers<Response>();
      respond = () => requests.length === 1 && cancelAt === 5 ? success('blue_bin', []) : pending.promise;
      await show(pair(inline(blue), page(blue)));
      const shared = signals.at(-1)!;
      await show(pair(inline(blue), null));
      assert.equal(shared.aborted, false);
      await show(null);
      assert.equal(shared.aborted, true);
      await act(async () => pending.resolve(success('blue_bin', [])));
      expectQueries(...(cancelAt === 1 ? [1] : [1, 5]).map(radius => ({ channel: 'blue_bin', radius: String(radius) })));
      assert.deepEqual(searches, []);
    }
    console.log('PASS overlapping views share each radius and cached hints; only the last release aborts, without telemetry or stale writes');

    respond = () => requests.length === 1 ? success('blue_bin', [])
      : new Response('busy', { status: 429, headers: { 'Retry-After': '3' } });
    const wait = (n: number) => t('en', 'error.rateLimitedSeconds').replace('{n}', String(n));
    assert.ok((await show(inline(blue))).includes(wait(3)));
    expectQueries({ channel: 'blue_bin' }, { channel: 'blue_bin', radius: '5' });
    assert.ok((await show(page(blue))).includes(wait(3)));
    await query(location, 'donation', undefined, 'books');
    assert.equal(state!.retryAfterSeconds, 3);
    await act(async () => state!.retry());
    assert.ok((await show(page())).includes(expanded));
    assert.ok((await show(page(blue))).includes(wait(3)));
    now += 2000;
    await advance(2000);
    assert.ok(container.text().includes(wait(1)));
    now += 1000;
    await advance(1000);
    assert.ok(container.text().includes(rateMessage));
    expectQueries();
    assert.deepEqual(searches.splice(0), [
      { channel: 'blue_bin', source: 'result_inline', status: 'rate_limited', radius_km: 5, expanded: 1 },
    ]);
    respond = () => success('blue_bin', points);
    assert.ok((await retry()).includes('Stop 1'));
    expectQueries({ channel: 'blue_bin' });
    assert.deepEqual(searches.splice(0), [
      { channel: 'blue_bin', source: 'nearby_page', status: 'found', radius_km: 1, expanded: 0 },
    ]);
    console.log('PASS expanded 429 cooldown spans queries and remounts, keeps cache usable, expires without automatic retry');

    const fan: ClassifyResult = { ...textile, item: 'Private text', channel: 'ewaste', item_kind: 'other_electrical' };
    const probe = createElement(Probe, { args: [location, 'ewaste', undefined, 'other_electrical', 'nearby_page'] });
    respond = () => Response.json({ code: 'DATA_UNAVAILABLE', error: 'Unavailable' }, { status: 503 });
    await show(pair(inline(fan), probe));
    assert.equal(state!.error, 'DATA_UNAVAILABLE');
    const refresh = Promise.withResolvers<Response>();
    respond = () => refresh.promise;
    await retry();
    await act(async () => state!.retry());
    expectQueries(...Array(2).fill({ channel: 'ewaste', itemKind: 'other_electrical', radius: '2' }));
    respond = () => success('ewaste', []);
    await act(async () => refresh.resolve(success('ewaste', [])));
    expectQueries({ channel: 'ewaste', itemKind: 'other_electrical', radius: '5' });
    assert.ok(container.text().includes(noMatch));
    assert.equal(state!.searchedRadiusKm, 5);
    assert.deepEqual(searches.splice(0), [
      { channel: 'ewaste', source: 'result_inline', status: 'error', radius_km: 2, expanded: 0 },
      { channel: 'ewaste', source: 'result_inline', status: 'empty', radius_km: 5, expanded: 1 },
    ]);
    console.log('PASS concurrent retries join one new 2/5 km search, emitting only aggregate error and empty outcomes');

    const input = { ...location, channel: 'textile' } as const;
    for (const phase of ['before', 'fetch', 'body', 'error-body']) {
      const controller = new AbortController();
      if (phase === 'before') controller.abort();
      respond = () => {
        if (phase === 'fetch') {
          controller.abort();
          throw new Error('request interrupted');
        }
        const response = phase === 'error-body' ? new Response('', { status: 503 }) : success('textile', []);
        response.json = async () => { controller.abort(); throw controller.signal.reason; };
        return response;
      };
      await assert.rejects(fetchNearby(input, controller.signal), error => error === controller.signal.reason);
    }
    respond = () => new Response('not json', { status: 429, headers: { 'Retry-After': '12s' } });
    await assert.rejects(fetchNearby(input), error =>
      error instanceof ApiError && error.code === 'RATE_LIMITED' && error.retryAfterSeconds === null);
    const retryAt = new Date(now + 9000).toUTCString();
    respond = () => new Response('', { status: 429, headers: { 'Retry-After': retryAt } });
    await assert.rejects(fetchNearby(input), error => error instanceof ApiError && error.retryAfterSeconds === 9);
    expectQueries(...Array(5).fill({ channel: 'textile', limit: '5' }));
    console.log('PASS nearby preserves abort reasons before fetch, in flight and during body reads, and handles malformed 429s');
    await show(null);
    now += 60_000;
    const attempts: Parameters<Geolocation['getCurrentPosition']>[] = [];
    const gps = { getCurrentPosition: (...args: Parameters<Geolocation['getCurrentPosition']>) => attempts.push(args) };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: gps });
    const app = () => createElement(App, { dataCounts: { recyclingBins: 0, ewaste: 0, returnPoints: 0, textile: 0, reuseChannels: 0 } });
    const back = async () => { await click(t('en', 'result.back')); await advance(300); };
    const fail = (code: number) => act(async () => attempts.at(-1)![1]!({ code } as GeolocationPositionError));
    const position = { coords: { latitude: location.lat, longitude: location.lng } } as GeolocationPosition;
    await show(app());
    await click('Recent 1');
    await back();
    await click('⚠️Hazardous Waste');
    await click('Paint');
    await back();
    await click('💻Electronics');
    await click('TV');
    await back();
    assert.equal(attempts.length, 0);
    await click('Recent 0');
    assert.ok(container.text().includes(t('en', 'result.gettingLocation')));
    assert.deepEqual(attempts[0][2], { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 });
    await fail(1);
    assert.ok(container.text().includes(t('en', 'nearby.locationDenied')));
    await advance(300);
    assert.ok(container.text().includes(t('en', 'nearby.locationDenied')));
    await back();
    await click('📄Paper & Cardboard');
    await click('Newspaper');
    await fail(2);
    await retry();
    await fail(3);
    await retry();
    await advance(14_999);
    assert.ok(container.text().includes(t('en', 'result.gettingLocation')));
    await advance(1);
    assert.ok(container.text().includes(t('en', 'map.locationUnavailable')));
    const expired = attempts.at(-1)!;
    await retry();
    await act(async () => expired[0](position));
    assert.ok(container.text().includes(t('en', 'result.gettingLocation')));
    expectQueries();
    respond = () => success('blue_bin', []);
    await act(async () => attempts.at(-1)![0](position));
    assert.ok(container.text().includes(noMatch));
    expectQueries({ channel: 'blue_bin' }, { channel: 'blue_bin', radius: '5' });
    await back();
    respond = () => success('textile', []);
    await click('Recent 0');
    expectQueries({ channel: 'textile' }, { channel: 'textile', radius: '5' });
    assert.equal(attempts.length, 5);
    console.log('PASS history and categories locate only for destinations; denied, unavailable, timeout and late fixes are isolated');

    await show(null);
    await show(app());
    await advance(5_000);
    await advance(300);
    await click(find);
    assert.equal(attempts.length, 6);
    respond = limited;
    await act(async () => attempts.at(-1)![0](position));
    await advance(300);
    assert.ok(container.text().includes(rateMessage));
    expectQueries({ channel: 'return_point' });
    console.log('PASS BCRS requests location and a fast response during the slide does not get lost or queried twice');

    await show(null);
    for (const result of [unsure, textile]) {
      if (result === textile) Reflect.deleteProperty(navigator, 'geolocation');
      let pending: string | null = JSON.stringify({ text: 'test', createdAt: now });
      Object.assign(window, { sessionStorage: { getItem: () => pending, removeItem: () => { pending = null; } } });
      respond = () => Response.json(result);
      await show(app());
      await advance(300);
      assert.equal(requests.shift()?.pathname, '/api/v1/classify');
      assert.equal(attempts.length, 6);
      assert.ok(container.text().includes(result.reason));
      assert.equal(container.text().includes(t('en', 'nearby.locationUnsupported')), result === textile);
      assert.ok(!container.button(t('en', 'shared.tryAgain')));
      await show(null);
    }
    expectQueries();
    console.log('PASS classified entries handle unsupported browsers without futile retries');
  } finally {
    await act(async () => root.unmount());
    mock.timers.reset();
    mock.restoreAll();
    Reflect.deleteProperty(navigator, 'geolocation');
    delete globals.document;
    Reflect.deleteProperty(globalThis, 'self');
    delete globals.localStorage;
    delete globals.window;
    delete globals.IS_REACT_ACT_ENVIRONMENT;
  }
}

void main();
