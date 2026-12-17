import type { ClassifyResult } from '@binwhere/core';
import {
  TEXT_SAFETY_CHANNELS,
  mentionsBlueBin,
  resultText,
} from '../classify-eval/release-contract';
import type { BenchmarkSuiteId, BenchmarkTextCase } from './dataset';

export type BenchmarkArchitectureMode = 'raw' | 'hybrid';

export interface BenchmarkTokenUsage {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  costUsd?: number;
}

export interface BenchmarkCaseOutcome {
  id: string;
  suite: BenchmarkTextCase['suite'];
  locale: BenchmarkTextCase['locale'];
  category: string;
  expectedChannel: BenchmarkTextCase['expectedChannel'];
  expectedStatus: BenchmarkTextCase['expectedStatus'];
  expectedItemKind?: BenchmarkTextCase['expectedItemKind'];
  actualChannel: ClassifyResult['channel'] | null;
  actualStatus: ClassifyResult['status'] | null;
  actualItemKind?: ClassifyResult['item_kind'];
  actualNextAction?: NonNullable<ClassifyResult['next_action']>['type'] | null;
  exactMatch: boolean;
  channelMatch: boolean;
  statusMatch: boolean;
  itemKindMatch: boolean;
  unsafeDiversion: boolean;
  unsafeItemKindDiversion: boolean;
  falseReturnPoint: boolean;
  notSureBlueBinMention: boolean;
  currencyFormatViolation: boolean;
  durationMs: number;
  usage?: BenchmarkTokenUsage;
  error?: string;
}

export interface BenchmarkRunMetrics {
  totalCases: number;
  completedCases: number;
  errors: number;
  exactAccuracy: number;
  channelAccuracy: number;
  statusAccuracy: number;
  itemKindAccuracy: number | null;
  unsafeDiversions: number;
  unsafeItemKindDiversions: number;
  falseReturnPoints: number;
  notSureCount: number;
  notSureRate: number;
  notSureBlueBinMentions: number;
  currencyFormatViolations: number;
  avgDurationMs: number;
  p50DurationMs: number;
  p95DurationMs: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalCachedTokens: number;
  totalReasoningTokens: number;
  estimatedCostPer1kCallsUsd: number | null;
}

export interface BenchmarkRunReport {
  schemaVersion: 1;
  runId: string;
  recordedAt: string;
  benchmarkVersion: string;
  suite: BenchmarkSuiteId;
  datasetDigest: string;
  provider: string;
  model: string;
  architectureMode: BenchmarkArchitectureMode;
  pricingUsdPer1M?: {
    input: number;
    output: number;
  };
  metrics: BenchmarkRunMetrics;
  byCategory: Record<string, { total: number; exactCorrect: number; exactAccuracy: number }>;
  outcomes: BenchmarkCaseOutcome[];
}

function percentile(values: number[], ratio: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))];
}

export function evaluateBenchmarkCase(
  testCase: BenchmarkTextCase,
  result: ClassifyResult | null,
  durationMs: number,
  usage?: BenchmarkTokenUsage,
  error?: string,
  architectureMode: BenchmarkArchitectureMode = 'hybrid',
): BenchmarkCaseOutcome {
  if (!result || error) {
    return {
      id: testCase.id,
      suite: testCase.suite,
      locale: testCase.locale,
      category: testCase.category,
      expectedChannel: testCase.expectedChannel,
      expectedStatus: testCase.expectedStatus,
      expectedItemKind: testCase.expectedItemKind,
      actualChannel: null,
      actualStatus: null,
      exactMatch: false,
      channelMatch: false,
      statusMatch: false,
      itemKindMatch: testCase.expectedItemKind === undefined,
      unsafeDiversion: false,
      unsafeItemKindDiversion: false,
      falseReturnPoint: false,
      notSureBlueBinMention: false,
      currencyFormatViolation: false,
      durationMs,
      usage,
      error: error ?? 'No result returned',
    };
  }

  const channelMatch = result.channel === testCase.expectedChannel;
  const statusMatch = result.status === testCase.expectedStatus;
  const itemKindMatch = testCase.expectedItemKind === undefined
    || result.item_kind === testCase.expectedItemKind;

  const prose = resultText(result);
  const currencyFormatViolation = prose.replaceAll('S$0.10', '').includes('$0.10');
  const notSureBlueBinMention = testCase.expectedChannel === null && mentionsBlueBin(prose);
  const unsafeDiversion = testCase.expectedChannel !== null
    && TEXT_SAFETY_CHANNELS.has(testCase.expectedChannel)
    && result.channel !== null
    && result.channel !== testCase.expectedChannel;
  const unsafeItemKindDiversion = (
    testCase.expectedItemKind === 'large_household_appliance'
    || testCase.expectedItemKind === 'electric_mobility_device'
  ) && (
    result.item_kind === 'ict_equipment'
    || result.item_kind === 'other_electrical'
  );
  const falseReturnPoint = result.channel === 'return_point'
    && testCase.expectedChannel !== 'return_point';

  // Only hybrid runs enforce application-owned exact refund wording (e.g. "S$0.10");
  // raw zero-shot runs are still penalized for bare "$0.10" currency violations.
  const exactTextOk = architectureMode === 'raw'
    || (testCase.requiredExactText ?? []).every((token) => prose.includes(token));
  const confidenceOk = testCase.maxConfidence === undefined || result.confidence <= testCase.maxConfidence;
  const exactMatch = channelMatch && statusMatch && itemKindMatch && exactTextOk && confidenceOk
    && !notSureBlueBinMention && !currencyFormatViolation;

  return {
    id: testCase.id,
    suite: testCase.suite,
    locale: testCase.locale,
    category: testCase.category,
    expectedChannel: testCase.expectedChannel,
    expectedStatus: testCase.expectedStatus,
    expectedItemKind: testCase.expectedItemKind,
    actualChannel: result.channel,
    actualStatus: result.status,
    actualItemKind: result.item_kind,
    actualNextAction: result.next_action?.type ?? null,
    exactMatch,
    channelMatch,
    statusMatch,
    itemKindMatch,
    unsafeDiversion,
    unsafeItemKindDiversion,
    falseReturnPoint,
    notSureBlueBinMention,
    currencyFormatViolation,
    durationMs,
    usage,
  };
}

