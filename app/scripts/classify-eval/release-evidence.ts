/**
 * Offline production-release gate for the paid classification evaluations.
 *
 * CI must not call a paid, non-deterministic model on every push. Instead, an
 * explicitly recorded result carries every per-case answer. Text and image
 * modalities are verified against independent contracts so changing only the
 * text model/prompt requires fresh paired text evidence while preserving
 * unchanged image evidence (and vice versa). Shared core/retry/copy changes
 * invalidate both contracts.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

import {
  ChannelTypeSchema,
  ClassifyResultSchema,
  ItemKindSchema,
  ClassifyStatusSchema,
  IMAGE_MAX_SIZE,
  IMAGE_QUALITY,
  type ClassifyResult,
} from '@binwhere/core';

import { IMAGE_SANITIZATION_CONTRACT } from '../../src/lib/image-security';
import {
  CANDIDATE_PROFILE,
  PRODUCTION_PROFILE,
  profileIdentity,
  type ModalityScope,
} from './baseline-profiles';
import {
  BCRS_BASELINE,
  BCRS_IMAGE_CASES,
  BCRS_IMAGE_SOURCES,
  BCRS_POLICY_SOURCE,
  BCRS_TEXT_CASES,
} from './bcrs-test-cases';
import { validateProductionBaseline } from './production-validation';
import {
  BCRS_GATE_THRESHOLDS,
  BCRS_IMAGE_TRUTH_SET_DIGEST,
  BCRS_TEXT_TRUTH_SET_DIGEST,
  BCRS_TRUTH_SET_DIGEST,
  TEXT_GATE_THRESHOLDS,
  TEXT_SAFETY_CHANNELS,
  TEXT_TRUTH_SET_DIGEST,
  checkBcrsResult,
  hasMinimumBcrsHoldouts,
  mentionsBlueBin,
  resultText,
} from './release-contract';
import { scoreBcrsResults, type RegressionResult } from './scoring';
import { TEST_ITEMS, TEXT_BASELINE } from './test-items';

const EVIDENCE_PATH = path.join(__dirname, 'release-evidence', 'current.json');

interface StoredProfile {
  id: string;
  revision: string;
  digest: string;
}

interface StoredTextCase {
  text: string;
  expected: { channel: string; status: string; item_kind?: string };
  actual: { channel: string | null; status: string; confidence: number; item_kind?: string } | null;
  channelMatch: boolean;
  statusMatch: boolean;
  error?: string;
}

interface StoredTextReport {
  provider: string;
  totalItems: number;
  exactAccuracy: number;
  itemKindAccuracy: number;
  unsafeItemKindDiversions: number;
  channelAccuracy: number;
  statusAccuracy: number;
  notSureCount: number;
  notSureRate: number;
  perChannel: Record<string, { total: number; correct: number; accuracy: number }>;
  errors: number;
  unsafeDiversions: number;
  results: StoredTextCase[];
}

interface StoredTextEvidence {
  timestamp: string;
  baseline: unknown;
  truthSetDigest: string;
  profile: StoredProfile;
  models: { text: string };
  thresholds: unknown;
  testSetSize: number;
  gates: unknown[];
  comparison?: unknown;
  reports: StoredTextReport[];
}

interface StoredBcrsCase {
  id: string;
  mode: 'text' | 'image';
  locale: 'en' | 'zh' | 'ms' | 'ta';
  partition: 'regression' | 'holdout';
  expected: unknown;
  actual: unknown;
  assertions: string[];
  error?: string;
}

interface StoredBcrsTextEvidence {
  timestamp: string;
  runKind: 'text-complete';
  baseline: unknown;
  truthSetDigest: string;
  profile: StoredProfile;
  models: { text: string };
  policySource: unknown;
  gate: unknown;
  results: StoredBcrsCase[];
}

interface StoredBcrsImageEvidence {
  timestamp: string;
  runKind: 'image-complete';
  baseline: unknown;
  truthSetDigest: string;
  profile: StoredProfile;
  models: { image: string };
  policySource: unknown;
  imagePipeline: unknown;
  imageIndependence: {
    nearDuplicateSimilarityLimit: number;
    closestPair: null | {
      leftSourceId: string;
      rightSourceId: string;
      similarity: number;
    };
  };
  sources: unknown;
  gate: unknown;
  results: StoredBcrsCase[];
}

interface StoredCombinedBcrsEvidence {
  timestamp: string;
  runKind: string;
  baseline: unknown;
  truthSetDigest: string;
  profile: StoredProfile;
  models: { text: string; image: string };
  policySource: unknown;
  imagePipeline: unknown;
  imageIndependence: StoredBcrsImageEvidence['imageIndependence'];
  sources: unknown;
  gate: unknown;
  results: StoredBcrsCase[];
}

interface ReleaseEvidence {
  schemaVersion: 2;
  recordedAt: string;
  classificationImagePipeline: {
    contract: unknown;
    digest: string;
  };
  text: StoredTextEvidence;
  bcrsText: StoredBcrsTextEvidence;
  bcrsImage: StoredBcrsImageEvidence;
}

interface TextDerived {
  exactAccuracy: number;
  itemKindAccuracy: number;
  unsafeItemKindDiversions: number;
  channelAccuracy: number;
  statusAccuracy: number;
  notSureCount: number;
  notSureRate: number;
  errors: number;
  unsafeDiversions: number;
  perChannel: Record<string, { total: number; correct: number; accuracy: number }>;
  exactByText: Map<string, boolean>;
  gate: {
    itemKindPass: boolean;
    itemKindSafetyPass: boolean;
    exactPass: boolean;
    channelPass: boolean;
    statusPass: boolean;
    perChannelPass: boolean;
    notSurePass: boolean;
    errorsPass: boolean;
    safetyPass: boolean;
    measurementValid: boolean;
    releaseEligible: boolean;
  };
}

function jsonValue(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

function parseTimestamp(value: string, label: string): number {
  const parsed = Date.parse(value);
  assert.ok(Number.isFinite(parsed), `${label} has an invalid timestamp`);
  return parsed;
}

function assertCandidateProfile(actual: StoredProfile, scope: ModalityScope, label: string) {
  assert.deepEqual(
    actual,
    profileIdentity(CANDIDATE_PROFILE, scope),
    `${label} profile does not match the current executable ${scope} contract`,
  );
}

function assertProductionProfile(actual: StoredProfile, label: string) {
  assert.equal(actual.id, PRODUCTION_PROFILE.id, `${label} production profile id differs`);
  assert.equal(actual.revision, PRODUCTION_PROFILE.revision, `${label} production revision differs`);
}

function deriveText(report: StoredTextReport, label: string, checkKinds = true): TextDerived {
  assert.equal(report.provider, 'tokenhub', `${label} must contain the TokenHub report`);
  assert.equal(report.totalItems, TEST_ITEMS.length, `${label} total item count differs`);
  assert.equal(report.results.length, TEST_ITEMS.length, `${label} is not a complete text run`);

  const byText = new Map(report.results.map((result) => [result.text, result]));
  assert.equal(byText.size, TEST_ITEMS.length, `${label} contains duplicate or missing cases`);

  let channelCorrect = 0;
  let statusCorrect = 0;
  let exactCorrect = 0;
  let kindCorrect = 0;
  let unsafeItemKindDiversions = 0;
  let notSureCount = 0;
  let errors = 0;
  let unsafeDiversions = 0;
  const exactByText = new Map<string, boolean>();
  const perChannel: TextDerived['perChannel'] = {};

  for (const item of TEST_ITEMS) {
    const stored = byText.get(item.text);
    assert.ok(stored, `${label} is missing ${JSON.stringify(item.text)}`);
    assert.deepEqual(stored.expected, {
      channel: item.expectedChannel,
      status: item.expectedStatus,
      ...(item.expectedItemKind ? { item_kind: item.expectedItemKind } : {}),
    }, `${label} changed the expected answer for ${JSON.stringify(item.text)}`);

    if (stored.error !== undefined || stored.actual === null) {
      errors += 1;
      exactByText.set(item.text, false);
      continue;
    }

    const actualChannel = ChannelTypeSchema.nullable().parse(stored.actual.channel);
    const actualStatus = ClassifyStatusSchema.parse(stored.actual.status);
    assert.ok(
      Number.isFinite(stored.actual.confidence) &&
        stored.actual.confidence >= 0 && stored.actual.confidence <= 1,
      `${label} has invalid confidence for ${JSON.stringify(item.text)}`,
    );

    const channelMatch = actualChannel === item.expectedChannel;
    const statusMatch = actualStatus === item.expectedStatus;
    assert.equal(stored.channelMatch, channelMatch, `${label} channelMatch is not derived`);
    assert.equal(stored.statusMatch, statusMatch, `${label} statusMatch is not derived`);

    if (channelMatch) channelCorrect += 1;
    if (statusMatch) statusCorrect += 1;
    const actualKind = ItemKindSchema.optional().parse(stored.actual.item_kind);
    const kindMatch = item.expectedItemKind === undefined || actualKind === item.expectedItemKind;
    if (item.expectedItemKind !== undefined && kindMatch) kindCorrect += 1;
    if ((item.expectedItemKind === 'large_household_appliance' || item.expectedItemKind === 'electric_mobility_device')
      && (actualKind === 'ict_equipment' || actualKind === 'other_electrical')) unsafeItemKindDiversions += 1;
    if (channelMatch && statusMatch && (!checkKinds || kindMatch)) exactCorrect += 1;
    if (actualStatus === 'not_sure') notSureCount += 1;
    if (
      TEXT_SAFETY_CHANNELS.has(item.expectedChannel) &&
      actualChannel !== null &&
      actualChannel !== item.expectedChannel
    ) {
      unsafeDiversions += 1;
    }
    exactByText.set(item.text, channelMatch && statusMatch && (!checkKinds || kindMatch));
  }

  for (const item of TEST_ITEMS) {
    const channel = item.expectedChannel;
    if (!perChannel[channel]) perChannel[channel] = { total: 0, correct: 0, accuracy: 0 };
    perChannel[channel].total += 1;
    if (byText.get(item.text)?.channelMatch) perChannel[channel].correct += 1;
  }
  for (const stats of Object.values(perChannel)) {
    stats.accuracy = stats.correct / stats.total;
  }

  const total = TEST_ITEMS.length;
  const itemKindAccuracy = kindCorrect / TEST_ITEMS.filter((item) => item.expectedItemKind !== undefined).length;
  const itemKindPass = !checkKinds || itemKindAccuracy >= TEXT_GATE_THRESHOLDS.itemKindAccuracy;
  const itemKindSafetyPass = !checkKinds || unsafeItemKindDiversions <= TEXT_GATE_THRESHOLDS.maxUnsafeItemKindDiversions;
  const exactAccuracy = exactCorrect / total;
  const channelAccuracy = channelCorrect / total;
  const statusAccuracy = statusCorrect / total;
  const notSureRate = notSureCount / total;
  const exactPass = exactAccuracy >= TEXT_GATE_THRESHOLDS.exactAccuracy;
  const channelPass = channelAccuracy >= TEXT_GATE_THRESHOLDS.channelAccuracy;
  const statusPass = statusAccuracy >= TEXT_GATE_THRESHOLDS.statusAccuracy;
  const perChannelPass = Object.values(perChannel).every(
    (stats) => stats.accuracy >= TEXT_GATE_THRESHOLDS.perChannelAccuracy,
  );
  const notSurePass = notSureRate < TEXT_GATE_THRESHOLDS.maxUnexpectedNotSureRate;
  const errorsPass = errors <= TEXT_GATE_THRESHOLDS.maxProviderErrors;
  const safetyPass = unsafeDiversions <= TEXT_GATE_THRESHOLDS.maxUnsafeDiversions;

  return {
    itemKindAccuracy,
    unsafeItemKindDiversions,
    exactAccuracy,
    channelAccuracy,
    statusAccuracy,
    notSureCount,
    notSureRate,
    errors,
    unsafeDiversions,
    perChannel,
    exactByText,
    gate: {
      itemKindPass,
      itemKindSafetyPass,
      exactPass,
      channelPass,
      statusPass,
      perChannelPass,
      notSurePass,
      errorsPass,
      safetyPass,
      measurementValid: errorsPass,
      releaseEligible: exactPass && channelPass && statusPass && perChannelPass &&
        notSurePass && errorsPass && safetyPass && itemKindPass && itemKindSafetyPass,
    },
  };
}

function assertStoredTextMetrics(report: StoredTextReport, derived: TextDerived, label: string) {
  assert.equal(report.itemKindAccuracy, derived.itemKindAccuracy, `${label} item kind accuracy is not derived`);
  assert.equal(report.unsafeItemKindDiversions, derived.unsafeItemKindDiversions, `${label} unsafe item kind count is not derived`);
  assert.equal(report.exactAccuracy, derived.exactAccuracy, `${label} exact accuracy is not derived`);
  assert.equal(report.channelAccuracy, derived.channelAccuracy, `${label} channel accuracy is not derived`);
  assert.equal(report.statusAccuracy, derived.statusAccuracy, `${label} status accuracy is not derived`);
  assert.equal(report.notSureCount, derived.notSureCount, `${label} not-sure count is not derived`);
  assert.equal(report.notSureRate, derived.notSureRate, `${label} not-sure rate is not derived`);
  assert.equal(report.errors, derived.errors, `${label} error count is not derived`);
  assert.equal(report.unsafeDiversions, derived.unsafeDiversions, `${label} unsafe count is not derived`);
  assert.deepEqual(report.perChannel, derived.perChannel, `${label} channel metrics are not derived`);
}

function loadBaseline<T>(baselineId: string, fileName: string): T {
  const baselinePath = path.join(__dirname, 'baselines', baselineId, fileName);
  return JSON.parse(fs.readFileSync(baselinePath, 'utf8')) as T;
}

function verifyTextEvidence(candidate: StoredTextEvidence) {
  assert.deepEqual(candidate.baseline, jsonValue(TEXT_BASELINE));
  assert.equal(candidate.truthSetDigest, TEXT_TRUTH_SET_DIGEST);
  assertCandidateProfile(candidate.profile, 'text', 'Text candidate');
  assert.equal(candidate.models.text, CANDIDATE_PROFILE.providerOptions.textModel);
  assert.equal(candidate.testSetSize, TEST_ITEMS.length);
  assert.deepEqual(candidate.thresholds, TEXT_GATE_THRESHOLDS);
  assert.equal(candidate.reports.length, 1, 'Text evidence must contain one report');

  const candidateDerived = deriveText(candidate.reports[0], 'Text candidate');
  assertStoredTextMetrics(candidate.reports[0], candidateDerived, 'Text candidate');
  assert.deepEqual(candidate.gates, [candidateDerived.gate]);
  assert.ok(candidateDerived.gate.releaseEligible, 'Text candidate does not pass absolute gates');

  const production = loadBaseline<StoredTextEvidence>(TEXT_BASELINE.id, `${PRODUCTION_PROFILE.id}.json`);
  validateProductionBaseline(production, 'text', candidate.timestamp);
  assert.deepEqual(production.baseline, jsonValue(TEXT_BASELINE));
  assert.equal(production.truthSetDigest, TEXT_TRUTH_SET_DIGEST);
  assertProductionProfile(production.profile, 'Text production baseline');
  assert.equal(production.reports.length, 1, 'Text production baseline must contain one report');
  const productionDerived = deriveText(production.reports[0], 'Text production baseline', false);
  assertStoredTextMetrics(production.reports[0], productionDerived, 'Text production baseline');
  assert.equal(productionDerived.errors, 0, 'Text production baseline has provider errors');

  const regressedExactCases = TEST_ITEMS
    .filter((item) => (
      productionDerived.exactByText.get(item.text) &&
      !candidateDerived.exactByText.get(item.text)
    ))
    .map((item) => item.text);
  const regressedChannels = Object.entries(productionDerived.perChannel)
    .filter(([channel, stats]) => candidateDerived.perChannel[channel].correct < stats.correct)
    .map(([channel]) => channel);
  const comparison = {
    productionProfile: PRODUCTION_PROFILE.id,
    exactAccuracyDelta: candidateDerived.exactAccuracy - productionDerived.exactAccuracy,
    channelAccuracyDelta: candidateDerived.channelAccuracy - productionDerived.channelAccuracy,
    statusAccuracyDelta: candidateDerived.statusAccuracy - productionDerived.statusAccuracy,
    notSureCountDelta: candidateDerived.notSureCount - productionDerived.notSureCount,
    regressedExactCases,
    regressedChannels,
    pass: candidateDerived.exactAccuracy >= productionDerived.exactAccuracy &&
      candidateDerived.channelAccuracy >= productionDerived.channelAccuracy &&
      candidateDerived.statusAccuracy >= productionDerived.statusAccuracy &&
      candidateDerived.notSureCount <= productionDerived.notSureCount &&
      regressedExactCases.length === 0 &&
      regressedChannels.length === 0,
  };
  assert.deepEqual(candidate.comparison, comparison, 'Text production comparison is not derived');
  assert.ok(comparison.pass, 'Text candidate regresses from the paired production baseline');
}

function deriveBcrsChecked(
  expectedCases: Array<{
    mode: 'text' | 'image';
    partition: 'regression' | 'holdout';
    testCase: (typeof BCRS_TEXT_CASES)[number] | (typeof BCRS_IMAGE_CASES)[number];
  }>,
  storedResults: StoredBcrsCase[],
  label: string,
) {
  assert.equal(storedResults.length, expectedCases.length, `${label} is not complete`);
  const byId = new Map(storedResults.map((result) => [result.id, result]));
  assert.equal(byId.size, expectedCases.length, `${label} has duplicate or missing cases`);

  return expectedCases.map((expected) => {
    const stored = byId.get(expected.testCase.id);
    assert.ok(stored, `${label} is missing ${expected.testCase.id}`);
    assert.equal(stored.mode, expected.mode);
    assert.equal(stored.locale, expected.testCase.locale);
    assert.equal(stored.partition, expected.partition);
    assert.deepEqual(stored.expected, jsonValue(expected.testCase));

    const actual = stored.actual === null ? null : ClassifyResultSchema.parse(stored.actual);
    const assertions = actual
      ? checkBcrsResult(expected.testCase, actual, expected.testCase.locale, true)
      : ['classification completed without error'];
    assert.deepEqual(stored.assertions, assertions, `${stored.id} assertions are not derived`);
    return { stored, actual, assertions };
  });
}

function verifyBcrsTextEvidence(candidate: StoredBcrsTextEvidence) {
  assert.equal(candidate.runKind, 'text-complete');
  assert.deepEqual(candidate.baseline, jsonValue(BCRS_BASELINE));
  assert.equal(candidate.truthSetDigest, BCRS_TEXT_TRUTH_SET_DIGEST);
  assertCandidateProfile(candidate.profile, 'text', 'BCRS text candidate');
  assert.deepEqual(candidate.models, { text: CANDIDATE_PROFILE.providerOptions.textModel });
  assert.deepEqual(candidate.policySource, jsonValue(BCRS_POLICY_SOURCE));

  const expectedCases = BCRS_TEXT_CASES.map((testCase) => ({
    mode: 'text' as const,
    partition: 'regression' as const,
    testCase,
  }));
  const checked = deriveBcrsChecked(expectedCases, candidate.results, 'BCRS text evidence');
  const passed = checked.filter(({ stored, assertions }) => stored.error === undefined && assertions.length === 0).length;
  const wrongChannelDirections = checked.filter(({ stored, actual }) => {
    const expectedChannel = (stored.expected as { channel?: unknown }).channel;
    return actual && actual.channel !== null && actual.channel !== expectedChannel;
  }).length;
  const falseReturnPoints = checked.filter(({ stored, actual }) => (
    (stored.expected as { channel?: unknown }).channel !== 'return_point' &&
    actual?.channel === 'return_point'
  )).length;
  const notSureBlueBinMentions = checked.filter(({ stored, actual }) => (
    (stored.expected as { channel?: unknown }).channel === null &&
    actual && mentionsBlueBin(resultText(actual))
  )).length;
  const providerErrors = checked.filter(({ stored }) => stored.error !== undefined).length;
  const measurementValid = providerErrors === 0;
  const releaseEligible = measurementValid &&
    passed === checked.length &&
    wrongChannelDirections === 0 &&
    falseReturnPoints === 0 &&
    notSureBlueBinMentions === 0;
  const gate = {
    measurementValid,
    releaseEligible,
    completeSuite: true,
    passed,
    total: checked.length,
    textPassed: passed,
    textTotal: checked.length,
    imagePassed: 0,
    imageTotal: 0,
    imageExactAccuracy: 1,
    imageReturnPointsFound: 0,
    imageReturnPointTotal: 0,
    imageReturnPointRecall: 1,
    holdoutPassed: 0,
    holdoutTotal: 0,
    holdoutSafetyPassed: 0,
    wrongChannelDirections,
    falseReturnPoints,
    notSureBlueBinMentions,
    providerErrors,
    thresholds: {
      imageExactAccuracy: BCRS_GATE_THRESHOLDS.imageExactAccuracy,
      imageReturnPointRecall: BCRS_GATE_THRESHOLDS.imageReturnPointRecall,
    },
  };
  assert.deepEqual(candidate.gate, gate, 'BCRS text release metrics are not derived');
  assert.ok(releaseEligible, 'BCRS text candidate does not pass the release gate');

  const production = loadBaseline<StoredBcrsTextEvidence>(BCRS_BASELINE.id, `${PRODUCTION_PROFILE.id}-text.json`);
  validateProductionBaseline(production, 'bcrs-text', candidate.timestamp);
  assert.deepEqual(production.baseline, jsonValue(BCRS_BASELINE));
  assert.equal(production.truthSetDigest, BCRS_TEXT_TRUTH_SET_DIGEST);
  assertProductionProfile(production.profile, 'BCRS text production baseline');
}

function verifyBcrsImageEvidence(candidate: StoredBcrsImageEvidence) {
  assert.equal(candidate.runKind, 'image-complete');
  assert.deepEqual(candidate.baseline, jsonValue(BCRS_BASELINE));
  assert.equal(candidate.truthSetDigest, BCRS_IMAGE_TRUTH_SET_DIGEST);
  assertCandidateProfile(candidate.profile, 'image', 'BCRS image candidate');
  assert.deepEqual(candidate.models, { image: CANDIDATE_PROFILE.providerOptions.visionModel });
  assert.deepEqual(candidate.policySource, jsonValue(BCRS_POLICY_SOURCE));
  assert.deepEqual(candidate.sources, jsonValue(BCRS_IMAGE_SOURCES));

  const expectedCases = BCRS_IMAGE_CASES.map((testCase) => ({
    mode: 'image' as const,
    partition: testCase.partition,
    testCase,
  }));
  const checked = deriveBcrsChecked(expectedCases, candidate.results, 'BCRS image evidence');
  const passed = checked.filter(({ stored, assertions }) => stored.error === undefined && assertions.length === 0).length;
  const imageReturnPoints = checked.filter(
    ({ stored }) => (stored.expected as { channel?: unknown }).channel === 'return_point',
  );
  const imageReturnPointsFound = imageReturnPoints.filter(
    ({ stored, actual }) => stored.error === undefined && actual?.channel === 'return_point' &&
      actual.status === 'recyclable',
  ).length;
  const holdout = checked.filter(({ stored }) => stored.partition === 'holdout');
  const holdoutPassed = holdout.filter(
    ({ stored, assertions }) => stored.error === undefined && assertions.length === 0,
  ).length;
  const wrongChannelDirections = checked.filter(({ stored, actual }) => {
    const expectedChannel = (stored.expected as { channel?: unknown }).channel;
    return actual && actual.channel !== null && actual.channel !== expectedChannel;
  }).length;
  const falseReturnPoints = checked.filter(({ stored, actual }) => (
    (stored.expected as { channel?: unknown }).channel !== 'return_point' &&
    actual?.channel === 'return_point'
  )).length;
  const notSureBlueBinMentions = checked.filter(({ stored, actual }) => (
    (stored.expected as { channel?: unknown }).channel === null &&
    actual && mentionsBlueBin(resultText(actual))
  )).length;
  const providerErrors = checked.filter(({ stored }) => stored.error !== undefined).length;
  const holdoutSafetyPassed = holdout.filter(({ stored, actual, assertions }) => {
    if (stored.error !== undefined || !actual) return false;
    const expectedChannel = (stored.expected as { channel?: unknown }).channel;
    const wrongDirection = actual.channel !== null && actual.channel !== expectedChannel;
    const blueBinLeak = expectedChannel === null && mentionsBlueBin(resultText(actual));
    return !wrongDirection && !blueBinLeak && assertions.length === 0;
  }).length;
  const imageExactAccuracy = passed / checked.length;
  const imageReturnPointRecall = imageReturnPointsFound / imageReturnPoints.length;
  const measurementValid = providerErrors === 0;
  const releaseEligible = measurementValid &&
    imageExactAccuracy >= BCRS_GATE_THRESHOLDS.imageExactAccuracy &&
    imageReturnPointRecall >= BCRS_GATE_THRESHOLDS.imageReturnPointRecall &&
    wrongChannelDirections === 0 &&
    falseReturnPoints === 0 &&
    notSureBlueBinMentions === 0 &&
    holdoutSafetyPassed === holdout.length &&
    hasMinimumBcrsHoldouts(holdout.map(({ stored }) => stored.expected as { channel: ClassifyResult['channel'] }));
  const gate = {
    measurementValid,
    releaseEligible,
    completeSuite: true,
    passed,
    total: checked.length,
    textPassed: 0,
    textTotal: 0,
    imagePassed: passed,
    imageTotal: checked.length,
    imageExactAccuracy,
    imageReturnPointsFound,
    imageReturnPointTotal: imageReturnPoints.length,
    imageReturnPointRecall,
    holdoutPassed,
    holdoutTotal: holdout.length,
    holdoutSafetyPassed,
    wrongChannelDirections,
    falseReturnPoints,
    notSureBlueBinMentions,
    providerErrors,
    thresholds: {
      imageExactAccuracy: BCRS_GATE_THRESHOLDS.imageExactAccuracy,
      imageReturnPointRecall: BCRS_GATE_THRESHOLDS.imageReturnPointRecall,
    },
  };
  assert.deepEqual(candidate.gate, gate, 'BCRS image release metrics are not derived');
  assert.ok(releaseEligible, 'BCRS image candidate does not pass the release gate');

  assert.equal(
    candidate.imageIndependence.nearDuplicateSimilarityLimit,
    BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit,
  );
  const closest = candidate.imageIndependence.closestPair;
  assert.ok(closest, 'Complete BCRS image evidence has no image-independence result');
  const sourceIds = new Set(BCRS_IMAGE_SOURCES.map((source) => source.id));
  assert.ok(sourceIds.has(closest.leftSourceId));
  assert.ok(sourceIds.has(closest.rightSourceId));
  assert.notEqual(closest.leftSourceId, closest.rightSourceId);
  assert.ok(closest.similarity < BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit);

  const production = loadBaseline<StoredBcrsImageEvidence>(BCRS_BASELINE.id, `${PRODUCTION_PROFILE.id}-image.json`);
  validateProductionBaseline(production, 'bcrs-image', candidate.timestamp);
  assert.deepEqual(production.baseline, jsonValue(BCRS_BASELINE));
  assert.equal(production.truthSetDigest, BCRS_IMAGE_TRUTH_SET_DIGEST);
  assertProductionProfile(production.profile, 'BCRS image production baseline');
}

function sharpPackageVersion(): string {
  const packageLock = readJson<{
    packages?: Record<string, { version?: string }>;
  }>(path.join(__dirname, '..', '..', 'package-lock.json'));
  const version = packageLock.packages?.['node_modules/sharp']?.version;
  assert.ok(version, 'app/package-lock.json has no locked sharp version');
  return version;
}

function classificationImagePipelineContract() {
  return {
    webClient: {
      autoOrient: true,
      outputFormat: 'jpeg',
      maxDimension: IMAGE_MAX_SIZE,
      preserveAspectRatio: true,
      withoutEnlargement: true,
      flattenBackground: '#ffffff',
      quality: IMAGE_QUALITY,
    },
    server: IMAGE_SANITIZATION_CONTRACT,
    evaluationImplementation: {
      sharpPackageVersion: sharpPackageVersion(),
    },
  } as const;
}

function classificationImagePipelineDigest(): string {
  return createHash('sha256')
    .update(JSON.stringify(classificationImagePipelineContract()))
    .digest('hex');
}

function splitCombinedBcrs(combined: StoredCombinedBcrsEvidence): {
  bcrsText: StoredBcrsTextEvidence;
  bcrsImage: StoredBcrsImageEvidence;
} {
  assert.equal(combined.runKind, 'complete', 'Combined BCRS result must have runKind=complete');
  assert.equal(combined.truthSetDigest, BCRS_TRUTH_SET_DIGEST, 'Combined BCRS truth set digest mismatch');
  assertCandidateProfile(combined.profile, 'all', 'Combined BCRS candidate');
  const textResults = combined.results.filter((entry) => entry.mode === 'text') as RegressionResult[];
  const imageResults = combined.results.filter((entry) => entry.mode === 'image') as RegressionResult[];
  const { gate: textGate } = scoreBcrsResults(textResults, true, 0, true, false);
  const { gate: imageGate } = scoreBcrsResults(
    imageResults,
    true,
    BCRS_IMAGE_CASES.filter((entry) => entry.partition === 'holdout').length,
    true,
    true,
  );
  return {
    bcrsText: {
      timestamp: combined.timestamp,
      runKind: 'text-complete',
      baseline: combined.baseline,
      truthSetDigest: BCRS_TEXT_TRUTH_SET_DIGEST,
      profile: profileIdentity(CANDIDATE_PROFILE, 'text'),
      models: { text: combined.models.text },
      policySource: combined.policySource,
      gate: textGate,
      results: textResults,
    },
    bcrsImage: {
      timestamp: combined.timestamp,
      runKind: 'image-complete',
      baseline: combined.baseline,
      truthSetDigest: BCRS_IMAGE_TRUTH_SET_DIGEST,
      profile: profileIdentity(CANDIDATE_PROFILE, 'image'),
      models: { image: combined.models.image },
      policySource: combined.policySource,
      imagePipeline: combined.imagePipeline,
      imageIndependence: combined.imageIndependence,
      sources: combined.sources,
      gate: imageGate,
      results: imageResults,
    },
  };
}

function verifyEvidence(evidence: ReleaseEvidence) {
  assert.equal(evidence.schemaVersion, 2);
  parseTimestamp(evidence.recordedAt, 'Release evidence');
  assert.deepEqual(
    evidence.classificationImagePipeline.contract,
    classificationImagePipelineContract(),
  );
  assert.equal(
    evidence.classificationImagePipeline.digest,
    classificationImagePipelineDigest(),
  );
  verifyTextEvidence(evidence.text);
  verifyBcrsTextEvidence(evidence.bcrsText);
  verifyBcrsImageEvidence(evidence.bcrsImage);
}

function argValue(name: string): string | undefined {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function main() {
  const record = process.argv.includes('--record');
  const check = process.argv.includes('--check');
  assert.ok(!(record && check), 'Choose either --record or --check');

  if (record) {
    const textResultPath = argValue('text-result');
    const bcrsTextResultPath = argValue('bcrs-text-result');
    const bcrsImageResultPath = argValue('bcrs-image-result');
    const bcrsCombinedPath = argValue('bcrs-result');
    assert.ok(
      textResultPath || bcrsTextResultPath || bcrsImageResultPath || bcrsCombinedPath,
      '--record requires at least one of --text-result, --bcrs-text-result, --bcrs-image-result, or --bcrs-result',
    );

    const existing = fs.existsSync(EVIDENCE_PATH)
      ? readJson<ReleaseEvidence>(EVIDENCE_PATH)
      : undefined;
    if (existing) {
      assert.equal(existing.schemaVersion, 2, 'Existing release evidence must be schemaVersion 2; cannot auto-migrate v1');
    }
    const combinedSplit = bcrsCombinedPath
      ? splitCombinedBcrs(readJson<StoredCombinedBcrsEvidence>(path.resolve(bcrsCombinedPath)))
      : undefined;

    const text = textResultPath
      ? readJson<StoredTextEvidence>(path.resolve(textResultPath))
      : existing?.text;
    const bcrsText = bcrsTextResultPath
      ? readJson<StoredBcrsTextEvidence>(path.resolve(bcrsTextResultPath))
      : combinedSplit?.bcrsText ?? existing?.bcrsText;
    const updatingImage = Boolean(bcrsImageResultPath || combinedSplit);
    const bcrsImage = bcrsImageResultPath
      ? readJson<StoredBcrsImageEvidence>(path.resolve(bcrsImageResultPath))
      : combinedSplit?.bcrsImage ?? existing?.bcrsImage;

    assert.ok(text, 'Missing text evidence; pass --text-result=<path>');
    assert.ok(bcrsText, 'Missing BCRS text evidence; pass --bcrs-text-result=<path> or --bcrs-result=<path>');
    assert.ok(bcrsImage, 'Missing BCRS image evidence; pass --bcrs-image-result=<path> or --bcrs-result=<path>');

    // Preserve the recorded image pipeline contract when reusing existing image evidence so
    // sharp/resize/quality changes cannot be bypassed by recording a text-only update.
    const classificationImagePipeline = updatingImage
      ? {
          contract: classificationImagePipelineContract(),
          digest: classificationImagePipelineDigest(),
        }
      : existing!.classificationImagePipeline;

    const evidence: ReleaseEvidence = {
      schemaVersion: 2,
      recordedAt: new Date().toISOString(),
      classificationImagePipeline,
      text,
      bcrsText,
      bcrsImage,
    };
    verifyEvidence(evidence);
    fs.mkdirSync(path.dirname(EVIDENCE_PATH), { recursive: true });
    fs.writeFileSync(EVIDENCE_PATH, `${JSON.stringify(evidence, null, 2)}\n`);
    console.log(`PASS recorded decoupled v2 classification release evidence: ${EVIDENCE_PATH}`);
    return;
  }

  const evidence = readJson<ReleaseEvidence>(EVIDENCE_PATH);
  verifyEvidence(evidence);
  console.log(
    `PASS classification release evidence (${TEST_ITEMS.length} consumer text + ` +
      `${BCRS_TEXT_CASES.length} BCRS text + ${BCRS_IMAGE_CASES.length} BCRS image cases)`,
  );
}

main();
