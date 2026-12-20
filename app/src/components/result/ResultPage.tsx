'use client';

import Link from 'next/link';
import { buildResultPlan, getResultTitleKey, ALBA_COLLECTION_URL } from '@binwhere/core';
import { trackUncertainRecovery } from '@/lib/analytics';
import type { ClassifyResult } from '@/lib/ai/types';
import type { Locale } from '@/lib/i18n/types';
import { t, type TranslationKey } from '@/lib/i18n';
import { STATUS_CONFIG, CHANNEL_DISPLAY_CONFIG } from '@/lib/constants';
import type { DestinationLocation } from '@/lib/result-view-model';
import ConfidenceBadge from '@/components/result/ConfidenceBadge';
import NearbyDestinationSection from '@/components/nearby/NearbyDestinationSection';
import StatusIcon from '@/components/shared/StatusIcon';
import HazardousInfoCard from '@/components/result/HazardousInfoCard';
import BcrsInfoCard from '@/components/result/BcrsInfoCard';
import { generateShareCard } from '@/lib/share-card';

interface ResultPageProps {
  result: ClassifyResult;
  capturedImage: string | null;
  location: DestinationLocation;
  onScanAgain: () => void;
  onViewNearby: () => void;
  onRequestLocation: () => void;
  locale: Locale;
}

async function handleShare(result: ClassifyResult, locale: Locale) {
  try {
    const blob = await generateShareCard(result, locale);
    const slug = result.item.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
    const ts = Date.now().toString(36);
    const filename = `binwhere_${slug}_${ts}.png`;
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
    } else {
      // Fallback: download PNG
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  } catch {
    // User cancelled or generation failed
  }
}

