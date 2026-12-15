'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IslandRecyclingSummary, PlanningAreaStat } from '@/lib/planning-area-stats';

type SortKey =
  | 'bcrsProximity'
  | 'returnPoints'
  | 'returnPoints24hPct'
  | 'ewasteIctPenalty'
  | 'textile'
  | 'total';

const SORT_OPTIONS: readonly { id: SortKey; label: string }[] = [
  { id: 'bcrsProximity', label: 'Closest BCRS (Median m)' },
  { id: 'returnPoints', label: 'Most BCRS Machines' },
  { id: 'returnPoints24hPct', label: 'Highest 24h BCRS %' },
  { id: 'ewasteIctPenalty', label: 'Biggest Power Bank Gap' },
  { id: 'textile', label: 'Most Textile Bins' },
  { id: 'total', label: 'Most Total Points' },
];

export default function AccessibilityLeaderboard({
  areas,
  summary,
}: {
  areas: PlanningAreaStat[];
  summary: IslandRecyclingSummary;
}) {
  const [selectedSlug, setSelectedSlug] = useState<string>('tampines');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('bcrsProximity');

  const regions = useMemo(() => Array.from(new Set(areas.map((a) => a.region))).sort(), [areas]);
  const selected = useMemo(
    () => areas.find((a) => a.slug === selectedSlug) ?? areas[0],
    [areas, selectedSlug],
  );

  const sortedAreas = useMemo(() => {
    const filtered = regionFilter === 'all' ? areas : areas.filter((a) => a.region === regionFilter);
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'bcrsProximity':
          return a.proximity.medianBcrsM - b.proximity.medianBcrsM;
        case 'returnPoints':
          return b.counts.returnPoints - a.counts.returnPoints || b.counts.returnPoints24h - a.counts.returnPoints24h;
        case 'returnPoints24hPct':
          return b.rates.returnPoints24hPct - a.rates.returnPoints24hPct;
        case 'ewasteIctPenalty':
          return (
            (b.proximity.medianEwasteIctM - b.proximity.medianEwasteM) -
            (a.proximity.medianEwasteIctM - a.proximity.medianEwasteM)
          );
        case 'textile':
          return b.counts.textile - a.counts.textile;
        case 'total':
          return b.counts.total - a.counts.total;
      }
    });
  }, [areas, regionFilter, sortKey]);

  const maxBcrs = useMemo(() => Math.max(...areas.map((a) => a.counts.returnPoints)), [areas]);

  return (
    <div className="space-y-8">
      {/* Interactive Town Spotlight Checker */}
      <section className="rounded-2xl border border-[#00A651]/30 bg-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#007A3D]">
              Check Your Town
            </p>
            <h2 className="text-xl font-bold text-gray-900">
              How Does Your Planning Area Rank?
            </h2>
          </div>
          <select
            aria-label="Choose your Singapore planning area"
            value={selected.slug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-gray-300 bg-[#F5F7FA] text-sm font-semibold text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00A651]/40"
          >
            {areas.map((a) => (
              <option key={a.code} value={a.slug}>
                {a.name} ({a.zhName})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F5F7FA] p-4">
            <p className="text-xs text-gray-500">Median BCRS Distance</p>
            <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">
              {selected.proximity.medianBcrsM} m
            </p>
            <p className="text-xs text-gray-600 mt-1">
              Rank #{selected.ranks.bcrsProximity}/32 · SG: {summary.medianBcrsM} m
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F7FA] p-4">
            <p className="text-xs text-gray-500">24-Hour BCRS Share</p>
            <p className="text-2xl font-bold text-[#007A3D] mt-1 tabular-nums">
              {selected.rates.returnPoints24hPct}%
            </p>
            <p className="text-xs text-gray-600 mt-1">
              {selected.counts.returnPoints24h} of {selected.counts.returnPoints} machines
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F7FA] p-4">
            <p className="text-xs text-gray-500">Power Bank (ICT) E-Waste</p>
            <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              {selected.proximity.medianEwasteIctM} m
            </p>
            <p className="text-xs text-gray-600 mt-1">
              {selected.counts.ewasteIct}/{selected.counts.ewaste} bins accept ICT
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F7FA] p-4">
            <p className="text-xs text-gray-500">Textile &amp; Blue Bins</p>
            <p className="text-2xl font-bold text-[#0077B6] mt-1 tabular-nums">
              {selected.counts.textile} / {selected.counts.blueBins}
            </p>
            <p className="text-xs text-gray-600 mt-1">
              Textile bins / Blue bins
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-100 text-sm">
          <p className="text-gray-600">
            <strong>{selected.name}</strong> ({selected.region}, {selected.areaKm2} km²) has{' '}
            <strong>{selected.counts.total.toLocaleString('en-SG')}</strong> mapped points.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/areas/${selected.slug}`}
              className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-900 text-xs font-semibold transition-colors"
            >
              {selected.name} Directory →
            </Link>
            <Link
              href={`/map?area=${selected.code}`}
              className="px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold transition-colors"
            >
              View on 3D Map →
            </Link>
          </div>
        </div>
      </section>

      {/* Full 32-Area Sortable League Table */}
      <section className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-xl font-bold text-gray-900">
            All 32 Planning Areas — Interactive League Table
          </h2>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by URA region"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-gray-200 bg-[#F5F7FA] text-xs font-semibold text-gray-800"
            >
              <option value="all">All Regions (32)</option>
              {regions.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select
              aria-label="Sort planning areas"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-gray-200 bg-[#F5F7FA] text-xs font-semibold text-gray-800"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[700px]">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 text-xs">
                <th className="py-2.5 pr-3 font-semibold">#</th>
                <th className="py-2.5 pr-3 font-semibold">Planning Area</th>
                <th className="py-2.5 px-2 font-semibold text-right">Blue Bins</th>
                <th className="py-2.5 px-2 font-semibold">BCRS (24h %)</th>
                <th className="py-2.5 px-2 font-semibold text-right">Median BCRS</th>
                <th className="py-2.5 px-2 font-semibold text-right">E-Waste (ICT)</th>
                <th className="py-2.5 px-2 font-semibold text-right">Power Bank Gap</th>
                <th className="py-2.5 pl-2 font-semibold text-right">Textile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedAreas.map((area, index) => {
                const ictGap = area.proximity.medianEwasteIctM - area.proximity.medianEwasteM;
                const barWidth = Math.max(4, Math.round((area.counts.returnPoints / maxBcrs) * 100));
                return (
                  <tr key={area.code} className="hover:bg-[#F5F7FA]/80 transition-colors">
                    <td className="py-3 pr-3 font-mono text-gray-400 tabular-nums">{index + 1}</td>
                    <td className="py-3 pr-3">
                      <Link
                        href={`/areas/${area.slug}`}
                        className="font-semibold text-gray-900 hover:text-[#007A3D] underline-offset-2 hover:underline"
                      >
                        {area.name}
                      </Link>
                      {area.proximity.anchorMode === 'land_grid_200m' && (
                        <span
                          title="Sampled on 200 m land grid due to <10 public blue bins"
                          className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800"
                        >
                          grid*
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-gray-700">
                      {area.counts.blueBins.toLocaleString('en-SG')}
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-gray-100 overflow-hidden shrink-0">
                          <div
                            className="h-full rounded-full bg-[#00A651]"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-gray-900 font-semibold">
                          {area.counts.returnPoints}
                        </span>
                        <span className="text-xs text-gray-500 tabular-nums">
                          ({area.rates.returnPoints24hPct}%)
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums font-semibold text-gray-900">
                      {area.proximity.medianBcrsM} m
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-gray-700">
                      {area.counts.ewaste} <span className="text-gray-400">({area.counts.ewasteIct})</span>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums">
                      <span className={ictGap >= 200 ? 'text-amber-700 font-semibold' : 'text-gray-600'}>
                        +{ictGap} m
                      </span>
                    </td>
                    <td className="py-3 pl-2 text-right font-mono tabular-nums text-gray-700">
                      {area.counts.textile}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-500">
          * <code>grid</code> indicates planning areas with fewer than 10 public NEA Blue Bins
          (Newton, River Valley, Tanglin, Tengah), sampled across a uniform 200 m land grid instead of estate blue bins.
        </p>
      </section>
    </div>
  );
}
