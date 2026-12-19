'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  getFriendlyApiError, isSingaporeCoordinates, t,
  type ClassifyResult, type Locale, type ResultPlan,
} from '@binwhere/core';
import { useNearby } from '@/hooks/useNearby';
import { trackNearbyViewOnce } from '@/lib/analytics';
import { buildResultViewModel, type DestinationState } from '@/lib/result-view-model';
import RecyclingPointCard from '@/components/shared/RecyclingPointCard';
import ViewToggle from './ViewToggle';

const NearbyMapView = dynamic(() => import('./NearbyMapView'), { ssr: false });

type Props = {
  result: ClassifyResult;
  plan: ResultPlan;
  userLocation: { lat: number; lng: number } | null;
  locale: Locale;
} & (
  | { source: 'result_inline'; geoLoading?: boolean; onRequestLocation?: () => void }
  | { source: 'nearby_page'; mode: 'list' | 'map' }
);

function inlineNotice(state: DestinationState, locale: Locale, onRequestLocation?: () => void) {
  switch (state.kind) {
    case 'locating':
      return (
        <div className="bg-blue-50 rounded-card p-4 border border-blue-100 text-center">
          <p className="text-caption text-blue-700 font-medium">{t(locale, 'result.gettingLocation')}</p>
        </div>
      );
    case 'needs_location':
      return (
        <button
          onClick={onRequestLocation}
          className="w-full bg-blue-50 rounded-card p-4 border border-blue-100 text-center active:bg-blue-100/70"
        >
          <p className="text-caption text-blue-700 font-medium">{t(locale, 'result.tapToFind')}</p>
          <p className="text-caption text-blue-500 mt-1">{t(locale, 'result.requiresLocation')}</p>
        </button>
      );
    case 'outside_singapore':
      return (
        <div className="bg-amber-50 rounded-card p-4 border border-amber-100 text-center">
          <p className="text-caption text-amber-700 font-medium">{t(locale, 'result.onlyInSG')}</p>
          <p className="text-caption text-amber-500 mt-1">{t(locale, 'result.sgDataOnly')}</p>
        </div>
      );
    case 'loading':
      return (
        <div className="bg-white rounded-card p-4 border border-gray-100 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/3 mb-2" />
          <div className="h-3 bg-gray-200 rounded w-2/3" />
        </div>
      );
    case 'empty':
    case 'error':
    case 'idle':
    case 'found':
      return null;
    default:
      throw new Error(`Unhandled destination state: ${state satisfies never}`);
  }
}

export default function NearbyDestinationSection(props: Props) {
  const { plan, userLocation, result, locale, source } = props;
  const channel = plan.query?.channel ?? null;
  const inline = source === 'result_inline';
  const [inlineMode, setInlineMode] = useState<'list' | 'map'>('map');
  const mode = inline ? inlineMode : props.mode;
  const origin = inline && userLocation && !isSingaporeCoordinates(userLocation.lat, userLocation.lng)
    ? null : userLocation;
  const nearby = useNearby(origin, channel, undefined, plan.query?.itemKind);
  const { heading, points, state } = buildResultViewModel(plan, nearby, props);

  useEffect(() => {
    if (channel && points.length) trackNearbyViewOnce(result, channel, source);
  }, [result, channel, source, points.length]);

  const cards = mode === 'list' && points.map((point, i) => (
    <RecyclingPointCard key={`${point.name}-${i}`} point={point} locale={locale} />
  ));
  const map = mode === 'map' && points.length > 0 && (
    <div
      className={inline ? 'rounded-card overflow-hidden border border-gray-100' : undefined}
      style={{ height: inline ? '350px' : 'calc(100dvh - 52px)' }}
    >
      <NearbyMapView points={points} userLocation={userLocation} channel={channel} locale={locale} />
    </div>
  );

  if (inline) {
    const notice = inlineNotice(state, locale, props.onRequestLocation);
    if (!heading || !points.length) return notice;
    return (
      <>
        {notice}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-caption font-semibold text-gray-700 min-w-0">{heading}</h3>
            <ViewToggle mode={mode} onChange={setInlineMode} locale={locale} />
          </div>
          {mode === 'list' ? <div className="space-y-2">{cards}</div> : map}
        </div>
      </>
    );
  }

  const error = state.kind === 'error' ? getFriendlyApiError(state.code, locale) : null;
  if (mode === 'list') {
    return (
      <div className="px-4 py-4 space-y-2">
        {state.kind === 'loading' && [1, 2, 3].map(i => (
          <div key={i} className="bg-white rounded-card p-4 border border-gray-100 animate-pulse">
            <div className="h-4 bg-gray-200 rounded w-2/3 mb-2" />
            <div className="h-3 bg-gray-200 rounded w-1/2" />
          </div>
        ))}
        {error && <p className="text-center text-sm text-red-500 py-4">{error}</p>}
        {state.kind === 'empty' && (
          <p className="text-center text-sm text-gray-400 py-8">{t(locale, 'nearby.noPoints')}</p>
        )}
        {cards}
      </div>
    );
  }

  if (state.kind === 'found') return map;
  return (
    <div className="flex items-center justify-center py-20">
      {state.kind === 'loading' && <div className="text-sm text-gray-400">{t(locale, 'nearby.loadingMap')}</div>}
      {error && <p className="text-sm text-red-500">{error}</p>}
      {state.kind === 'empty' && <p className="text-sm text-gray-400">{t(locale, 'nearby.noPoints')}</p>}
    </div>
  );
}
