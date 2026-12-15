import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANNING_AREAS } from '@binwhere/core';
import { SEO_ITEMS, getSeoItem } from './seo-items';
import { PLANNING_AREA_STATS, getAreaStatBySlug } from '@/lib/planning-area-stats';

function main() {
  // 1. SEO items integrity
  assert.ok(SEO_ITEMS.length >= 70, `Expected at least 70 SEO items, got ${SEO_ITEMS.length}`);
  const itemSlugs = new Set<string>();
  for (const item of SEO_ITEMS) {
    assert.match(item.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `Invalid item slug: ${item.slug}`);
    assert.equal(itemSlugs.has(item.slug), false, `Duplicate item slug: ${item.slug}`);
    itemSlugs.add(item.slug);
    assert.ok(item.faqs.length >= 3, `${item.slug} must have >= 3 FAQs`);
    assert.equal(getSeoItem(item.slug)?.name, item.name);
  }
  console.log(`PASS ${SEO_ITEMS.length} unique English SEO item pages validated`);

  // 2. 32 Planning Areas stats match @binwhere/core and geo-snapshot manifest
  const manifestPath = join(process.cwd(), 'data', 'geo-snapshot', 'data-manifest.json');
  const manifestBytes = readFileSync(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const expectedDataVersion = createHash('sha256').update(manifestBytes).digest('hex');

  assert.equal(
    PLANNING_AREA_STATS.generatedFromDataVersion,
    expectedDataVersion,
    'planning-area-stats.json is out of sync with geo-snapshot data-manifest.json',
  );
  assert.equal(PLANNING_AREA_STATS.areas.length, PLANNING_AREAS.length);
  const coreCodes = new Set(PLANNING_AREAS.map((a) => a.code));
  const areaSlugs = new Set<string>();
  for (const area of PLANNING_AREA_STATS.areas) {
    assert.ok(coreCodes.has(area.code), `Unknown planning area code: ${area.code}`);
    assert.match(area.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `Invalid area slug: ${area.slug}`);
    assert.equal(areaSlugs.has(area.slug), false, `Duplicate area slug: ${area.slug}`);
    areaSlugs.add(area.slug);
    assert.equal(getAreaStatBySlug(area.slug)?.code, area.code);
    assert.equal(
      area.counts.total,
      area.counts.blueBins + area.counts.returnPoints + area.counts.ewaste + area.counts.textile + area.counts.donation,
      `${area.name} total count mismatch`,
    );
  }

  // Verify island totals match manifest exactly
  const s = PLANNING_AREA_STATS.islandSummary;
  assert.equal(s.blueBins, manifest.datasets.recyclingBins.featureCount);
  assert.equal(s.returnPoints, manifest.datasets.returnPoints.featureCount);
  assert.equal(s.ewaste, manifest.datasets.ewaste.featureCount);
  assert.equal(s.textile, manifest.datasets.textile.featureCount);
  assert.equal(s.donation, manifest.datasets.reuseChannels.featureCount);
  console.log(`PASS 32 planning area stats and island totals (${s.totalPoints}) match geo-snapshot`);
}

main();
