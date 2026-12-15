import type { SeoItemEntry } from '@/data/seo-items';
import { getChannelDisplay } from '@/data/seo-items';
import type { PlanningAreaStat } from '@/lib/planning-area-stats';

export const SITE_TITLE_SUFFIX = ' | BinWhere';
export const MAX_RENDERED_TITLE_CHARS = 60;
export const MIN_META_DESC_CHARS = 110;
export const MAX_META_DESC_CHARS = 158;

/**
 * Truncates text cleanly on a word boundary so meta descriptions never get
 * clipped mid-word by search engines or flagged as too long by SEO crawlers.
 */
export function trimToWordBoundary(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const base = (lastSpace > Math.floor(maxChars * 0.6) ? slice.slice(0, lastSpace) : slice)
    .replace(/[,;:\-\u2013\u2014\s]+$/, '');
  return `${base}…`;
}

/**
 * Builds a concise item page title (without the ` | BinWhere` template suffix)
 * whose rendered `<title>` is guaranteed to stay within 60 characters.
 */
export function buildItemSeoTitle(item: SeoItemEntry): string {
  const maxBody = MAX_RENDERED_TITLE_CHARS - SITE_TITLE_SUFFIX.length; // 49
  const channel = getChannelDisplay(item.result.channel);

  const candidates = [
    `Recycle ${item.name} in Singapore (${channel.shortLabel})`,
    `How to Recycle ${item.name} in Singapore`,
    `Recycle ${item.name} in Singapore`,
    `${item.name} Recycling in Singapore`,
    `Recycle ${item.name} (Singapore)`,
    `${item.name} Recycling (SG)`,
  ];

  for (const candidate of candidates) {
    if (candidate.length <= maxBody) return candidate;
  }

  return trimToWordBoundary(`${item.name} Recycling (SG)`, maxBody);
}

/**
 * Builds a concise item meta description between 110 and 158 characters.
 */
export function buildItemSeoDescription(item: SeoItemEntry): string {
  const channel = getChannelDisplay(item.result.channel);
  const suffix = ` See NEA & BCRS rules plus nearest Singapore drop-off bins.`;
  const shortSuffix = ` Check NEA & BCRS rules and nearest Singapore drop-off bins.`;
  const reason = item.result.reason.replace(/\s+/g, ' ').trim();
  const reasonWithPeriod = /[.!?]$/.test(reason) ? reason : `${reason}.`;

  const withPrefix = `${channel.shortLabel}: ${reasonWithPeriod}`;
  if (withPrefix.length >= MIN_META_DESC_CHARS && withPrefix.length <= MAX_META_DESC_CHARS) {
    return withPrefix;
  }

  if (withPrefix.length < MIN_META_DESC_CHARS) {
    const combined = `${withPrefix}${suffix}`;
    if (combined.length <= MAX_META_DESC_CHARS) return combined;
    return trimToWordBoundary(`${withPrefix}${shortSuffix}`, MAX_META_DESC_CHARS);
  }

  if (reasonWithPeriod.length >= MIN_META_DESC_CHARS && reasonWithPeriod.length <= MAX_META_DESC_CHARS) {
    return reasonWithPeriod;
  }

  const trimmed = trimToWordBoundary(withPrefix, MAX_META_DESC_CHARS);
  return trimmed;
}

/**
 * Builds a concise 32-planning-area page title (without ` | BinWhere`) whose
 * rendered `<title>` stays within 60 characters.
 */
export function buildAreaSeoTitle(area: PlanningAreaStat): string {
  const maxBody = MAX_RENDERED_TITLE_CHARS - SITE_TITLE_SUFFIX.length; // 49

  const candidates = [
    `Recycling & BCRS Points in ${area.name}, SG`,
    `Recycling Bins & BCRS in ${area.name}`,
    `${area.name} Recycling & BCRS Map (SG)`,
    `${area.name} Recycling Points (SG)`,
  ];

  for (const candidate of candidates) {
    if (candidate.length <= maxBody) return candidate;
  }

  return trimToWordBoundary(`${area.name} Recycling (SG)`, maxBody);
}

/**
 * Builds a concise planning-area meta description between 110 and 158 chars.
 */
export function buildAreaSeoDescription(area: PlanningAreaStat): string {
  const full = `${area.counts.total.toLocaleString('en-SG')} recycling points in ${area.name}, Singapore: ${area.counts.blueBins} Blue Bins, ${area.counts.returnPoints} S$0.10 BCRS (${area.counts.returnPoints24h} 24h), ${area.counts.ewaste} E-Waste & ${area.counts.textile} Textile bins. View map.`;
  if (full.length <= MAX_META_DESC_CHARS && full.length >= MIN_META_DESC_CHARS) {
    return full;
  }

  const medium = `${area.counts.total.toLocaleString('en-SG')} recycling points in ${area.name}, Singapore: ${area.counts.blueBins} Blue Bins, ${area.counts.returnPoints} S$0.10 BCRS (${area.counts.returnPoints24h} 24h), ${area.counts.ewaste} E-Waste & ${area.counts.textile} Textile bins.`;
  if (medium.length <= MAX_META_DESC_CHARS && medium.length >= MIN_META_DESC_CHARS) {
    return medium;
  }

  const compact = `${area.counts.total.toLocaleString('en-SG')} recycling points in ${area.name}: ${area.counts.blueBins} Blue Bins, ${area.counts.returnPoints} S$0.10 BCRS (${area.counts.returnPoints24h} 24h), ${area.counts.ewaste} E-Waste & ${area.counts.textile} Textile bins.`;
  if (compact.length <= MAX_META_DESC_CHARS && compact.length >= MIN_META_DESC_CHARS) {
    return compact;
  }

  return trimToWordBoundary(medium, MAX_META_DESC_CHARS);
}
