import { NearbyChannelSchema } from '@binwhere/core';
import type { Locale } from '@/lib/i18n/types';
import type { NearbyChannel } from '@/types/app';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export type BlogCtaLocation = 'article_top' | 'article_bottom' | 'blog_index';
export type BlogCtaAction = 'quick_lookup' | 'example_chip' | 'open_app';
export type AppStorePlacement =
  | 'site_header'
  | 'site_footer'
  | 'article_top'
  | 'article_bottom'
  | 'blog_index'
  | 'desktop_hero';
export type ClassifyInputType = 'photo' | 'text' | 'category' | 'bcrs_guide' | 'blog_query';
export type NearbyViewSource = 'result_inline' | 'nearby_page';

type EventParams = Record<string, string | number>;

const trackedNearbyByResult = new WeakMap<object, Set<string>>();

/**
 * Send a strictly allowlisted, PII-free event to Google Analytics (binwhere.sg web only).
 * Never pass user-entered item text, photos, or coordinates through this helper.
 */
function emitEvent(name: string, params: EventParams): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  try {
    window.gtag('event', name, params);
  } catch {
    // Analytics must never interrupt user flows.
  }
}

export function trackBlogCtaClick(params: {
  location: BlogCtaLocation;
  action: BlogCtaAction;
  articleSlug?: string;
}): void {
  const payload: EventParams = {
    cta_location: params.location,
    cta_action: params.action,
  };
  if (params.articleSlug) {
    payload.article_slug = params.articleSlug;
  }
  emitEvent('blog_cta_click', payload);
}

export function trackAppStoreClick(placement: AppStorePlacement): void {
  emitEvent('app_store_click', { placement });
}

export function trackClassifySubmit(inputType: ClassifyInputType, locale: Locale): void {
  emitEvent('classify_submit', {
    input_type: inputType,
    locale,
  });
}

export function trackUncertainRecovery(destination: 'items' | 'map'): void {
  if (destination !== 'items' && destination !== 'map') return;
  emitEvent('uncertain_recovery', { destination });
}

export function trackNearbyView(channel: NearbyChannel, viewSource: NearbyViewSource): void {
  if (!validNearbyContext(channel, viewSource)) return;
  emitEvent('nearby_view', {
    channel,
    view_source: viewSource,
  });
}

function validNearbyContext(channel: NearbyChannel, source: NearbyViewSource) {
  return NearbyChannelSchema.options.includes(channel) && (source === 'result_inline' || source === 'nearby_page');
}

type NearbyStatus = 'found' | 'empty' | 'error' | 'rate_limited';
export type NearbyRecovery = 'retry' | 'retry_location' | 'map_fallback';

export function trackNearbyQuery(
  channel: NearbyChannel, source: NearbyViewSource, status: NearbyStatus, radiusKm: number, expanded: boolean,
): void {
  if (!validNearbyContext(channel, source) || !['found', 'empty', 'error', 'rate_limited'].includes(status)
    || ![1, 2, 5].includes(radiusKm) || typeof expanded !== 'boolean') return;
  emitEvent('nearby_query', { channel, source, status, radius_km: radiusKm, expanded: expanded ? 1 : 0 });
}

export function trackNearbyRecovery(channel: NearbyChannel, source: NearbyViewSource, action: NearbyRecovery): void {
  if (!validNearbyContext(channel, source) || !['retry', 'retry_location', 'map_fallback'].includes(action)) return;
  emitEvent('nearby_recovery', { channel, source, action });
}

/**
 * Emit `nearby_view` at most once per (result object, channel, source) so view toggles
 * and back-navigation between ResultPage and NearbyListPage do not double-count.
 */
export function trackNearbyViewOnce(
  result: object,
  channel: NearbyChannel,
  source: NearbyViewSource,
): boolean {
  let seen = trackedNearbyByResult.get(result);
  if (!seen) {
    seen = new Set<string>();
    trackedNearbyByResult.set(result, seen);
  }
  const key = `${source}:${channel}`;
  if (seen.has(key)) return false;
  seen.add(key);
  trackNearbyView(channel, source);
  return true;
}
