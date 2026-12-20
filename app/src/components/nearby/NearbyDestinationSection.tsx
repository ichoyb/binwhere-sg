'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  getFriendlyApiError, rateLimitMessage, t,
  type ClassifyResult, type Locale, type ResultPlan,
} from '@binwhere/core';
import { useNearby } from '@/hooks/useNearby';
import { trackNearbyRecovery, trackNearbyViewOnce, type NearbyRecovery } from '@/lib/analytics';
import { buildResultViewModel, type DestinationLocation, type ResultViewModel } from '@/lib/result-view-model';
import RecyclingPointCard from '@/components/shared/RecyclingPointCard';
import ViewToggle from './ViewToggle';

const NearbyMapView = dynamic(() => import('./NearbyMapView'), { ssr: false });

type Props = {
  result: ClassifyResult;
  plan: ResultPlan;
  location: DestinationLocation;
  onRequestLocation: () => void;
  locale: Locale;
} & (
  | { source: 'result_inline' }
  | { source: 'nearby_page'; mode: 'list' | 'map' }
);

type NoticeProps = Pick<Props, 'locale' | 'onRequestLocation'> & {
  model: ResultViewModel;
  mode: 'inline' | 'list' | 'map';
  retry: () => void;
  onRecovery: (action: NearbyRecovery) => void;
};

export function NearbyDestinationNotice({ model, mode, locale, onRequestLocation, retry, onRecovery }: NoticeProps) {
  const { state, heading, mapFallback } = model;
  const inline = mode === 'inline';
  const mapLink = mapFallback && (
    <>
      {mapFallback.note && <p className="mt-2 text-gray-700">{mapFallback.note}</p>}
      <Link href={mapFallback.href} prefetch={false} onClick={() => onRecovery('map_fallback')}
        className="inline-flex items-center justify-center min-h-btn text-caption font-semibold text-blue-700 underline">
        {t(locale, 'nearby.islandMap')}
      </Link>
    </>
  );
  const retryButton = (action: 'retry' | 'retry_location', disabled = false) => (
    <button type="button" disabled={disabled} onClick={() => {
      onRecovery(action);
      if (action === 'retry_location') onRequestLocation();
      else retry();
    }} className="min-h-btn px-3 text-caption font-semibold text-blue-700 underline disabled:text-gray-500 disabled:no-underline">
      {t(locale, 'shared.tryAgain')}
    </button>
  );
  switch (state.kind) {
    case 'locating':
      return (
        <div role="status" className="bg-blue-50 rounded-card p-4 border border-blue-100 text-center">
          <p className="text-caption text-blue-700 font-medium">{t(locale, 'result.gettingLocation')}</p>
        </div>
      );
    case 'location_denied':
    case 'location_unsupported':
    case 'location_unavailable':
      return (
        <div role="status" className="bg-blue-50 rounded-card p-4 border border-blue-100 text-center text-caption text-blue-900">
          <p>{t(locale, state.kind === 'location_denied' ? 'nearby.locationDenied'
            : state.kind === 'location_unsupported' ? 'nearby.locationUnsupported' : 'map.locationUnavailable')}</p>
          {state.kind === 'location_unavailable' && retryButton('retry_location')}
          {mapLink}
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
          {mapLink}
        </div>
      );
    case 'loading':
      if (mode === 'map') {
        return <div role="status" className="text-sm text-gray-500">{t(locale, 'nearby.loadingMap')}</div>;
      }
      return Array.from({ length: inline ? 1 : 3 }, (_, i) => (
        <div key={i} className="bg-white rounded-card p-4 border border-gray-100 animate-pulse">
          <div className={`h-4 bg-gray-200 rounded mb-2 ${inline ? 'w-1/3' : 'w-2/3'}`} />
          <div className={`h-3 bg-gray-200 rounded ${inline ? 'w-2/3' : 'w-1/2'}`} />
        </div>
      ));
    case 'empty':
      return (
        <div role="status" className="bg-white rounded-card px-4 pt-4 border border-gray-100 text-caption text-gray-600">
          {heading && <h3 className="font-semibold text-gray-800 mb-1">{heading}</h3>}
          <p>{t(locale, 'nearby.noMatchesWithin').replace('{km}', String(state.radiusKm))}</p>
          {mapLink}
        </div>
      );
    case 'error': {
      const wait = state.retryAfterSeconds > 0 ? rateLimitMessage(state.retryAfterSeconds) : null;
      const waitText = wait && t(locale, wait.key).replace('{n}', String(wait.n));
      if (state.alternative) {
        return (
          <div role="status" aria-live={wait ? 'off' : 'polite'} className="flex items-center justify-between gap-2 text-caption text-gray-600">
            <span>{waitText ?? t(locale, 'nearby.donationUnavailable')}</span>
            {retryButton('retry', !!wait)}
          </div>
        );
      }
      return (
        <div role="status" aria-live={wait ? 'off' : 'polite'} className="bg-white rounded-card px-4 pt-4 border border-gray-100 text-center text-caption text-gray-700">
          {heading && <h3 className="font-semibold mb-1">{heading}</h3>}
          <p>{waitText ?? getFriendlyApiError(state.code, locale)}</p>
          {retryButton('retry', !!wait)}
        </div>
      );
    }
    case 'found':
      return state.radiusHint && (
        <p role="status" className={`text-caption text-gray-600 ${mode === 'map' ? 'px-4 py-2' : 'mb-2'}`}>
          {state.radiusHint}
        </p>
      );
    case 'idle':
      return null;
    default:
      throw new Error(`Unhandled destination state: ${state satisfies never}`);
  }
}

export default function NearbyDestinationSection(props: Props) {
  const { plan, location, result, locale, source } = props;
  const channel = plan.query?.channel ?? null;
  const inline = source === 'result_inline';
  const [inlineMode, setInlineMode] = useState<'list' | 'map'>('map');
  const mode = inline ? inlineMode : props.mode;
  const origin = location.kind === 'ready' ? location.origin : null;
  const nearby = useNearby(origin, channel, undefined, plan.query?.itemKind, source);
  const model = buildResultViewModel(plan, nearby, props);
  const { heading, points, state } = model;
  const notice = (
    <NearbyDestinationNotice model={model} mode={inline ? 'inline' : mode} locale={locale}
      onRecovery={action => { if (channel) trackNearbyRecovery(channel, source, action); }}
      onRequestLocation={props.onRequestLocation} retry={nearby.retry} />
  );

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
      <NearbyMapView points={points} userLocation={origin} channel={channel} locale={locale} />
    </div>
  );

  if (inline) {
    if (!heading || !points.length) return notice;
    return (
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-caption font-semibold text-gray-700 min-w-0">{heading}</h3>
          <ViewToggle mode={mode} onChange={setInlineMode} locale={locale} />
        </div>
        {notice}
        {mode === 'list' ? <div className="space-y-2">{cards}</div> : map}
      </div>
    );
  }

  if (mode === 'list') {
    return (
      <div className="px-4 py-4 space-y-2">
        {notice}
        {cards}
      </div>
    );
  }

  if (state.kind === 'found') return <>{notice}{map}</>;
  return <div className="flex items-center justify-center px-4 py-20">{notice}</div>;
}
