import assert from 'node:assert/strict';
import { buildBcrsGuideResult, LOCALE_OPTIONS, nearbyRadiusHint, t, type ClassifyResult, type Locale } from '@binwhere/core';
import { answerHeaderLabel, destinationAnnouncement, languageOptionAccessibility, walkingRouteText } from './accessibility-text';
import { answerInitiallyExpanded, automaticDestination, optionalDestination } from './destination';

const paper: ClassifyResult = {
  item: 'Newspaper', status: 'recyclable', channel: 'blue_bin', confidence: 0.95, reason: 'Clean paper',
};

for (const locale of ['en', 'zh', 'ms', 'ta'] as const) {
  assert.equal(answerHeaderLabel(paper, locale),
    `${t(locale, 'channel.blue_bin')}, Newspaper, ${t(locale, 'instruction.blue_bin')}`);
  const uncertain: ClassifyResult = { ...paper, status: 'not_sure', channel: null, reason: t(locale, 'classify.notSureReason') };
  assert.ok(answerInitiallyExpanded(uncertain));
  assert.equal(automaticDestination(uncertain), null);
  assert.equal(optionalDestination(uncertain), null);
  const header = answerHeaderLabel(uncertain, locale);
  assert.equal(header, `${t(locale, 'status.not_sure')}, Newspaper, ${uncertain.reason}`);
  assert.ok(!header.includes(t(locale, 'answer.uncertainHint')));
  for (const type of ['check_container_type', 'try_return_point'] as const) {
    const next_action = { type, channel: 'return_point', title: 'Check', instruction: 'Inspect', qualification: 'Scan' } as const;
    assert.equal(answerHeaderLabel({ ...uncertain, next_action }, locale), `${t(locale, 'status.not_sure')}, Newspaper, Check`);
  }
  const guide = buildBcrsGuideResult(locale);
  const action = { ...guide, next_action: { type: 'return_container' as const, title: 'Return this container',
    instruction: 'Keep intact', qualification: 'Barcode checked at return point', channel: 'return_point' as const } };
  assert.equal(answerHeaderLabel(action, locale), `${t(locale, 'channel.return_point')}, ${guide.item}, Return this container`);
  assert.equal(destinationAnnouncement('AMK Return Point', 0.25, locale),
    `AMK Return Point, ${t(locale, 'map.straightLine')} · 250m`);
  assert.equal(nearbyRadiusHint(locale, 1, false), null);
  for (const [km, key] of [[2, 'nearby.searchRadius'], [5, 'nearby.expandedRadius']] as const) {
    const hint = nearbyRadiusHint(locale, km, km === 5);
    assert.equal(destinationAnnouncement('AMK', 1.8, locale, hint),
      `AMK, ${t(locale, 'map.straightLine')} · 1.8km. ${t(locale, key).replace('{km}', String(km))}`);
  }
  assert.equal(walkingRouteText({ distanceM: 1500, durationS: 121 }, locale), `1.5km · ~3 ${t(locale, 'shared.walk')}`);
  assert.equal(walkingRouteText({ distanceM: 20, durationS: 0 }, locale), `20m · ~1 ${t(locale, 'shared.walk')}`);
}

const expected: Record<Locale, { accessibilityLabel: string; accessibilityLanguage: string }> = {
  en: { accessibilityLabel: 'English', accessibilityLanguage: 'en' },
  zh: { accessibilityLabel: '中文', accessibilityLanguage: 'zh-Hans' },
  ms: { accessibilityLabel: 'Melayu', accessibilityLanguage: 'ms' },
  ta: { accessibilityLabel: 'தமிழ்', accessibilityLanguage: 'ta' },
};
for (const option of LOCALE_OPTIONS) assert.deepEqual(languageOptionAccessibility(option), expected[option.value]);
console.log('PASS accessibility header, destination, walking route and language option text in all four locales');
console.log('PASS uncertain answers open expanded without a location request and keep recovery text out of the spoken header');

for (const locale of ['en', 'zh', 'ms', 'ta'] as const) {
  for (const item_kind of ['large_household_appliance', 'electric_mobility_device'] as const) {
    const collection = { item: 'TV', status: 'special_handling', channel: 'ewaste', confidence: 0.9,
      reason: 'Collection', item_kind } as const;
    assert.equal(answerHeaderLabel(collection, locale),
      `${t(locale, 'channel.ewaste')}, TV, ${t(locale, 'ewaste.collection.title')}`);
  }
}
