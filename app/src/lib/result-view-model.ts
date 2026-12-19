import {
  isSingaporeCoordinates, t,
  type ApiErrorCode, type Locale, type NearbyChannel, type NearbyPoint, type ResultPlan, type TranslationKey,
} from '@binwhere/core';
import type { NearbyViewSource } from './analytics';

export type DestinationState =
  | { kind: 'idle' | 'locating' | 'needs_location' | 'outside_singapore' }
  | { kind: 'loading' | 'found' | 'empty' }
  | { kind: 'error'; code: ApiErrorCode };

export interface ResultViewModel {
  state: DestinationState;
  heading: string | null;
  points: NearbyPoint[];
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
  nearby: { points: NearbyPoint[]; loading: boolean; error: ApiErrorCode | null },
  context: { source: NearbyViewSource; locale: Locale; userLocation: { lat: number; lng: number } | null; geoLoading?: boolean },
): ResultViewModel {
  const inline = context.source === 'result_inline';
  const heading = inline ? inlineHeading(plan, context.locale) : null;
  const alternative = inline && plan.kind === 'drop_off' && plan.role === 'donation_alternative';
  if (inline) {
    const location = context.userLocation;
    if (!plan.query) return { state: { kind: 'idle' }, heading, points: [] };
    if (!location || !isSingaporeCoordinates(location.lat, location.lng)) {
      const kind = alternative ? 'idle' : location ? 'outside_singapore'
        : context.geoLoading ? 'locating' : 'needs_location';
      return { state: { kind }, heading, points: [] };
    }
  }

  // The inline section and list retain existing rows during a refresh.
  const points = alternative ? nearby.points.slice(0, 5) : nearby.points;
  const state: DestinationState = nearby.loading ? { kind: 'loading' }
    : nearby.error ? { kind: 'error', code: nearby.error }
      : points.length ? { kind: 'found' } : { kind: 'empty' };
  return { state, heading, points };
}
