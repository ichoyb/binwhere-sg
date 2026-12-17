import { createHash } from 'node:crypto';
import type { ChannelType, ClassifyStatus, ItemKind, Locale } from '@binwhere/core';
import { TEST_ITEMS, TEXT_BASELINE } from '../classify-eval/test-items';
import {
  BCRS_BASELINE,
  BCRS_IMAGE_CASES,
  BCRS_IMAGE_SOURCES,
  BCRS_TEXT_CASES,
} from '../classify-eval/bcrs-test-cases';
import {
  SG_LOCAL_PACK_META,
  SG_LOCAL_TRAP_CASES,
  type SgLocalTrapCategory,
} from './local-sg-pack';

export type BenchmarkSuiteId =
  | 'consumer-text'
  | 'bcrs-text'
  | 'sg-local'
  | 'all-text';

export interface BenchmarkTextCase {
  id: string;
  suite: 'consumer-text' | 'bcrs-text' | 'sg-local';
  text: string;
  locale: Locale;
  expectedChannel: ChannelType | null;
  expectedStatus: ClassifyStatus;
  expectedItemKind?: ItemKind;
  expectedNextAction?: 'return_container' | 'check_container_type' | null;
  requiredExactText?: readonly string[];
  maxConfidence?: number;
  category: string;
  title?: string;
  whyModelsFail?: string;
  policyRule?: string;
}

export interface BenchmarkImageManifestSummary {
  suiteId: string;
  totalCases: number;
  uniqueSources: number;
  returnPointCases: number;
  holdoutCases: number;
  licenceBoundary: string;
  reproduceCommand: string;
}

export const BENCHMARK_VERSION = 'SG-RecycleBench-v1';

function slugifyId(prefix: string, index: number, text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${prefix}-${String(index + 1).padStart(3, '0')}-${slug || 'case'}`;
}

export const CONSUMER_TEXT_CASES: readonly BenchmarkTextCase[] = TEST_ITEMS.map((item, idx) => ({
  id: slugifyId('consumer', idx, item.text),
  suite: 'consumer-text',
  text: item.text,
  locale: item.locale ?? 'en',
  expectedChannel: item.expectedChannel,
  expectedStatus: item.expectedStatus,
  expectedItemKind: item.expectedItemKind,
  category: item.category,
}));

export const BCRS_MULTILINGUAL_TEXT_CASES: readonly BenchmarkTextCase[] = BCRS_TEXT_CASES.map((item) => ({
  id: `bcrs-text-${item.id}`,
  suite: 'bcrs-text',
  text: item.text,
  locale: item.locale,
  expectedChannel: item.channel,
  expectedStatus: item.status,
  expectedItemKind: item.expectedItemKind,
  expectedNextAction: item.channel === 'return_point'
    ? 'return_container'
    : item.channel !== null ? null : item.nextAction,
  requiredExactText: item.requiredExactText,
  maxConfidence: item.maxConfidence,
  category: `bcrs_${item.locale}`,
}));

export const SG_LOCAL_BENCHMARK_CASES: readonly BenchmarkTextCase[] = SG_LOCAL_TRAP_CASES.map((item) => ({
  id: item.id,
  suite: 'sg-local',
  title: item.title,
  text: item.text,
  locale: item.locale,
  expectedChannel: item.expectedChannel,
  expectedStatus: item.expectedStatus,
  expectedItemKind: item.expectedItemKind,
  expectedNextAction: item.expectedChannel === 'return_point' ? 'return_container' : null,
  requiredExactText: item.expectedChannel === 'return_point' ? ['S$0.10'] : undefined,
  category: item.category,
  whyModelsFail: item.whyModelsFail,
  policyRule: item.policyRule,
}));

export const ALL_TEXT_BENCHMARK_CASES: readonly BenchmarkTextCase[] = [
  ...CONSUMER_TEXT_CASES,
  ...BCRS_MULTILINGUAL_TEXT_CASES,
  ...SG_LOCAL_BENCHMARK_CASES,
];

export function selectTextSuite(suite: BenchmarkSuiteId): readonly BenchmarkTextCase[] {
  switch (suite) {
    case 'consumer-text':
      return CONSUMER_TEXT_CASES;
    case 'bcrs-text':
      return BCRS_MULTILINGUAL_TEXT_CASES;
    case 'sg-local':
      return SG_LOCAL_BENCHMARK_CASES;
    case 'all-text':
      return ALL_TEXT_BENCHMARK_CASES;
  }
}

export const IMAGE_MANIFEST_SUMMARY: BenchmarkImageManifestSummary = {
  suiteId: BCRS_BASELINE.id,
  totalCases: BCRS_IMAGE_CASES.length,
  uniqueSources: BCRS_IMAGE_SOURCES.length,
  returnPointCases: BCRS_IMAGE_CASES.filter((c) => c.channel === 'return_point').length,
  holdoutCases: BCRS_IMAGE_CASES.filter((c) => c.partition === 'holdout').length,
  licenceBoundary:
    'Publisher-owned real-world photographs are never redistributed; the open manifest pins source URLs, crop rectangles, and SHA-256 checksums for local verification.',
  reproduceCommand: 'cd app && npm run fixtures:prefetch && npm run test:classify:bcrs -- --mode=image',
};

export const BENCHMARK_DATASET_DIGESTS = {
  version: BENCHMARK_VERSION,
  consumerTextDigest: createHash('sha256')
    .update(JSON.stringify({ baseline: TEXT_BASELINE.id, cases: CONSUMER_TEXT_CASES }))
    .digest('hex'),
  bcrsTextDigest: createHash('sha256')
    .update(JSON.stringify({ baseline: BCRS_BASELINE.id, cases: BCRS_MULTILINGUAL_TEXT_CASES }))
    .digest('hex'),
  sgLocalDigest: createHash('sha256')
    .update(JSON.stringify({ pack: SG_LOCAL_PACK_META.id, cases: SG_LOCAL_BENCHMARK_CASES }))
    .digest('hex'),
  combinedTextDigest: createHash('sha256')
    .update(JSON.stringify({ version: BENCHMARK_VERSION, cases: ALL_TEXT_BENCHMARK_CASES }))
    .digest('hex'),
} as const;

export const BENCHMARK_SUITE_COUNTS = {
  consumerText: CONSUMER_TEXT_CASES.length,
  bcrsText: BCRS_MULTILINGUAL_TEXT_CASES.length,
  sgLocal: SG_LOCAL_BENCHMARK_CASES.length,
  allText: ALL_TEXT_BENCHMARK_CASES.length,
  bcrsImage: BCRS_IMAGE_CASES.length,
  totalCases: ALL_TEXT_BENCHMARK_CASES.length + BCRS_IMAGE_CASES.length,
} as const;

export const SG_LOCAL_CATEGORY_COUNTS: Record<SgLocalTrapCategory, number> = {
  bcrs_trap: SG_LOCAL_TRAP_CASES.filter((c) => c.category === 'bcrs_trap').length,
  hawker_local: SG_LOCAL_TRAP_CASES.filter((c) => c.category === 'hawker_local').length,
  safety_ewaste: SG_LOCAL_TRAP_CASES.filter((c) => c.category === 'safety_ewaste').length,
  reusable_routing: SG_LOCAL_TRAP_CASES.filter((c) => c.category === 'reusable_routing').length,
};
