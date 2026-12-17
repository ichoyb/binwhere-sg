import type { ChannelType, ClassifyStatus, ItemKind, Locale } from '@binwhere/core';
import rawSnapshot from '@/data/benchmark-snapshot.json';

export type BenchmarkSuiteFilter =
  | 'all'
  | 'consumer-text'
  | 'bcrs-text'
  | 'bcrs-image'
  | 'sg-local'
  | 'all-text';

export interface BenchmarkLeaderboardEntry {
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

export interface BenchmarkSpotlightCase {
  id: string;
  title: string;
  text: string;
  locale: Locale;
  expectedChannel: ChannelType;
  expectedStatus: ClassifyStatus;
  expectedItemKind?: ItemKind;
  category: 'bcrs_trap' | 'hawker_local' | 'safety_ewaste' | 'reusable_routing';
  whyModelsFail: string;
  policyRule: string;
}

export interface BenchmarkModelPairDelta {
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

export interface BenchmarkCaseModelVerdict {
  model: string;
  mode: 'raw' | 'hybrid';
  actualChannel: string | null;
  actualItemKind?: string;
  exactMatch: boolean;
  unsafeDiversion: boolean;
  falseReturnPoint: boolean;
}

export interface BenchmarkSnapshotFile {
  schemaVersion: 1;
  benchmarkVersion: string;
  releaseEvidenceRecordedAt: string;
  releaseEvidenceDigests: {
    consumerTextTruthDigest: string;
    bcrsTextTruthDigest: string;
    bcrsImageTruthDigest: string;
  };
  datasetDigests: {
    version: string;
    consumerTextDigest: string;
    bcrsTextDigest: string;
    sgLocalDigest: string;
    combinedTextDigest: string;
  };
  suiteCounts: {
    consumerText: number;
    bcrsText: number;
    sgLocal: number;
    allText: number;
    bcrsImage: number;
    totalCases: number;
  };
  localPackMeta: {
    id: string;
    reviewedAt: string;
    licence: string;
    description: string;
  };
  localCategoryCounts: Record<BenchmarkSpotlightCase['category'], number>;
  imageManifest: {
    suiteId: string;
    totalCases: number;
    uniqueSources: number;
    returnPointCases: number;
    holdoutCases: number;
    licenceBoundary: string;
    reproduceCommand: string;
  };
  entries: BenchmarkLeaderboardEntry[];
  rawVsHybridPairs: BenchmarkModelPairDelta[];
  caseVerdicts: Record<string, BenchmarkCaseModelVerdict[]>;
  spotlightCases: BenchmarkSpotlightCase[];
}

export const BENCHMARK_SNAPSHOT = rawSnapshot as BenchmarkSnapshotFile;
