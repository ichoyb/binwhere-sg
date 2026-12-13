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

type EventParams = Record<string, string>;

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

export function trackNearbyView(channel: NearbyChannel, viewSource: NearbyViewSource): void {
  emitEvent('nearby_view', {
    channel,
    view_source: viewSource,
  });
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
