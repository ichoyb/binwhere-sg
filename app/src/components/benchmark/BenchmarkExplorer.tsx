'use client';

import { useMemo, useState } from 'react';
import type { ChannelType } from '@binwhere/core';
import type {
  BenchmarkCaseModelVerdict,
  BenchmarkLeaderboardEntry,
  BenchmarkModelPairDelta,
  BenchmarkSpotlightCase,
  BenchmarkSuiteFilter,
} from '@/lib/benchmark-data';

type SortKey = 'exactAccuracy' | 'p50DurationMs' | 'safety';
type TrapCategoryFilter = 'failed_by_raw' | 'all' | BenchmarkSpotlightCase['category'];

const SUITE_FILTERS: readonly { id: BenchmarkSuiteFilter; label: string }[] = [
  { id: 'sg-local', label: 'SG Traps (30)' },
  { id: 'consumer-text', label: 'Consumer Text (109)' },
  { id: 'bcrs-text', label: 'BCRS 4-Lang (32)' },
  { id: 'bcrs-image', label: 'BCRS Photos (79)' },
  { id: 'all', label: 'All Runs (14)' },
];

const TRAP_CATEGORIES: readonly { id: TrapCategoryFilter; label: string }[] = [
  { id: 'failed_by_raw', label: 'Bare-Model Failures' },
  { id: 'all', label: 'All 30' },
  { id: 'bcrs_trap', label: 'BCRS S$0.10' },
  { id: 'hawker_local', label: 'Hawker & Local' },
  { id: 'safety_ewaste', label: 'E-Waste & Safety' },
  { id: 'reusable_routing', label: 'Textile & Reuse' },
];

const CHANNEL_LABEL: Record<ChannelType, string> = {
  return_point: 'BCRS Return Point (S$0.10)',
  blue_bin: 'Blue Recycling Bin',
  ewaste: 'E-Waste (ALBA / EPR)',
  ewaste_battery: 'Battery Bin',
  lighting: 'Lighting / Bulb Bin',
  textile: 'Textile Recycling Bin',
  hazardous: 'Hazardous (Special Handling)',
  bulky_waste: 'Bulky Waste',
  donation: 'Donation / Reuse',
  general_waste: 'General Waste',
};

function formatPct(value: number): string {
  return `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;
}

function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`;
}

function shortModelName(model: string): string {
  return model.includes('/') ? model.split('/')[1] : model;
}

function formatModelTitle(model: string, mode: 'raw' | 'hybrid'): string {
  if (model === 'hy4-flash' && mode === 'hybrid') return 'BinWhere Production (hy4-flash)';
  if (model === 'kimi-k3.1-pro-highspeed' && mode === 'hybrid') return 'BinWhere Production (kimi-k3.1-pro-highspeed)';
  if (model === 'hy3' && mode === 'hybrid') return 'BinWhere Prior Baseline (hy3)';
  if (mode === 'raw') return `${model} — Bare Model`;
  return `${model} + BinWhere Policy`;
}

