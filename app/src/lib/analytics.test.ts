import assert from 'node:assert/strict';

import {
  trackAppStoreClick,
  trackBlogCtaClick,
  trackClassifySubmit,
  trackNearbyView,
  trackNearbyViewOnce,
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