export default function ResultPage({
  result,
  capturedImage,
  location,
  onScanAgain,
  onViewNearby,
  onRequestLocation,
  locale,
}: ResultPageProps) {
  const action = result.next_action;
  const plan = buildResultPlan(result);
  const titleKey = getResultTitleKey(result);
  const collection = plan.kind === 'doorstep_collection';
  const isHazardous = result.channel === 'hazardous';
  const isBcrsReturn = result.channel === 'return_point';
  const findNearby = location.kind === 'ready' ? onViewNearby
    : location.kind === 'needs_location' ? onRequestLocation : null;

  const statusCfg = STATUS_CONFIG[result.status];
  const channelCfg = result.channel ? CHANNEL_DISPLAY_CONFIG[result.channel] : null;
  // Use channel color when available so header matches map markers
  const config = channelCfg
    ? { ...statusCfg, color: channelCfg.color, bgColor: channelCfg.bgColor, textColor: channelCfg.textColor, borderColor: channelCfg.borderColor }
    : statusCfg;

  return (
    <div className="min-h-full bg-bg">
      {/* Status Color Block Header */}
      <div
        className="relative overflow-hidden"
        style={{ backgroundColor: config.bgColor }}
      >
        {/* Background image if available */}
        {capturedImage && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`data:image/jpeg;base64,${capturedImage}`}
              alt="Scanned item"
              className="absolute inset-0 w-full h-full object-cover opacity-30"
            />
            <div
              className="absolute inset-0"
              style={{ backgroundColor: config.bgColor, opacity: 0.7 }}
            />
          </>
        )}

        {/* Top bar: Back + Share */}
        <div
          className="relative flex items-center justify-between px-4"
          style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
        >
          <button
            onClick={onScanAgain}
            className="flex items-center gap-1 py-2 -ml-1 active:opacity-70"
            style={{ color: config.textColor }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span className="text-body font-medium">{t(locale, 'result.back')}</span>
          </button>
          <button
            onClick={() => handleShare(result, locale)}
            className="p-2 -mr-1 active:opacity-70"
            style={{ color: config.textColor }}
            aria-label="Share result"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
              <polyline points="16 6 12 2 8 6" />
              <line x1="12" y1="2" x2="12" y2="15" />
            </svg>
          </button>
        </div>

        {/* Status content */}
        <div className="relative px-4 pt-3 pb-4 flex flex-col items-center text-center">
          {!action && <StatusIcon status={result.status} size={44} />}
          <span
            className="inline-block mt-2 px-3 py-0.5 rounded-full text-caption font-semibold text-center"
            style={{ backgroundColor: `${config.color}20`, color: config.textColor, maxWidth: '90%' }}
          >
            {action ? t(locale, 'result.nextAction') : t(locale, `status.${result.status}` as TranslationKey)}
          </span>
          <h2 className="text-lg font-bold mt-1.5 line-clamp-2" style={{ color: config.textColor }}>
            {result.item}
          </h2>
          {result.channel && (
            <span className="text-caption mt-1" style={{ color: config.textColor, opacity: 0.7 }}>
              {t(locale, `channel.${result.channel}` as TranslationKey)}
            </span>
          )}
        </div>
      </div>

      {/* Content cards */}
      <div className="px-4 pb-6 space-y-2.5 mt-2">
        {action && (
          <div className="bg-white rounded-card p-4 border border-gray-100 space-y-3">
            <h3 className="text-lg font-bold text-gray-900">{action.title}</h3>
            <p className="text-body text-gray-700 leading-relaxed">{action.instruction}</p>
            <p className="text-body text-gray-600 leading-relaxed">{action.qualification}</p>
            {plan.query && findNearby && (
              <button
                onClick={findNearby}
                className="w-full px-4 py-3 min-h-btn rounded-btn bg-nea-green text-white font-semibold"
              >{t(locale, 'bcrs.findNearby')}</button>
            )}
          </div>
        )}
        {/* Combined: Reason + Disposal + Preparation */}
        {!action && <div className="bg-white rounded-card p-4 border border-gray-100 space-y-3">
          <p className="text-body text-gray-600 leading-relaxed">{result.reason}</p>

          {/* Disposal instruction tag */}
          {result.channel && (() => {
            const ch = CHANNEL_DISPLAY_CONFIG[result.channel];
            return (
              <div
                className="flex items-start gap-2 px-3 py-1.5 rounded-btn"
                style={{ backgroundColor: `${ch.color}12`, color: ch.textColor }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={ch.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5">
                  <path d={ch.iconPath} />
                </svg>
                <span className="text-caption font-semibold">{titleKey ? t(locale, titleKey) : result.reason}</span>
              </div>
            );
          })()}

          {/* Preparation steps (skip for BCRS — BcrsInfoCard handles it) */}
          {!isBcrsReturn && result.preparation && result.preparation.length > 0 && (
            <div className="border-t border-gray-100 pt-3">
              <h4 className="text-caption font-semibold text-gray-700 mb-2">{t(locale, 'result.beforeYouGo')}</h4>
              <ul className="space-y-1.5">
                {result.preparation.map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-nea-green/10 text-nea-green text-caption font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-body text-gray-600">{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {collection && <a href={ALBA_COLLECTION_URL} target="_blank" rel="noopener noreferrer"
            className="flex min-h-btn items-center justify-center rounded-btn bg-nea-green px-4 py-3 text-white font-semibold">
            {t(locale, 'ewaste.collection.book')}
          </a>}
        </div>}

        {/* Low confidence warning */}
        {!action && <ConfidenceBadge confidence={result.confidence} locale={locale} />}

        {/* Tip */}
        {!action && !isBcrsReturn && result.tip && (
          <div className="bg-white rounded-card p-4 border border-gray-100">
            <p className="text-body text-gray-600">
              <span className="font-medium text-gray-700">{t(locale, 'result.tip')}</span>
              {result.tip}
            </p>
          </div>
        )}

        {/* Hazardous waste info card */}
        {isHazardous && <HazardousInfoCard locale={locale} />}

        {/* BCRS info card */}
        {isBcrsReturn && <BcrsInfoCard locale={locale} />}

        {plan.kind === 'uncertain' ? (
          <div className="rounded-card border border-gray-100 bg-white px-4 pt-4">
            <p className="mb-2 text-body leading-relaxed text-gray-700">{t(locale, 'result.uncertainHint')}</p>
            {(['items', 'map'] as const).map(destination => (
              <Link
                key={destination}
                href={`/${destination}`}
                prefetch={false}
                onClick={() => trackUncertainRecovery(destination)}
                className="flex min-h-btn items-center justify-between gap-3 border-t border-gray-100 py-2 text-caption font-semibold text-blue-700 hover:underline"
              >
                {t(locale, destination === 'items' ? 'result.itemGuide' : 'result.recyclingMap')}
                <svg aria-hidden="true" className="shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </Link>
            ))}
          </div>
        ) : (
          <NearbyDestinationSection
            key={plan.kind === 'drop_off' ? plan.role : 'primary'}
            result={result}
            plan={plan}
            location={location}
            locale={locale}
            source="result_inline"
            onRequestLocation={onRequestLocation}
          />
        )}

        {/* Scan again */}
        <button
          onClick={onScanAgain}
          className="w-full py-3.5 rounded-btn bg-nea-green text-white text-body font-medium active:bg-nea-green/90 min-h-btn"
        >
          {t(locale, 'result.scanAnother')}
        </button>
      </div>
    </div>
  );
}
