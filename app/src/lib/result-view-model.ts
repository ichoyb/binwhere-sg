import {
  isSingaporeCoordinates, nearbyRadiusHint, t,
  type ApiErrorCode, type Locale, type NearbyChannel, type NearbyPoint, type ResultPlan, type TranslationKey,
} from '@binwhere/core';
import type { GeolocationState } from '@/types/app';
import type { NearbyViewSource } from './analytics';
import { destinationMapHref } from './island-map';

type LocationNotice = {
  kind: 'needs_location' | 'locating' | 'location_denied' | 'location_unavailable' | 'location_unsupported' | 'outside_singapore';
};

export type DestinationLocation = LocationNotice | { kind: 'ready'; origin: { lat: number; lng: number } };

export function getDestinationLocation(geo: GeolocationState): DestinationLocation {
  switch (geo.status) {
    case 'idle': return { kind: 'needs_location' };
    case 'locating': return { kind: 'locating' };
    case 'denied': return { kind: 'location_denied' };
    case 'unavailable': return { kind: 'location_unavailable' };
    case 'unsupported': return { kind: 'location_unsupported' };
    case 'granted':
      return isSingaporeCoordinates(geo.location.lat, geo.location.lng)
        ? { kind: 'ready', origin: geo.location }
        : { kind: 'outside_singapore' };
    default:
      throw new Error(`Unhandled geolocation state: ${geo satisfies never}`);
  }
}

export type DestinationState =
  | LocationNotice
  | { kind: 'idle' | 'loading' }
  | { kind: 'found'; radiusHint: string | null }
  | { kind: 'empty'; radiusKm: number }
  | { kind: 'error'; code: ApiErrorCode; alternative: boolean; retryAfterSeconds: number };

export interface ResultViewModel {
  state: DestinationState;
  heading: string | null;
  points: NearbyPoint[];
  mapFallback?: { href: string; note: string | null };
}

const headings: Record<NearbyChannel, TranslationKey> = {
  blue_bin: 'result.nearbyBlueBins',
  return_point: 'result.nearbyReturnPoints',
  textile: 'result.nearbyTextileBins',
  donation: 'result.nearbyDonationPoints',
  ewaste: 'result.nearbyEwastePoints',
  ewaste_battery: 'result.nearbyEwastePoints',
  lighting: 'result.nearbyEwastePoints',
};

function inlineHeading(plan: ResultPlan, locale: Locale): string | null {
  switch (plan.kind) {
    case 'uncertain':
    case 'doorstep_collection':
    case 'disposal_only':
      return null;
    case 'verify_container':
    case 'drop_off':
      if (plan.kind === 'drop_off' && plan.role === 'donation_alternative') return t(locale, 'result.considerDonating');
      return `${t(locale, 'result.nearby')} ${t(locale, headings[plan.query.channel])}`;
  }
}

export function buildResultViewModel(
  plan: ResultPlan,
  nearby: {
    points: NearbyPoint[]; loading: boolean; error: ApiErrorCode | null;
    searchedRadiusKm: number | null; expanded: boolean; retryAfterSeconds: number;
  },
  context: { source: NearbyViewSource; locale: Locale; location: DestinationLocation },
): ResultViewModel {
  const inline = context.source === 'result_inline';
  const heading = inline ? inlineHeading(plan, context.locale) : null;
  const alternative = plan.kind === 'drop_off' && plan.role === 'donation_alternative';
  const { query } = plan;
  if (!query) return { state: { kind: 'idle' }, heading, points: [] };

  const withMap = (state: DestinationState): ResultViewModel => {
    const href = destinationMapHref(query);
    const note = query.channel === 'donation' ? t(context.locale, 'nearby.donationMapNote') : null;
    return { state, heading, points: [], mapFallback: href ? { href, note } : undefined };
  };
  if (context.location.kind !== 'ready') {
    if (alternative) return { state: { kind: 'idle' }, heading, points: [] };
    if (context.location.kind === 'needs_location' || context.location.kind === 'locating') {
      return { state: context.location, heading, points: [] };
    }
    return withMap(context.location);
  }

  const points = inline && alternative ? nearby.points.slice(0, 5) : nearby.points;
  if (nearby.loading) return { state: { kind: 'loading' }, heading, points };
  if (nearby.error) {
    const state = { kind: 'error', code: nearby.error, alternative: inline && alternative, retryAfterSeconds: nearby.retryAfterSeconds } as const;
    return { state, heading, points: [] };
  }
  const { searchedRadiusKm, expanded } = nearby;
  if (points.length) {
    const radiusHint = searchedRadiusKm === null ? null : nearbyRadiusHint(context.locale, searchedRadiusKm, expanded);
    return { state: { kind: 'found', radiusHint }, heading, points };
  }
  if (alternative || searchedRadiusKm === null) return { state: { kind: 'idle' }, heading, points: [] };
  return withMap({ kind: 'empty', radiusKm: searchedRadiusKm });
}
