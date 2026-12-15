import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANNING_AREAS } from '@binwhere/core';
import { SEO_ITEMS, getSeoItem } from './seo-items';
import { articles } from './media';
import { PLANNING_AREA_STATS, getAreaStatBySlug } from '@/lib/planning-area-stats';
import {
  MAX_META_DESC_CHARS,
  MAX_RENDERED_TITLE_CHARS,
  MIN_META_DESC_CHARS,
  SITE_TITLE_SUFFIX,
  buildAreaSeoDescription,
  buildAreaSeoTitle,
  buildItemSeoDescription,
  buildItemSeoTitle,
} from '@/lib/seo-meta';

function main() {
  // 1. SEO items integrity + title/description bounds
  assert.ok(SEO_ITEMS.length >= 70, `Expected at least 70 SEO items, got ${SEO_ITEMS.length}`);
  const itemSlugs = new Set<string>();
  const seenTitles = new Set<string>();
  for (const item of SEO_ITEMS) {
    assert.match(item.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `Invalid item slug: ${item.slug}`);
    assert.equal(itemSlugs.has(item.slug), false, `Duplicate item slug: ${item.slug}`);
    itemSlugs.add(item.slug);
    assert.ok(item.faqs.length >= 3, `${item.slug} must have >= 3 FAQs`);
    assert.equal(getSeoItem(item.slug)?.name, item.name);

    const renderedTitle = `${buildItemSeoTitle(item)}${SITE_TITLE_SUFFIX}`;
    assert.ok(
      renderedTitle.length <= MAX_RENDERED_TITLE_CHARS,
      `Item ${item.slug} title too long (${renderedTitle.length}): ${renderedTitle}`,
    );
    assert.equal(seenTitles.has(renderedTitle), false, `Duplicate item title: ${renderedTitle}`);
    seenTitles.add(renderedTitle);

    const desc = buildItemSeoDescription(item);
    assert.ok(
      desc.length >= MIN_META_DESC_CHARS && desc.length <= MAX_META_DESC_CHARS,
      `Item ${item.slug} meta description out of bounds (${desc.length}): ${desc}`,
    );
  }
  console.log(`PASS ${SEO_ITEMS.length} unique English SEO item pages validated (titles <= ${MAX_RENDERED_TITLE_CHARS}, descriptions ${MIN_META_DESC_CHARS}-${MAX_META_DESC_CHARS})`);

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

    const renderedTitle = `${buildAreaSeoTitle(area)}${SITE_TITLE_SUFFIX}`;
    assert.ok(
      renderedTitle.length <= MAX_RENDERED_TITLE_CHARS,
      `Area ${area.slug} title too long (${renderedTitle.length}): ${renderedTitle}`,
    );
    assert.equal(seenTitles.has(renderedTitle), false, `Duplicate area title: ${renderedTitle}`);
    seenTitles.add(renderedTitle);

    const desc = buildAreaSeoDescription(area);
    assert.ok(
      desc.length >= MIN_META_DESC_CHARS && desc.length <= MAX_META_DESC_CHARS,
      `Area ${area.slug} meta description out of bounds (${desc.length}): ${desc}`,
    );
  }

  // 3. Blog article SEO metadata bounds
  for (const article of articles) {
    const renderedTitle = `${article.seoTitle ?? article.title}${SITE_TITLE_SUFFIX}`;
    assert.ok(
      renderedTitle.length <= MAX_RENDERED_TITLE_CHARS,
      `Blog ${article.slug} title too long (${renderedTitle.length}): ${renderedTitle}`,
    );
    const desc = article.seoDescription ?? article.description;
    assert.ok(
      desc.length >= MIN_META_DESC_CHARS && desc.length <= MAX_META_DESC_CHARS,
      `Blog ${article.slug} meta description out of bounds (${desc.length}): ${desc}`,
    );
  }
  console.log(`PASS ${articles.length} blog articles validated for title/description length bounds`);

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