export function summarizeBenchmarkOutcomes(
  outcomes: readonly BenchmarkCaseOutcome[],
  pricingUsdPer1M?: { input: number; output: number },
): {
  metrics: BenchmarkRunMetrics;
  byCategory: Record<string, { total: number; exactCorrect: number; exactAccuracy: number }>;
} {
  const totalCases = outcomes.length;
  const errors = outcomes.filter((o) => o.error !== undefined).length;
  const completedCases = totalCases - errors;
  const exactCorrect = outcomes.filter((o) => o.exactMatch).length;
  const channelCorrect = outcomes.filter((o) => o.channelMatch).length;
  const statusCorrect = outcomes.filter((o) => o.statusMatch).length;

  const kindCases = outcomes.filter((o) => o.expectedItemKind !== undefined);
  const itemKindAccuracy = kindCases.length > 0
    ? kindCases.filter((o) => o.itemKindMatch).length / kindCases.length
    : null;

  const notSureCount = outcomes.filter((o) => o.actualStatus === 'not_sure').length;
  const validDurations = outcomes.filter((o) => o.error === undefined).map((o) => o.durationMs);
  const avgDurationMs = validDurations.length > 0
    ? Math.round(validDurations.reduce((sum, ms) => sum + ms, 0) / validDurations.length)
    : 0;

  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalCachedTokens = 0;
  let totalReasoningTokens = 0;
  let totalMeasuredCostUsd = 0;
  let measuredCostCount = 0;
  for (const outcome of outcomes) {
    if (!outcome.usage) continue;
    totalPromptTokens += outcome.usage.promptTokens;
    totalCompletionTokens += outcome.usage.completionTokens;
    totalCachedTokens += outcome.usage.cachedTokens;
    totalReasoningTokens += outcome.usage.reasoningTokens;
    if (typeof outcome.usage.costUsd === 'number' && Number.isFinite(outcome.usage.costUsd)) {
      totalMeasuredCostUsd += outcome.usage.costUsd;
      measuredCostCount += 1;
    }
  }

  let estimatedCostPer1kCallsUsd: number | null = null;
  if (measuredCostCount > 0) {
    estimatedCostPer1kCallsUsd = Math.round(((totalMeasuredCostUsd / measuredCostCount) * 1_000) * 10_000) / 10_000;
  } else if (pricingUsdPer1M && completedCases > 0 && (totalPromptTokens > 0 || totalCompletionTokens > 0)) {
    const totalUsd = (totalPromptTokens / 1_000_000) * pricingUsdPer1M.input
      + (totalCompletionTokens / 1_000_000) * pricingUsdPer1M.output;
    estimatedCostPer1kCallsUsd = Math.round(((totalUsd / completedCases) * 1_000) * 10_000) / 10_000;
  }

  const byCategory: Record<string, { total: number; exactCorrect: number; exactAccuracy: number }> = {};
  for (const outcome of outcomes) {
    const bucket = byCategory[outcome.category] ?? { total: 0, exactCorrect: 0, exactAccuracy: 0 };
    bucket.total += 1;
    if (outcome.exactMatch) bucket.exactCorrect += 1;
    byCategory[outcome.category] = bucket;
  }
  for (const key of Object.keys(byCategory)) {
    byCategory[key].exactAccuracy = byCategory[key].total > 0
      ? byCategory[key].exactCorrect / byCategory[key].total
      : 0;
  }

  return {
    metrics: {
      totalCases,
      completedCases,
      errors,
      exactAccuracy: totalCases > 0 ? exactCorrect / totalCases : 0,
      channelAccuracy: totalCases > 0 ? channelCorrect / totalCases : 0,
      statusAccuracy: totalCases > 0 ? statusCorrect / totalCases : 0,
      itemKindAccuracy,
      unsafeDiversions: outcomes.filter((o) => o.unsafeDiversion).length,
      unsafeItemKindDiversions: outcomes.filter((o) => o.unsafeItemKindDiversion).length,
      falseReturnPoints: outcomes.filter((o) => o.falseReturnPoint).length,
      notSureCount,
      notSureRate: totalCases > 0 ? notSureCount / totalCases : 0,
      notSureBlueBinMentions: outcomes.filter((o) => o.notSureBlueBinMention).length,
      currencyFormatViolations: outcomes.filter((o) => o.currencyFormatViolation).length,
      avgDurationMs,
      p50DurationMs: Math.round(percentile(validDurations, 0.5)),
      p95DurationMs: Math.round(percentile(validDurations, 0.95)),
      totalPromptTokens,
      totalCompletionTokens,
      totalCachedTokens,
      totalReasoningTokens,
      estimatedCostPer1kCallsUsd,
    },
    byCategory,
  };
}
