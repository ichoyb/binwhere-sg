import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANNING_AREAS } from '@binwhere/core';
import { SEO_ITEMS, getGuideLinkForChannel, getRelatedSeoItems, getSeoItem } from './seo-items';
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

  // 1b. Every SEO item must receive >= 3 incoming related links (no single-inlink orphan items)
  const inlinkCounts = new Map<string, number>(SEO_ITEMS.map((item) => [item.slug, 0]));
  for (const item of SEO_ITEMS) {
    const related = getRelatedSeoItems(item, 6);
    assert.equal(related.length, 6, `${item.slug} should render 6 related items`);
    const relatedSlugs = new Set<string>();
    for (const target of related) {
      assert.notEqual(target.slug, item.slug, `${item.slug} must not link to itself`);
      assert.equal(relatedSlugs.has(target.slug), false, `${item.slug} has duplicate related link ${target.slug}`);
      relatedSlugs.add(target.slug);
      inlinkCounts.set(target.slug, (inlinkCounts.get(target.slug) ?? 0) + 1);
    }
  }
  const minInlinks = Math.min(...inlinkCounts.values());
  assert.ok(
    minInlinks >= 3,
    `Expected every SEO item to receive >= 3 related incoming links, got min ${minInlinks}`,
  );
  console.log(`PASS SEO item related-link graph balanced (min ${minInlinks} incoming related links per item)`);

  // 1c. Every channel-specific guide link must point to a real blog article and receive multiple item links
  const articleSlugs = new Set(articles.map((a) => a.slug));
  const guideInlinks = new Map<string, number>();
  for (const item of SEO_ITEMS) {
    const { href } = getGuideLinkForChannel(item.result.channel);
    const slug = href.replace(/^\/blog\//, '');
    assert.ok(articleSlugs.has(slug), `Unknown blog guide linked from ${item.slug}: ${href}`);
    guideInlinks.set(slug, (guideInlinks.get(slug) ?? 0) + 1);
  }
  for (const expectedGuide of [
    'bcrs-beverage-container-return-scheme-singapore-2026',
    'where-to-donate-and-recycle-clothes-singapore-2026',
    'e-waste-battery-power-bank-recycling-singapore-2026',
    'recycling-guide-singapore-2026',
  ]) {
    const count = guideInlinks.get(expectedGuide) ?? 0;
    assert.ok(count >= 2, `Expected guide ${expectedGuide} to receive >= 2 item page links, got ${count}`);
  }
  console.log(`PASS All 4 core blog guides linked from matching item pages (${Array.from(guideInlinks.entries()).map(([k, v]) => `${k.split('-')[0]}:${v}`).join(', ')})`);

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

  // 3. Blog article SEO metadata bounds + freshness dates
  for (const article of articles) {
    assert.match(article.date, /^\d{4}-\d{2}-\d{2}$/, `Blog ${article.slug} invalid date`);
    assert.ok(
      article.dateModified && /^\d{4}-\d{2}-\d{2}$/.test(article.dateModified) && article.dateModified >= article.date,
      `Blog ${article.slug} must set dateModified >= date`,
    );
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
  console.log(`PASS ${articles.length} blog articles validated for freshness dates and title/description length bounds`);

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
