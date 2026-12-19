import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { act, createElement, useEffect, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { getFriendlyApiError, t, type ClassifyResult, type NearbyChannel, type NearbyPoint } from '@binwhere/core';
import ResultPage from '@/components/result/ResultPage';
import NearbyListPage from '@/components/nearby/NearbyListPage';
import { useNearby } from './useNearby';

// React DOM runs the real effects and cleanup. Only text and delegated button clicks need a host.
const doc = {
  nodeType: 9,
  addEventListener() {},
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
  removeAttribute() {}
  appendChild(child: ElementStub) { this.children.push(child); }
  removeChild(child: ElementStub) { this.children.splice(this.children.indexOf(child), 1); }
  insertBefore(child: ElementStub, before: ElementStub) { this.children.splice(this.children.indexOf(before), 0, child); }
  click?: (event: object) => void;
  addEventListener(type: string, listener: (event: object) => void, capture: boolean) {
    if (type === 'click' && !capture) this.click = listener;
  }
  text(): string {
    return this.textContent + this.children.map(child => 'nodeValue' in child ? child.nodeValue : child.text()).join('');
  }
  button(label: string): ElementStub | undefined {
    if (this.tagName === 'button' && this.text() === label) return this;
    for (const child of this.children) {
      if (child instanceof ElementStub) {
        const match = child.button(label);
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
  const globals = globalThis as { window?: unknown; IS_REACT_ACT_ENVIRONMENT?: boolean };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  globals.window = { document: doc, HTMLIFrameElement: class {}, gtag: (...args: unknown[]) => events.push(args) };
  const container = new ElementStub('div');
  const root = createRoot(container as unknown as HTMLElement);
  let now = Date.now();
  mock.method(Date, 'now', () => now);
  const requests: URL[] = [];
  let respond: () => Response | Promise<Response> = () => success('textile', points);
  mock.method(globalThis, 'fetch', async (input: string) => {
    requests.push(new URL(input, 'https://example.test'));
    return respond();
  });
  function expectQueries(...filters: Record<string, string>[]) {
    assert.deepEqual(
      requests.splice(0).map(url => [url.pathname, Object.fromEntries(url.searchParams)]),
      filters.map(filter => ['/api/v1/nearby', { lat: '1.33', lng: '103.82', limit: '20', radius: '1', ...filter }]),
    );
  }
  async function show(view: ReactElement | null) {
    await act(async () => root.render(view));
    return container.text();
  }
  async function list() {
    const target = container.button(t('en', 'shared.list'));
    assert.ok(target && container.click);
    await act(async () => container.click!({ target, type: 'click', button: 0 }));
    return container.text();
  }
  let state: ReturnType<typeof useNearby>;
  function Probe({ args }: { args: Parameters<typeof useNearby> }) {
    const value = useNearby(...args);
    useEffect(() => { state = value; });
    return null;
  }
  async function query(...args: Parameters<typeof useNearby>) {
    await show(createElement(Probe, { args }));
    return state;
  }

  const textile: ClassifyResult = { item: 'Shirt', channel: 'textile', status: 'recyclable', confidence: 1, reason: 'Clean' };
  const inline = (result = textile, userLocation: typeof location | null = location, geoLoading = false) =>
    createElement(ResultPage, { result, userLocation, geoLoading, capturedImage: null, locale: 'en', onScanAgain() {} });
  const page = (result = textile) =>
    createElement(NearbyListPage, { result, userLocation: location, locale: 'en', onBack() {} });

  try {
    assert.deepEqual(await query(null, 'textile'), { points: [], loading: false, error: null });
    await query(location, null);
    assert.ok((await show(inline(textile, null))).includes(t('en', 'result.tapToFind')));
    assert.ok((await show(inline(textile, null, true))).includes(t('en', 'result.gettingLocation')));
    assert.ok((await show(inline(textile, { lat: 0, lng: 0 }))).includes(t('en', 'result.onlyInSG')));
    const unsure: ClassifyResult = { ...textile, channel: null, status: 'not_sure', reason: 'Unsure why' };
    assert.ok((await show(inline(unsure))).includes(unsure.reason));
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
    await act(async () => delayed.resolve(success('donation', [])));
    assert.deepEqual(state!, found);
    respond = () => success('donation', []);
    assert.deepEqual((await query(location, 'donation', undefined, 'books')).points, []);
    await query(location, 'donation', 'Furniture');
    expectQueries(
      { channel: 'donation', itemKind: 'books' },
      { channel: 'donation', itemKind: 'furniture' },
      { channel: 'donation', itemKind: 'books' },
      { channel: 'donation', acceptedItem: 'Furniture' },
    );
    console.log('PASS web nearby ignores stale completions and separates itemKind, acceptedItem and cancelled cache entries');

    respond = () => success('textile', []);
    assert.deepEqual(await query(location, 'textile'), { points: [], loading: false, error: null });
    now += 59_999;
    const empty = await show(inline());
    assert.ok(!empty.includes(t('en', 'nearby.noPoints')) && !empty.includes(t('en', 'result.nearbyTextileBins')));
    assert.ok((await show(page())).includes(t('en', 'nearby.noPoints')));
    expectQueries({ channel: 'textile' });
    assert.deepEqual(events, []);
    console.log('PASS web searches 1 km once, caches empty results, hides inline empty state and shows it on the nearby page');

    respond = () => Response.json({ code: 'DATA_UNAVAILABLE', error: 'Unavailable' }, { status: 503 });
    const blue: ClassifyResult = { ...textile, channel: 'blue_bin' };
    assert.deepEqual(await query(location, 'blue_bin'), { points: [], loading: false, error: 'DATA_UNAVAILABLE' });
    const message = getFriendlyApiError('DATA_UNAVAILABLE', 'en');
    assert.ok(!(await show(inline(blue))).includes(message));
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
    assert.ok((await show(inline(bulky))).includes(t('en', 'result.considerDonating')));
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
  } finally {
    await act(async () => root.unmount());
    mock.restoreAll();
    delete globals.window;
    delete globals.IS_REACT_ACT_ENVIRONMENT;
  }
}

void main();