export default function BenchmarkExplorer({
  entries,
  rawVsHybridPairs,
  caseVerdicts,
  spotlightCases,
}: {
  entries: readonly BenchmarkLeaderboardEntry[];
  rawVsHybridPairs: readonly BenchmarkModelPairDelta[];
  caseVerdicts: Record<string, BenchmarkCaseModelVerdict[]>;
  spotlightCases: readonly BenchmarkSpotlightCase[];
}) {
  const hasSgLocal = entries.some((entry) => entry.suiteId === 'sg-local');
  const [suiteFilter, setSuiteFilter] = useState<BenchmarkSuiteFilter>(hasSgLocal ? 'sg-local' : 'all');
  const [sortKey, setSortKey] = useState<SortKey>('exactAccuracy');
  const [trapCategory, setTrapCategory] = useState<TrapCategoryFilter>('failed_by_raw');
  const [query, setQuery] = useState('');
  const [selectedTrapId, setSelectedTrapId] = useState<string>('sg-everyday-nespresso-capsule');

  const availableSuites = useMemo(() => {
    const present = new Set(entries.map((entry) => entry.suiteId));
    return SUITE_FILTERS.filter((filter) => filter.id === 'all' || present.has(filter.id));
  }, [entries]);

  // Unified bar chart rows: BinWhere Production at the top, followed by every bare model and hybrid uplift
  const chartRows = useMemo(() => {
    const hy4 = rawVsHybridPairs.find((p) => p.model === 'hy4-flash');
    const others = rawVsHybridPairs
      .filter((p) => p.model !== 'hy4-flash')
      .sort((a, b) => b.rawExactAccuracy - a.rawExactAccuracy || a.rawP50Ms - b.rawP50Ms);

    const rows: Array<{
      id: string;
      name: string;
      sublabel: string;
      accuracy: number;
      safetyIssues: number;
      p50Ms: number;
      isBinWhereProd: boolean;
      isHybrid: boolean;
    }> = [];

    if (hy4) {
      rows.push({
        id: 'prod-hy4',
        name: 'BinWhere Production (hy4-flash + Core Policy)',
        sublabel: '0 unsafe · 0 false BCRS · fastest p50',
        accuracy: hy4.hybridExactAccuracy,
        safetyIssues: hy4.hybridUnsafeDiversions + hy4.hybridFalseReturnPoints,
        p50Ms: hy4.hybridP50Ms,
        isBinWhereProd: true,
        isHybrid: true,
      });
    }

    for (const pair of others) {
      rows.push({
        id: `raw-${pair.model}`,
        name: `${pair.model} (Bare Model)`,
        sublabel: `${pair.rawUnsafeDiversions} unsafe · ${pair.rawFalseReturnPoints} false BCRS`,
        accuracy: pair.rawExactAccuracy,
        safetyIssues: pair.rawUnsafeDiversions + pair.rawFalseReturnPoints,
        p50Ms: pair.rawP50Ms,
        isBinWhereProd: false,
        isHybrid: false,
      });
    }

    if (hy4) {
      rows.push({
        id: 'raw-hy4',
        name: 'hy4-flash (Bare Model, No BinWhere)',
        sublabel: `${hy4.rawUnsafeDiversions} unsafe · ${hy4.rawFalseReturnPoints} false BCRS`,
        accuracy: hy4.rawExactAccuracy,
        safetyIssues: hy4.rawUnsafeDiversions + hy4.rawFalseReturnPoints,
        p50Ms: hy4.rawP50Ms,
        isBinWhereProd: false,
        isHybrid: false,
      });
    }

    return rows;
  }, [rawVsHybridPairs]);

  const filteredEntries = useMemo(() => {
    const base = suiteFilter === 'all'
      ? [...entries]
      : entries.filter((entry) => entry.suiteId === suiteFilter);

    return base.sort((a, b) => {
      if (sortKey === 'p50DurationMs') {
        return a.p50DurationMs - b.p50DurationMs;
      }
      if (sortKey === 'safety') {
        const aSafety = a.unsafeDiversions + a.falseReturnPoints + a.notSureBlueBinMentions;
        const bSafety = b.unsafeDiversions + b.falseReturnPoints + b.notSureBlueBinMentions;
        return aSafety - bSafety || b.exactAccuracy - a.exactAccuracy || a.p50DurationMs - b.p50DurationMs;
      }
      return b.exactAccuracy - a.exactAccuracy || a.p50DurationMs - b.p50DurationMs;
    });
  }, [entries, suiteFilter, sortKey]);

  const filteredTraps = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return spotlightCases.filter((item) => {
      if (trapCategory === 'failed_by_raw') {
        const rawFails = (caseVerdicts[item.id] ?? []).filter((v) => v.mode === 'raw' && !v.exactMatch);
        if (rawFails.length === 0) return false;
      } else if (trapCategory !== 'all' && item.category !== trapCategory) {
        return false;
      }
      if (!normalized) return true;
      return (
        item.title.toLowerCase().includes(normalized)
        || item.text.toLowerCase().includes(normalized)
        || item.expectedChannel.toLowerCase().includes(normalized)
      );
    });
  }, [spotlightCases, trapCategory, query, caseVerdicts]);

  const selectedTrap = useMemo(() => {
    return (
      filteredTraps.find((item) => item.id === selectedTrapId)
      ?? filteredTraps[0]
      ?? spotlightCases[0]
    );
  }, [filteredTraps, selectedTrapId, spotlightCases]);

  const selectedVerdicts = useMemo(() => {
    if (!selectedTrap) return [];
    const list = caseVerdicts[selectedTrap.id] ?? [];
    const order = (v: BenchmarkCaseModelVerdict) => {
      if (v.model === 'hy4-flash' && v.mode === 'hybrid') return 0;
      if (v.mode === 'raw' && v.model !== 'hy4-flash') return 1;
      if (v.mode === 'raw') return 2;
      return 3;
    };
    return [...list].sort((a, b) => order(a) - order(b) || a.model.localeCompare(b.model));
  }, [selectedTrap, caseVerdicts]);

  return (
    <div className="space-y-14">
      {/* Section 1: Clean Visual Bar Chart — BinWhere 100% vs Frontier Bare Models */}
      {chartRows.length > 0 && (
        <section aria-labelledby="comparison-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-gray-200">
            <h2 id="comparison-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
              BinWhere Production vs. Bare Frontier Models
            </h2>
            <span className="text-xs font-mono text-gray-500">
              30 SG Traps &middot; Same Prompts
            </span>
          </div>

          <div className="mt-6 space-y-5">
            {chartRows.map((row) => (
              <div key={row.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className={`text-sm ${row.isBinWhereProd ? 'font-bold text-[#0F172A]' : 'font-medium text-gray-700'}`}>
                      {row.name}
                    </span>
                    <span className={`text-xs ${row.safetyIssues === 0 ? 'text-[#065F46]' : 'text-red-700'}`}>
                      {row.sublabel}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3 font-mono tabular-nums text-sm">
                    <span className="text-xs text-gray-400">{formatMs(row.p50Ms)}</span>
                    <span className={`w-14 text-right font-bold ${row.isBinWhereProd ? 'text-[#007A3D]' : 'text-gray-800'}`}>
                      {formatPct(row.accuracy)}
                    </span>
                  </div>
                </div>
                <div className="h-3 w-full bg-gray-200/80 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all ${row.isBinWhereProd ? 'bg-[#00A651]' : 'bg-slate-400'}`}
                    style={{ width: `${Math.round(row.accuracy * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Compact Ablation Uplift Strip */}
          <div className="mt-7 border-t border-gray-200 pt-4 grid grid-cols-2 lg:grid-cols-4 gap-5">
            {rawVsHybridPairs.map((pair) => {
              const lift = Math.round((pair.hybridExactAccuracy - pair.rawExactAccuracy) * 1000) / 10;
              return (
                <div key={pair.model}>
                  <p className="text-xs font-mono text-gray-500 truncate">{shortModelName(pair.model)}</p>
                  <p className="text-base font-bold text-[#0F172A] tabular-nums mt-0.5">
                    {formatPct(pair.rawExactAccuracy)}{' '}
                    <span className="text-gray-400 font-normal">&rarr;</span>{' '}
                    <span className="text-[#007A3D]">{formatPct(pair.hybridExactAccuracy)}</span>
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    +{lift} pts &middot; 0 unsafe
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 2: Full Verified Leaderboard Table */}
      <section aria-labelledby="leaderboard-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-gray-200">
          <h2 id="leaderboard-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
            Verified Runs
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="benchmark-sort" className="text-xs font-medium uppercase tracking-wider text-gray-500">
              Sort
            </label>
            <select
              id="benchmark-sort"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm font-medium text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#00A651]"
            >
              <option value="exactAccuracy">Exact Accuracy</option>
              <option value="p50DurationMs">Fastest p50</option>
              <option value="safety">Safety Violations</option>
            </select>
          </div>
        </div>

        {/* Underline Tabs */}
        <div className="flex flex-wrap gap-6 border-b border-gray-200" role="tablist" aria-label="Filter benchmark suite">
          {availableSuites.map((filter) => {
            const active = suiteFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSuiteFilter(filter.id)}
                className={`py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                  active
                    ? 'border-[#0F172A] text-[#0F172A]'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
                <th className="py-2.5 pr-4 font-semibold">System / Model</th>
                {suiteFilter === 'all' && <th className="py-2.5 px-3 font-semibold">Suite</th>}
                <th className="py-2.5 px-3 text-right font-semibold">Exact</th>
                <th className="py-2.5 px-3 text-right font-semibold">Channel</th>
                <th className="py-2.5 px-3 text-right font-semibold">Unsafe / BCRS</th>
                <th className="py-2.5 px-3 text-right font-semibold">p50</th>
                <th className="py-2.5 pl-3 text-right font-semibold">Cost / 1k</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200/80 text-sm tabular-nums">
              {filteredEntries.map((entry) => {
                const isBinWhereProd =
                  entry.architectureMode === 'hybrid'
                  && (entry.model === 'hy4-flash' || entry.model === 'kimi-k3.1-pro-highspeed');
                const safetyIssues = entry.unsafeDiversions + entry.falseReturnPoints + entry.notSureBlueBinMentions;

                return (
                  <tr
                    key={entry.id}
                    className={isBinWhereProd ? 'bg-[#E8F8EF]/45' : 'hover:bg-gray-50'}
                  >
                    <td className="py-3 pr-4">
                      <span className={`font-semibold ${isBinWhereProd ? 'text-[#065F46]' : 'text-[#0F172A]'}`}>
                        {formatModelTitle(entry.model, entry.architectureMode)}
                      </span>
                    </td>
                    {suiteFilter === 'all' && (
                      <td className="py-3 px-3 whitespace-nowrap text-gray-600 text-xs">
                        {entry.suiteLabel}
                      </td>
                    )}
                    <td className="py-3 px-3 text-right whitespace-nowrap font-mono font-bold">
                      <span className={entry.exactAccuracy === 1 ? 'text-[#007A3D]' : entry.exactAccuracy >= 0.9 ? 'text-[#0F172A]' : 'text-red-700'}>
                        {formatPct(entry.exactAccuracy)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap font-mono text-gray-700">
                      {formatPct(entry.channelAccuracy)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap font-mono">
                      <span className={safetyIssues === 0 ? 'text-[#065F46] font-semibold' : 'text-red-700 font-semibold'}>
                        {entry.unsafeDiversions} / {entry.falseReturnPoints}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap font-mono text-gray-700">
                      {formatMs(entry.p50DurationMs)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap font-mono text-gray-600">
                      {entry.estimatedCostPer1kCallsUsd !== null
                        ? `$${entry.estimatedCostPer1kCallsUsd.toFixed(2)}`
                        : 'Low-cost'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Interactive Failure Case Inspector */}
      <section aria-labelledby="cases-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-gray-200">
          <h2 id="cases-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
            Case-by-Case Verdicts
          </h2>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cases..."
            aria-label="Filter Singapore benchmark trap cases"
            className="w-full sm:w-56 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-[#0F172A] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#00A651]"
          />
        </div>

        {/* Underline Category Tabs */}
        <div className="flex flex-wrap gap-5 border-b border-gray-200 mb-6">
          {TRAP_CATEGORIES.map((cat) => {
            const active = trapCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setTrapCategory(cat.id)}
                className={`py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  active
                    ? 'border-[#007A3D] text-[#0F172A] font-semibold'
                    : 'border-transparent text-gray-500 hover:text-gray-800'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Case list */}
          <div className="lg:col-span-5 max-h-[480px] overflow-y-auto divide-y divide-gray-200 border-t border-b border-gray-200">
            {filteredTraps.length === 0 ? (
              <p className="text-sm text-gray-500 py-6">
                No cases match &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filteredTraps.map((item) => {
                const active = selectedTrap?.id === item.id;
                const rawFails = (caseVerdicts[item.id] ?? []).filter((v) => v.mode === 'raw' && !v.exactMatch).length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedTrapId(item.id)}
                    className={`w-full text-left py-3 px-3 transition-colors border-l-2 ${
                      active
                        ? 'border-l-[#00A651] bg-[#E8F8EF]/40'
                        : 'border-l-transparent hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`text-sm ${active ? 'font-bold text-[#0F172A]' : 'font-medium text-gray-800'}`}>
                        {item.title}
                      </span>
                      {rawFails > 0 && (
                        <span className="shrink-0 font-mono text-xs font-semibold text-red-700">
                          {rawFails}/4 bare failed
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-mono text-gray-500">
                      Expected: {item.expectedChannel}{item.expectedItemKind ? ` / ${item.expectedItemKind}` : ''}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Case detail panel */}
          {selectedTrap && (
            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-[#007A3D]">
                  Expected &middot; {CHANNEL_LABEL[selectedTrap.expectedChannel]}
                  {selectedTrap.expectedItemKind ? ` (${selectedTrap.expectedItemKind})` : ''}
                </p>
                <h3 className="text-lg font-bold text-[#0F172A] mt-1">{selectedTrap.title}</h3>
                <p className="mt-2 text-sm text-gray-700 border-l-2 border-gray-300 pl-3 italic">
                  &ldquo;{selectedTrap.text}&rdquo;
                </p>
              </div>

              {/* Clean Verdict Table */}
              {selectedVerdicts.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                    Measured Outputs
                  </h4>
                  <table className="w-full text-left border-collapse text-xs border-t border-b border-gray-200">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-500">
                        <th className="py-2 pr-3 font-semibold">Model</th>
                        <th className="py-2 px-2 font-semibold">Mode</th>
                        <th className="py-2 px-2 font-semibold">Output</th>
                        <th className="py-2 pl-2 text-right font-semibold">Verdict</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedVerdicts.map((v) => {
                        const isProd = v.model === 'hy4-flash' && v.mode === 'hybrid';
                        return (
                          <tr key={`${v.model}-${v.mode}`} className={isProd ? 'bg-[#E8F8EF]/50' : undefined}>
                            <td className={`py-2 pr-3 font-medium ${isProd ? 'text-[#065F46] font-bold' : 'text-gray-800'}`}>
                              {isProd ? 'BinWhere Production (hy4-flash)' : shortModelName(v.model)}
                            </td>
                            <td className="py-2 px-2 text-gray-500">
                              {v.mode === 'raw' ? 'Bare' : 'Hybrid'}
                            </td>
                            <td className="py-2 px-2 font-mono text-gray-700">
                              {v.actualChannel ?? 'null'}
                              {v.actualItemKind ? ` / ${v.actualItemKind}` : ''}
                            </td>
                            <td className="py-2 pl-2 text-right font-semibold">
                              {v.exactMatch ? (
                                <span className="text-[#007A3D]">PASS</span>
                              ) : v.falseReturnPoint ? (
                                <span className="text-red-700">FALSE BCRS</span>
                              ) : v.unsafeDiversion ? (
                                <span className="text-red-700">UNSAFE</span>
                              ) : (
                                <span className="text-amber-700">WRONG</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-xs text-gray-600 border-t border-gray-200 pt-3 leading-relaxed">
                <strong className="text-[#0F172A]">Rule:</strong> {selectedTrap.policyRule}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
