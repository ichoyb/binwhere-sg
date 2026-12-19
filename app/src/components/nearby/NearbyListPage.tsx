'use client';

import { useState } from 'react';
import { buildResultPlan } from '@binwhere/core';
import type { ClassifyResult } from '@/lib/ai/types';
import type { Locale } from '@/lib/i18n/types';
import { t, type TranslationKey } from '@/lib/i18n';
import BackButton from '@/components/shared/BackButton';
import NearbyDestinationSection from './NearbyDestinationSection';
import ViewToggle from '@/components/nearby/ViewToggle';

interface NearbyListPageProps {
  result: ClassifyResult;
  userLocation: { lat: number; lng: number } | null;
  onBack: () => void;
  locale: Locale;
}

export default function NearbyListPage({ result, userLocation, onBack, locale }: NearbyListPageProps) {
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const plan = buildResultPlan(result);
  const destination = plan.query?.channel;
  const channelLabel = destination ? t(locale, `channel.${destination}` as TranslationKey) : '';

  return (
    <div className="min-h-full bg-bg">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-bg/95 backdrop-blur-sm border-b border-gray-100 px-4 py-2">
        <div className="flex items-center gap-2">
          <BackButton onClick={onBack} label={t(locale, 'result.back')} />
          <h1 className="text-base font-semibold text-gray-900 truncate flex-1">{channelLabel} {t(locale, 'nearby.nearby')}</h1>
          <ViewToggle mode={viewMode} onChange={setViewMode} locale={locale} />
        </div>
      </div>

      {result.next_action && <p className="px-4 pt-4 text-body text-gray-600">{result.next_action.qualification}</p>}
      <NearbyDestinationSection
        result={result}
        plan={plan}
        userLocation={userLocation}
        locale={locale}
        source="nearby_page"
        mode={viewMode}
      />
    </div>
  );
}
