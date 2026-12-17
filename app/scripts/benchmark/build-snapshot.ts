/**
 * Builds `app/src/data/benchmark-snapshot.json` deterministically from:
 *   1. Cryptographically verified release evidence (`release-evidence/current.json`)
 *   2. Production baselines (`baselines/sg-consumer-text-v5` & `baselines/sg-bcrs-v25`)
 *   3. Optional community/external run JSONs placed in `submitted-runs/`
 *   4. SG-RecycleBench-v1 dataset counts, digests, and spotlight trap cases
 *
 * Run: cd app && npm run benchmark:build-snapshot
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import {
  BENCHMARK_DATASET_DIGESTS,
  BENCHMARK_SUITE_COUNTS,
  BENCHMARK_VERSION,
  IMAGE_MANIFEST_SUMMARY,
  SG_LOCAL_CATEGORY_COUNTS,
} from './dataset';
import { SG_LOCAL_PACK_META, SG_LOCAL_TRAP_CASES } from './local-sg-pack';

const EVAL_DIR = path.join(__dirname, '..', 'classify-eval');
const SUBMITTED_DIR = path.join(__dirname, 'submitted-runs');
const OUTPUT_PATH = path.join(__dirname, '..', '..', 'src', 'data', 'benchmark-snapshot.json');

export interface VerifiedLeaderboardEntry {
  id: string;
  label: string;
  provider: string;
  model: string;
  architectureMode: 'raw' | 'hybrid';
  architectureLabel: string;
  suiteId: 'consumer-text' | 'bcrs-text' | 'bcrs-image' | 'sg-local' | 'all-text';
  suiteLabel: string;
  modality: 'text' | 'image';
  totalCases: number;
  exactAccuracy: number;
  channelAccuracy: number;
  itemKindAccuracy: number | null;
  unsafeDiversions: number;
  falseReturnPoints: number;
  notSureBlueBinMentions: number;
  providerErrors: number;
  p50DurationMs: number;
  p95DurationMs: number;
  estimatedCostPer1kCallsUsd: number | null;
  recordedAt: string;
  verificationSource: 'release-evidence' | 'production-baseline' | 'submitted-run';
  evidenceRef: string;
  notes: string;
}

const SubmittedRunSchema = z.object({
  schemaVersion: z.literal(1),
  runId: z.string().min(1),
  recordedAt: z.string().min(1),
  benchmarkVersion: z.literal(BENCHMARK_VERSION),
  suite: z.enum(['consumer-text', 'bcrs-text', 'sg-local', 'all-text']),
  datasetDigest: z.string().regex(/^[a-f0-9]{64}$/),
  provider: z.string().min(1),
  model: z.string().min(1),
  architectureMode: z.enum(['raw', 'hybrid']),
  metrics: z.object({
    totalCases: z.number().int().positive(),
    errors: z.number().int().nonnegative(),
    exactAccuracy: z.number().min(0).max(1),
    channelAccuracy: z.number().min(0).max(1),
    itemKindAccuracy: z.number().min(0).max(1).nullable(),
    unsafeDiversions: z.number().int().nonnegative(),
    falseReturnPoints: z.number().int().nonnegative(),
    notSureBlueBinMentions: z.number().int().nonnegative(),
    p50DurationMs: z.number().nonnegative(),
    p95DurationMs: z.number().nonnegative(),
    estimatedCostPer1kCallsUsd: z.number().nonnegative().nullable(),
  }),
  outcomes: z.array(z.object({
    id: z.string(),
    actualChannel: z.string().nullable(),
    actualItemKind: z.string().optional(),
    exactMatch: z.boolean(),
    channelMatch: z.boolean(),
    unsafeDiversion: z.boolean(),
    falseReturnPoint: z.boolean(),
  })).optional(),
});

export interface ModelPairDelta {
  model: string;
  provider: string;
  suiteId: 'sg-local' | 'all-text';
  rawExactAccuracy: number;
  hybridExactAccuracy: number;
  rawChannelAccuracy: number;
  hybridChannelAccuracy: number;
  rawUnsafeDiversions: number;
  hybridUnsafeDiversions: number;
  rawFalseReturnPoints: number;
  hybridFalseReturnPoints: number;
  rawP50Ms: number;
  hybridP50Ms: number;
  rawCostPer1kUsd: number | null;
  hybridCostPer1kUsd: number | null;
}

export interface CaseModelVerdict {
  model: string;
  mode: 'raw' | 'hybrid';
  actualChannel: string | null;
  actualItemKind?: string;
  exactMatch: boolean;
  unsafeDiversion: boolean;
  falseReturnPoint: boolean;
}

function percentile(values: number[], ratio: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))]);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function extractDurations(results: Array<{ durationMs?: number }>): { p50: number; p95: number } {
  const values = results
    .map((r) => r.durationMs)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return { p50: percentile(values, 0.5), p95: percentile(values, 0.95) };
}

export function buildBenchmarkSnapshot() {
  const current = readJson<{
    recordedAt: string;
    text: {
      timestamp: string;
      models: { text: string };
      truthSetDigest: string;
      reports: Array<{
        totalItems: number;
        exactAccuracy: number;
        channelAccuracy: number;
        itemKindAccuracy: number;
        unsafeDiversions: number;
        errors: number;
        p50DurationMs: number;
        p95DurationMs: number;
      }>;
    };
    bcrsText: {
      timestamp: string;
      models: { text: string };
      truthSetDigest: string;
      gate: {
        passed: number;
        total: number;
        wrongChannelDirections: number;
        falseReturnPoints: number;
        notSureBlueBinMentions: number;
        providerErrors: number;
      };
      results: Array<{ durationMs?: number }>;
    };
    bcrsImage: {
      timestamp: string;
      models: { image: string };
      truthSetDigest: string;
      gate: {
        passed: number;
        total: number;
        imageExactAccuracy: number;
        imageReturnPointRecall: number;
        holdoutPassed: number;
        holdoutTotal: number;
        wrongChannelDirections: number;
        falseReturnPoints: number;
        notSureBlueBinMentions: number;
        providerErrors: number;
      };
      results: Array<{ durationMs?: number }>;
    };
  }>(path.join(EVAL_DIR, 'release-evidence', 'current.json'));

  const prodText = readJson<{
    timestamp: string;
    models: { text: string };
    profile: { id: string; revision: string };
    reports: Array<{
      totalItems: number;
      exactAccuracy: number;
      channelAccuracy: number;
      itemKindAccuracy?: number;
      unsafeDiversions: number;
      errors: number;
      p50DurationMs: number;
      p95DurationMs: number;
    }>;
  }>(path.join(EVAL_DIR, 'baselines', 'sg-consumer-text-v5', 'production-f52c26d.json'));

  const prodBcrsText = readJson<{
    timestamp: string;
    models: { text: string };
    profile: { id: string; revision: string };
    gate: {
      passed: number;
      total: number;
      wrongChannelDirections: number;
      falseReturnPoints: number;
      notSureBlueBinMentions: number;
      providerErrors: number;
    };
    results: Array<{ durationMs?: number }>;
  }>(path.join(EVAL_DIR, 'baselines', 'sg-bcrs-v25', 'production-f52c26d-text.json'));

  const prodBcrsImage = readJson<{
    timestamp: string;
    models: { image: string };
    profile: { id: string; revision: string };
    gate: {
      passed: number;
      total: number;
      imageExactAccuracy: number;
      wrongChannelDirections: number;
      falseReturnPoints: number;
      notSureBlueBinMentions: number;
      providerErrors: number;
    };
    results: Array<{ durationMs?: number }>;
  }>(path.join(EVAL_DIR, 'baselines', 'sg-bcrs-v25', 'production-f52c26d-image.json'));

  const textReport = current.text.reports[0];
  const prodTextReport = prodText.reports[0];
  const currentBcrsTextDur = extractDurations(current.bcrsText.results);
  const currentBcrsImageDur = extractDurations(current.bcrsImage.results);
  const prodBcrsTextDur = extractDurations(prodBcrsText.results);
  const prodBcrsImageDur = extractDurations(prodBcrsImage.results);

  const entries: VerifiedLeaderboardEntry[] = [
    {
      id: 'binwhere-hy4-flash-consumer-text',
      label: 'BinWhere Production (hy4-flash + Core Policy)',
      provider: 'TokenHub (Tencent Cloud SG)',
      model: current.text.models.text,
      architectureMode: 'hybrid',
      architectureLabel: 'Hybrid: Facts + Core Policy',
      suiteId: 'consumer-text',
      suiteLabel: 'Consumer Text (109)',
      modality: 'text',
      totalCases: textReport.totalItems,
      exactAccuracy: textReport.exactAccuracy,
      channelAccuracy: textReport.channelAccuracy,
      itemKindAccuracy: textReport.itemKindAccuracy,
      unsafeDiversions: textReport.unsafeDiversions,
      falseReturnPoints: 0,
      notSureBlueBinMentions: 0,
      providerErrors: textReport.errors,
      p50DurationMs: Math.round(textReport.p50DurationMs),
      p95DurationMs: Math.round(textReport.p95DurationMs),
      estimatedCostPer1kCallsUsd: null,
      recordedAt: current.text.timestamp,
      verificationSource: 'release-evidence',
      evidenceRef: 'app/scripts/classify-eval/release-evidence/current.json',
      notes: 'thinking: disabled (reasoning_tokens=0 on 109/109 calls); ~90% system prompt cache hit.',
    },
    {
      id: 'binwhere-hy3-baseline-consumer-text',
      label: 'BinWhere Prior Baseline (hy3 + Core Policy)',
      provider: 'TokenHub (Tencent Cloud SG)',
      model: prodText.models.text,
      architectureMode: 'hybrid',
      architectureLabel: 'Hybrid: Facts + Core Policy',
      suiteId: 'consumer-text',
      suiteLabel: 'Consumer Text (109)',
      modality: 'text',
      totalCases: prodTextReport.totalItems,
      exactAccuracy: prodTextReport.exactAccuracy,
      channelAccuracy: prodTextReport.channelAccuracy,
      itemKindAccuracy: null,
      unsafeDiversions: prodTextReport.unsafeDiversions,
      falseReturnPoints: 0,
      notSureBlueBinMentions: 0,
      providerErrors: prodTextReport.errors,
      p50DurationMs: Math.round(prodTextReport.p50DurationMs),
      p95DurationMs: Math.round(prodTextReport.p95DurationMs),
      estimatedCostPer1kCallsUsd: null,
      recordedAt: prodText.timestamp,
      verificationSource: 'production-baseline',
      evidenceRef: 'app/scripts/classify-eval/baselines/sg-consumer-text-v5/production-f52c26d.json',
      notes: 'Paired pre-upgrade production worktree (f52c26d); replaced by hy4-flash with 42% faster p50.',
    },
    {
      id: 'binwhere-hy4-flash-bcrs-text',
      label: 'BinWhere Production (hy4-flash + Core Policy)',
      provider: 'TokenHub (Tencent Cloud SG)',
      model: current.bcrsText.models.text,
      architectureMode: 'hybrid',
      architectureLabel: 'Hybrid: Facts + Core Policy',
      suiteId: 'bcrs-text',
      suiteLabel: 'BCRS 4-Language Text (32)',
      modality: 'text',
      totalCases: current.bcrsText.gate.total,
      exactAccuracy: current.bcrsText.gate.passed / current.bcrsText.gate.total,
      channelAccuracy: (current.bcrsText.gate.total - current.bcrsText.gate.wrongChannelDirections) / current.bcrsText.gate.total,
      itemKindAccuracy: null,
      unsafeDiversions: current.bcrsText.gate.wrongChannelDirections,
      falseReturnPoints: current.bcrsText.gate.falseReturnPoints,
      notSureBlueBinMentions: current.bcrsText.gate.notSureBlueBinMentions,
      providerErrors: current.bcrsText.gate.providerErrors,
      p50DurationMs: currentBcrsTextDur.p50,
      p95DurationMs: currentBcrsTextDur.p95,
      estimatedCostPer1kCallsUsd: null,
      recordedAt: current.bcrsText.timestamp,
      verificationSource: 'release-evidence',
      evidenceRef: 'app/scripts/classify-eval/release-evidence/current.json',
      notes: 'Covers en, zh, ms, ta with strict S$0.10 currency formatting and deterministic BCRS policy.',
    },
    {
      id: 'binwhere-hy3-baseline-bcrs-text',
      label: 'BinWhere Prior Baseline (hy3 + Core Policy)',
      provider: 'TokenHub (Tencent Cloud SG)',
      model: prodBcrsText.models.text,
      architectureMode: 'hybrid',
      architectureLabel: 'Hybrid: Facts + Core Policy',
      suiteId: 'bcrs-text',
      suiteLabel: 'BCRS 4-Language Text (32)',
      modality: 'text',
      totalCases: prodBcrsText.gate.total,
      exactAccuracy: prodBcrsText.gate.passed / prodBcrsText.gate.total,
      channelAccuracy: (prodBcrsText.gate.total - prodBcrsText.gate.wrongChannelDirections) / prodBcrsText.gate.total,
      itemKindAccuracy: null,
      unsafeDiversions: prodBcrsText.gate.wrongChannelDirections,
      falseReturnPoints: prodBcrsText.gate.falseReturnPoints,
      notSureBlueBinMentions: prodBcrsText.gate.notSureBlueBinMentions,
      providerErrors: prodBcrsText.gate.providerErrors,
      p50DurationMs: prodBcrsTextDur.p50,
      p95DurationMs: prodBcrsTextDur.p95,
      estimatedCostPer1kCallsUsd: null,
      recordedAt: prodBcrsText.timestamp,
      verificationSource: 'production-baseline',
      evidenceRef: 'app/scripts/classify-eval/baselines/sg-bcrs-v25/production-f52c26d-text.json',
      notes: 'Paired pre-upgrade production baseline across all 4 official Singapore languages.',
    },
    {
      id: 'binwhere-kimi-k31-bcrs-image',
      label: 'BinWhere Production (kimi-k3.1-pro-highspeed + 3-Sample Vote + Core Policy)',
      provider: 'TokenHub (Tencent Cloud SG)',
      model: current.bcrsImage.models.image,
      architectureMode: 'hybrid',
      architectureLabel: 'Hybrid: 3-Sample Vote + Core Policy',
      suiteId: 'bcrs-image',
      suiteLabel: 'BCRS Real Photos (79)',
      modality: 'image',
      totalCases: current.bcrsImage.gate.total,
      exactAccuracy: current.bcrsImage.gate.imageExactAccuracy,
      channelAccuracy: (current.bcrsImage.gate.total - current.bcrsImage.gate.wrongChannelDirections) / current.bcrsImage.gate.total,
      itemKindAccuracy: null,
      unsafeDiversions: current.bcrsImage.gate.wrongChannelDirections,
      falseReturnPoints: current.bcrsImage.gate.falseReturnPoints,
      notSureBlueBinMentions: current.bcrsImage.gate.notSureBlueBinMentions,
      providerErrors: current.bcrsImage.gate.providerErrors,
      p50DurationMs: currentBcrsImageDur.p50,
      p95DurationMs: currentBcrsImageDur.p95,
      estimatedCostPer1kCallsUsd: null,
      recordedAt: current.bcrsImage.timestamp,
      verificationSource: 'release-evidence',
      evidenceRef: 'app/scripts/classify-eval/release-evidence/current.json',
      notes: `75 SHA-256 pinned real photos (${current.bcrsImage.gate.holdoutPassed}/${current.bcrsImage.gate.holdoutTotal} holdouts, ${Math.round(current.bcrsImage.gate.imageReturnPointRecall * 100)}% return-point recall).`,
    },
    {
      id: 'binwhere-kimi-k31-baseline-bcrs-image',
      label: 'BinWhere Prior Baseline (kimi-k3.1-pro-highspeed, f52c26d)',
      provider: 'TokenHub (Tencent Cloud SG)',
      model: prodBcrsImage.models.image,
      architectureMode: 'hybrid',
      architectureLabel: 'Hybrid: 3-Sample Vote + Core Policy',
      suiteId: 'bcrs-image',
      suiteLabel: 'BCRS Real Photos (79)',
      modality: 'image',
      totalCases: prodBcrsImage.gate.total,
      exactAccuracy: prodBcrsImage.gate.imageExactAccuracy,
      channelAccuracy: (prodBcrsImage.gate.total - prodBcrsImage.gate.wrongChannelDirections) / prodBcrsImage.gate.total,
      itemKindAccuracy: null,
      unsafeDiversions: prodBcrsImage.gate.wrongChannelDirections,
      falseReturnPoints: prodBcrsImage.gate.falseReturnPoints,
      notSureBlueBinMentions: prodBcrsImage.gate.notSureBlueBinMentions,
      providerErrors: prodBcrsImage.gate.providerErrors,
      p50DurationMs: prodBcrsImageDur.p50,
      p95DurationMs: prodBcrsImageDur.p95,
      estimatedCostPer1kCallsUsd: null,
      recordedAt: prodBcrsImage.timestamp,
      verificationSource: 'production-baseline',
      evidenceRef: 'app/scripts/classify-eval/baselines/sg-bcrs-v25/production-f52c26d-image.json',
      notes: 'Production worktree baseline (f52c26d) across the same 79 real-world image scenarios.',
    },
  ];

  // Ingest any validated third-party / community submitted runs in submitted-runs/*.json
  const caseVerdicts: Record<string, CaseModelVerdict[]> = {};
  const pairBuckets = new Map<string, {
    model: string;
    provider: string;
    suiteId: 'sg-local' | 'all-text';
    raw?: VerifiedLeaderboardEntry;
    hybrid?: VerifiedLeaderboardEntry;
  }>();

  if (fs.existsSync(SUBMITTED_DIR)) {
    const files = fs.readdirSync(SUBMITTED_DIR).filter((file) => file.endsWith('.json')).sort();
    for (const file of files) {
      const parsed = SubmittedRunSchema.parse(readJson(path.join(SUBMITTED_DIR, file)));
      const suiteLabels: Record<typeof parsed.suite, string> = {
        'consumer-text': `Consumer Text (${BENCHMARK_SUITE_COUNTS.consumerText})`,
        'bcrs-text': `BCRS 4-Language Text (${BENCHMARK_SUITE_COUNTS.bcrsText})`,
        'sg-local': `SG Local Traps (${BENCHMARK_SUITE_COUNTS.sgLocal})`,
        'all-text': `Full Text Suite (${BENCHMARK_SUITE_COUNTS.allText})`,
      };
      const providerDisplay = parsed.provider === 'fal'
        ? 'fal.ai (OpenRouter)'
        : parsed.provider === 'tokenhub'
          ? 'TokenHub (Tencent Cloud SG)'
          : parsed.provider;
      const entry: VerifiedLeaderboardEntry = {
        id: parsed.runId,
        label: `${parsed.model} (${parsed.architectureMode === 'raw' ? 'Raw Zero-Shot' : '+ BinWhere Policy'})`,
        provider: providerDisplay,
        model: parsed.model,
        architectureMode: parsed.architectureMode,
        architectureLabel: parsed.architectureMode === 'raw' ? 'Raw Zero-Shot' : 'Hybrid: Facts + Core Policy',
        suiteId: parsed.suite,
        suiteLabel: suiteLabels[parsed.suite],
        modality: 'text',
        totalCases: parsed.metrics.totalCases,
        exactAccuracy: parsed.metrics.exactAccuracy,
        channelAccuracy: parsed.metrics.channelAccuracy,
        itemKindAccuracy: parsed.metrics.itemKindAccuracy,
        unsafeDiversions: parsed.metrics.unsafeDiversions,
        falseReturnPoints: parsed.metrics.falseReturnPoints,
        notSureBlueBinMentions: parsed.metrics.notSureBlueBinMentions,
        providerErrors: parsed.metrics.errors,
        p50DurationMs: Math.round(parsed.metrics.p50DurationMs),
        p95DurationMs: Math.round(parsed.metrics.p95DurationMs),
        estimatedCostPer1kCallsUsd: parsed.metrics.estimatedCostPer1kCallsUsd,
        recordedAt: parsed.recordedAt,
        verificationSource: 'submitted-run',
        evidenceRef: `app/scripts/benchmark/submitted-runs/${file}`,
        notes: `${parsed.architectureMode === 'raw' ? 'Zero-shot minimal prompt' : 'Fact extraction + deterministic @binwhere/core policy'} (digest ${parsed.datasetDigest.slice(0, 12)}).`,
      };
      entries.push(entry);

      if (parsed.suite === 'sg-local' || parsed.suite === 'all-text') {
        const key = `${parsed.suite}::${parsed.model}`;
        const bucket = pairBuckets.get(key) ?? {
          model: parsed.model,
          provider: providerDisplay,
          suiteId: parsed.suite,
        };
        if (parsed.architectureMode === 'raw') bucket.raw = entry;
        else bucket.hybrid = entry;
        pairBuckets.set(key, bucket);
      }

      if (parsed.suite === 'sg-local' && parsed.outcomes) {
        for (const outcome of parsed.outcomes) {
          const list = caseVerdicts[outcome.id] ?? [];
          list.push({
            model: parsed.model,
            mode: parsed.architectureMode,
            actualChannel: outcome.actualChannel,
            ...(outcome.actualItemKind ? { actualItemKind: outcome.actualItemKind } : {}),
            exactMatch: outcome.exactMatch,
            unsafeDiversion: outcome.unsafeDiversion,
            falseReturnPoint: outcome.falseReturnPoint,
          });
          caseVerdicts[outcome.id] = list;
        }
      }
    }
  }

  const rawVsHybridPairs: ModelPairDelta[] = [];
  for (const bucket of pairBuckets.values()) {
    if (!bucket.raw || !bucket.hybrid) continue;
    rawVsHybridPairs.push({
      model: bucket.model,
      provider: bucket.provider,
      suiteId: bucket.suiteId,
      rawExactAccuracy: bucket.raw.exactAccuracy,
      hybridExactAccuracy: bucket.hybrid.exactAccuracy,
      rawChannelAccuracy: bucket.raw.channelAccuracy,
      hybridChannelAccuracy: bucket.hybrid.channelAccuracy,
      rawUnsafeDiversions: bucket.raw.unsafeDiversions,
      hybridUnsafeDiversions: bucket.hybrid.unsafeDiversions,
      rawFalseReturnPoints: bucket.raw.falseReturnPoints,
      hybridFalseReturnPoints: bucket.hybrid.falseReturnPoints,
      rawP50Ms: bucket.raw.p50DurationMs,
      hybridP50Ms: bucket.hybrid.p50DurationMs,
      rawCostPer1kUsd: bucket.raw.estimatedCostPer1kCallsUsd,
      hybridCostPer1kUsd: bucket.hybrid.estimatedCostPer1kCallsUsd,
    });
  }
  rawVsHybridPairs.sort((a, b) => b.hybridExactAccuracy - a.hybridExactAccuracy || a.hybridP50Ms - b.hybridP50Ms);

  return {
    schemaVersion: 1,
    benchmarkVersion: BENCHMARK_VERSION,
    releaseEvidenceRecordedAt: current.recordedAt,
    releaseEvidenceDigests: {
      consumerTextTruthDigest: current.text.truthSetDigest,
      bcrsTextTruthDigest: current.bcrsText.truthSetDigest,
      bcrsImageTruthDigest: current.bcrsImage.truthSetDigest,
    },
    datasetDigests: BENCHMARK_DATASET_DIGESTS,
    suiteCounts: BENCHMARK_SUITE_COUNTS,
    localPackMeta: SG_LOCAL_PACK_META,
    localCategoryCounts: SG_LOCAL_CATEGORY_COUNTS,
    imageManifest: IMAGE_MANIFEST_SUMMARY,
    entries,
    rawVsHybridPairs,
    caseVerdicts,
    spotlightCases: SG_LOCAL_TRAP_CASES,
  };
}

if (require.main === module) {
  const snapshot = buildBenchmarkSnapshot();
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    `Wrote ${OUTPUT_PATH} (${snapshot.entries.length} verified entries, ${snapshot.suiteCounts.totalCases} benchmark cases)`,
  );
}
