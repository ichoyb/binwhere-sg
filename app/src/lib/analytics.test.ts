import assert from 'node:assert/strict';

import {
  trackAppStoreClick,
  trackBlogCtaClick,
  trackClassifySubmit,
  trackNearbyQuery,
  trackNearbyRecovery,
  trackNearbyView,
  trackNearbyViewOnce,
  trackUncertainRecovery,
} from './analytics';

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS ${name}`);
}

type GtagCall = unknown[];

function withMockWindow(gtag: ((...args: unknown[]) => void) | undefined, fn: () => void) {
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = gtag ? { gtag } : {};
  try {
    fn();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
}

runTest('analytics helpers no-op safely without window or gtag', () => {
  assert.doesNotThrow(() => {
    trackBlogCtaClick({ location: 'article_top', action: 'quick_lookup', articleSlug: 'test-slug' });
    trackAppStoreClick('site_header');
    trackClassifySubmit('text', 'en');
    trackNearbyView('blue_bin', 'result_inline');
  });

  withMockWindow(undefined, () => {
    assert.doesNotThrow(() => {
      trackAppStoreClick('site_footer');
    });
  });
});

runTest('nearby outcomes and recovery clicks accept only aggregate fields and known values', () => {
  const calls: GtagCall[] = [];
  const privateText = 'private item at 1.33217,103.82056 with id 123' as never;
  withMockWindow((...args) => calls.push(args), () => {
    trackNearbyQuery('donation', 'result_inline', 'empty', 5, true);
    trackNearbyQuery('ewaste', 'nearby_page', 'rate_limited', 2, false);
    for (const action of ['retry', 'retry_location', 'map_fallback'] as const) {
      trackNearbyRecovery('textile', 'nearby_page', action);
    }
    trackNearbyQuery(privateText, 'result_inline', 'found', 1, false);
    trackNearbyQuery('donation', privateText, 'error', 2, false);
    trackNearbyQuery('textile', 'nearby_page', privateText, 1, false);
    trackNearbyQuery('textile', 'result_inline', 'empty', 1.33217, false);
    trackNearbyQuery('textile', 'nearby_page', 'empty', 5, privateText);
    trackNearbyRecovery('textile', 'nearby_page', privateText);
    trackNearbyRecovery(privateText, 'result_inline', 'retry');
    trackNearbyView('donation', privateText);
  });
  assert.deepEqual(calls, [
    ['event', 'nearby_query', { channel: 'donation', source: 'result_inline', status: 'empty', radius_km: 5, expanded: 1 }],
    ['event', 'nearby_query', { channel: 'ewaste', source: 'nearby_page', status: 'rate_limited', radius_km: 2, expanded: 0 }],
    ...['retry', 'retry_location', 'map_fallback'].map(action =>
      ['event', 'nearby_recovery', { channel: 'textile', source: 'nearby_page', action }]),
  ]);
});

runTest('uncertain recovery sends only the two allowlisted destinations', () => {
  const calls: GtagCall[] = [];
  withMockWindow((...args) => calls.push(args), () => {
    trackUncertainRecovery('items');
    trackUncertainRecovery('map');
    trackUncertainRecovery('map?lat=1.3&lng=103.8' as never);
    trackUncertainRecovery({ destination: 'items', item: 'private', userId: '123' } as never);
  });
  assert.deepEqual(calls, [
    ['event', 'uncertain_recovery', { destination: 'items' }],
    ['event', 'uncertain_recovery', { destination: 'map' }],
  ]);
});

runTest('analytics helpers swallow gtag errors so UI never breaks', () => {
  withMockWindow(() => {
    throw new Error('blocked');
  }, () => {
    assert.doesNotThrow(() => {
      trackClassifySubmit('photo', 'zh');
    });
  });
});

runTest('trackBlogCtaClick emits structured params and omits missing or empty slug', () => {
  const calls: GtagCall[] = [];
  withMockWindow((...args) => calls.push(args), () => {
    trackBlogCtaClick({
      location: 'article_top',
      action: 'example_chip',
      articleSlug: 'recycling-guide-singapore-2026',
    });
    trackBlogCtaClick({
      location: 'blog_index',
      action: 'open_app',
    });
    trackBlogCtaClick({
      location: 'article_bottom',
      action: 'open_app',
      articleSlug: '',
    });
  });

  assert.deepEqual(calls, [
    [
      'event',
      'blog_cta_click',
      {
        cta_location: 'article_top',
        cta_action: 'example_chip',
        article_slug: 'recycling-guide-singapore-2026',
      },
    ],
    [
      'event',
      'blog_cta_click',
      {
        cta_location: 'blog_index',
        cta_action: 'open_app',
      },
    ],
    [
      'event',
      'blog_cta_click',
      {
        cta_location: 'article_bottom',
        cta_action: 'open_app',
      },
    ],
  ]);
});

runTest('trackAppStoreClick, trackClassifySubmit and trackNearbyView emit expected payloads', () => {
  const calls: GtagCall[] = [];
  withMockWindow((...args) => calls.push(args), () => {
    trackAppStoreClick('article_bottom');
    trackClassifySubmit('blog_query', 'en');
    trackNearbyView('return_point', 'nearby_page');
  });

  assert.deepEqual(calls, [
    ['event', 'app_store_click', { placement: 'article_bottom' }],
    ['event', 'classify_submit', { input_type: 'blog_query', locale: 'en' }],
    ['event', 'nearby_view', { channel: 'return_point', view_source: 'nearby_page' }],
  ]);
});

runTest('trackNearbyViewOnce deduplicates per result, channel and source', () => {
  const calls: GtagCall[] = [];
  const firstResult = { item: 'Plastic bottle' };
  const secondResult = { item: 'Plastic bottle' };

  withMockWindow((...args) => calls.push(args), () => {
    assert.equal(trackNearbyViewOnce(firstResult, 'return_point', 'result_inline'), true);
    assert.equal(trackNearbyViewOnce(firstResult, 'return_point', 'result_inline'), false);
    assert.equal(trackNearbyViewOnce(firstResult, 'return_point', 'nearby_page'), true);
    assert.equal(trackNearbyViewOnce(firstResult, 'donation', 'result_inline'), true);
    assert.equal(trackNearbyViewOnce(secondResult, 'return_point', 'result_inline'), true);
  });

  assert.deepEqual(calls, [
    ['event', 'nearby_view', { channel: 'return_point', view_source: 'result_inline' }],
    ['event', 'nearby_view', { channel: 'return_point', view_source: 'nearby_page' }],
    ['event', 'nearby_view', { channel: 'donation', view_source: 'result_inline' }],
    ['event', 'nearby_view', { channel: 'return_point', view_source: 'result_inline' }],
  ]);
});
