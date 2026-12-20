import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALBA_COLLECTION_URL, applyItemKindPolicy, getResultDestinationQuery, getResultTitleKey, applyBeverageActionPolicy, t, type ClassifyResult } from '@binwhere/core';
import { mentionsBlueBin } from '../../scripts/classify-eval/release-contract';
import ResultPage from '../components/result/ResultPage';
import NearbyListPage from '../components/nearby/NearbyListPage';
import { generateShareCard } from './share-card';

async function main() {
  const original: ClassifyResult = {
    item: '塑料水瓶', status: 'not_sure', channel: null, confidence: 0.3,
    reason: '旧版资格说明', preparation: ['请重新拍摄标签'],
  };
  const result = applyBeverageActionPolicy(original, {
    beverage_product: 'prepackaged_beverage',
    visible_container_count: 'one',
    subject: 'single_prepackaged_beverage_container',
    form: 'bottle', material: 'plastic', volume_range: '150ml_to_3l',
    singapore_mark: 'unknown', explicitly_no_singapore_mark: false, purchased_outside_singapore: false,
    damaged: false, contaminated: false,
  }, 'zh', 'text');
  const markup = renderToStaticMarkup(createElement(ResultPage, {
    result, capturedImage: null, location: { kind: 'needs_location' }, locale: 'zh',
    onScanAgain() {}, onViewNearby() {}, onRequestLocation() {},
  }));
  assert.ok(markup.includes(t('zh', 'action.return.title')));
  assert.ok(markup.includes(t('zh', 'action.return.qualification')));
  assert.ok(!markup.includes('请重新拍摄标签'));
  assert.ok(!markup.includes('我们不太确定'));
  assert.ok(!markup.includes('旧版资格说明'));
  const nearby = renderToStaticMarkup(createElement(NearbyListPage, {
    result, location: { kind: 'needs_location' }, locale: 'zh', onBack() {}, onRequestLocation() {},
  }));
  assert.ok(nearby.includes('BCRS 退还点'));
  assert.ok(nearby.includes(t('zh', 'action.return.qualification')));
  assert.ok(nearby.includes('没有押金标志'));

  for (const locale of ['en', 'zh', 'ms', 'ta'] as const) {
    const render = (result: ClassifyResult) => renderToStaticMarkup(createElement(ResultPage, {
      result, capturedImage: null, location: { kind: 'needs_location' }, locale,
      onScanAgain() {}, onViewNearby() {}, onRequestLocation() {},
    }));
    const hint = t(locale, 'result.uncertainHint');
    const guide = t(locale, 'result.itemGuide');
    const map = t(locale, 'result.recyclingMap');
    for (const copy of [hint, guide, map, t(locale, 'answer.uncertainHint')]) {
      assert.ok(copy.trim());
      assert.equal(mentionsBlueBin(copy), false, copy);
      assert.doesNotMatch(copy, /蓝(?:色)?(?:回收)?桶/u);
    }
    const uncertain = render(original);
    const scan = t(locale, 'result.scanAnother');
    assert.ok(uncertain.includes(original.reason) && uncertain.includes(hint));
    assert.ok(uncertain.indexOf(original.reason) < uncertain.indexOf(hint) && uncertain.indexOf(hint) < uncertain.indexOf(scan));
    assert.equal(uncertain.split(scan).length - 1, 1);
    assert.deepEqual([...uncertain.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)/g)].map(match => match.slice(1)),
      [['/items', guide], ['/map', map]]);
    assert.ok(!uncertain.includes(t(locale, 'result.tapToFind')));

    const noRecovery = (html: string) => {
      assert.ok(!html.includes(hint) && !html.includes(guide) && !html.includes(map));
      assert.doesNotMatch(html, /href="\/(?:items|map)"/);
    };
    for (const type of ['check_container_type', 'try_return_point'] as const) {
      const html = render({ ...original, next_action: {
        type, channel: 'return_point', title: 'Check', instruction: 'Inspect', qualification: 'Scan first',
      } });
      noRecovery(html);
      assert.ok(html.includes('Scan first') && html.includes(t(locale, 'bcrs.findNearby')));
    }
    noRecovery(render({ ...original, channel: 'textile', status: 'recyclable' }));
    noRecovery(render({ ...original, channel: 'bulky_waste', status: 'special_handling' }));
    noRecovery(render({ ...original, channel: 'general_waste', status: 'not_recyclable' }));
    noRecovery(render(result));
    for (const kind of ['large_household_appliance', 'electric_mobility_device'] as const) {
      const collection = applyItemKindPolicy({ item: 'Test', status: 'special_handling', channel: 'ewaste',
        confidence: 0.9, reason: 'Model reason', tip: 'Model tip' }, kind, locale);
      const html = renderToStaticMarkup(createElement(ResultPage, {
        result: collection, capturedImage: null, location: { kind: 'locating' }, locale,
        onScanAgain() {}, onViewNearby() {}, onRequestLocation() {},
      }));
      assert.ok(html.includes(t(locale, 'ewaste.collection.title')));
      noRecovery(html);
      assert.ok(html.includes(t(locale, 'ewaste.collection.reason')));
      assert.ok(html.includes(t(locale, 'ewaste.collection.book')));
      assert.ok(html.includes(`href="${ALBA_COLLECTION_URL}"`));
      assert.ok(html.includes('target="_blank" rel="noopener noreferrer"'));
      assert.ok(!html.includes('Model tip'));
      assert.ok(!html.includes(t(locale, 'instruction.ewaste')));
      assert.ok(!html.includes(t(locale, 'result.gettingLocation')));
      assert.equal(getResultDestinationQuery(collection), null);
      assert.equal(getResultTitleKey(collection), 'ewaste.collection.title');
    }
  }
  console.log('PASS uncertain recovery links, placement and safe Web/Mobile copy in four locales, excluded for all other plans');

  // Exercise the actual canvas renderer, recording the visible text it draws.
  const drawn: string[] = [];
  const context = new Proxy({
    measureText: (value: string) => ({ width: value.length * 16 }),
    fillText: (value: string) => { drawn.push(value); },
  }, { get(target, key) { return Reflect.get(target, key) ?? (() => {}); } });
  const canvas = {
    getContext: () => context,
    toBlob: (callback: (blob: Blob) => void) => callback(new Blob(['canvas'], { type: 'image/png' })),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => canvas } });
  try {
    await generateShareCard(result, 'zh');
    const text = drawn.join('').replace(/\s/g, '');
    assert.ok(text.includes(t('zh', 'action.return.qualification').replace(/\s/g, '')));
    assert.ok(text.includes(t('zh', 'action.return.instruction').replace(/\s/g, '')));
    assert.ok(!text.includes('请重新拍摄标签'));
    assert.ok(!text.includes('旧版资格说明'));
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  }
  console.log('PASS result, nearby and canvas share preserve conditional return instructions and qualification');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
