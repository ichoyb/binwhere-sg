import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ChannelTypeSchema, ClassifyResultSchema, ClassifyStatusSchema } from '@binwhere/core';

import { DEFAULT_EXECUTION_POLICY } from '../../src/lib/ai/provider';
import { PRODUCTION_PROFILE, PRODUCTION_REVISION } from './baseline-profiles';
import { BCRS_IMAGE_CASES, BCRS_TEXT_CASES } from './bcrs-test-cases';
import {
  BCRS_GATE_THRESHOLDS,
  BCRS_IMAGE_TRUTH_SET_DIGEST,
  BCRS_TEXT_TRUTH_SET_DIGEST,
  BCRS_TRUTH_SET_DIGEST,
  TEXT_TRUTH_SET_DIGEST,
} from './release-contract';
import { TEST_ITEMS } from './test-items';
import {
  CURRENT_IMAGE_MANIFEST_DIGEST,
  CURRENT_MANIFEST_DIGEST,
  CURRENT_TEXT_MANIFEST_DIGEST,
  currentManifestCases,
} from './production-manifest';
import {
  PRODUCTION_DEPENDENCIES, PRODUCTION_LOCKFILES, PRODUCTION_MODELS, PRODUCTION_MODULE_PATHS, PRODUCTION_NODE_VERSION,
} from './production-contract';
import type { ProductionRawOutput, ProductionScope, ProductionSource } from './production-types';

const MAX_PAIR_AGE_MS = 24 * 60 * 60 * 1000;

export function inferProductionScope(manifestDigestValue: string): ProductionScope {
  if (manifestDigestValue === CURRENT_MANIFEST_DIGEST) return 'all';
  if (manifestDigestValue === CURRENT_TEXT_MANIFEST_DIGEST) return 'text';
  if (manifestDigestValue === CURRENT_IMAGE_MANIFEST_DIGEST) return 'image';
  throw new Error('Production manifest digest mismatch');
}

/** CI uses committed constants and portable truth only: no git objects, worktree or cache. */
export function validateProductionSource(
  source: ProductionSource,
  allowDryRun = false,
  requiredScope: ProductionScope = 'all',
): ProductionScope {
  assert.ok(source, 'Production source record is missing');
  assert.equal(source.preflight.revision, PRODUCTION_REVISION, 'Production revision mismatch');
  assert.deepEqual(source.preflight.trackedChanges, [], 'Production tracked changes mismatch');
  assert.deepEqual(source.preflight.lockfiles, PRODUCTION_LOCKFILES, 'Production lockfile SHA-256 mismatch');
  assert.deepEqual(source.preflight.checks,
    { head: true, trackedChanges: true, lockfiles: true }, 'Runtime preflight did not pass');
  const actualScope = inferProductionScope(source.manifestDigest);
  if (requiredScope === 'all') {
    assert.equal(actualScope, 'all', 'Production manifest digest mismatch');
  } else if (requiredScope === 'text') {
    assert.ok(actualScope === 'text' || actualScope === 'all', 'Production manifest does not cover text cases');
  } else {
    assert.ok(actualScope === 'image' || actualScope === 'all', 'Production manifest does not cover image cases');
  }
  assert.deepEqual(source.dependencies, PRODUCTION_DEPENDENCIES, 'Production dependency versions mismatch');
  assert.deepEqual(source.models, PRODUCTION_MODELS, 'Production classifier models mismatch');
  assert.deepEqual(source.modulePaths, PRODUCTION_MODULE_PATHS, 'Production module paths mismatch');
  assert.equal(source.nodeVersion, PRODUCTION_NODE_VERSION, 'Production Node version mismatch');
  assert.equal(source.policyFieldsMatch, true, 'Production execution policy fields mismatch');
  assert.deepEqual(source.executionPolicy, DEFAULT_EXECUTION_POLICY, 'Production execution policy differs from current candidate');
  assert.equal(typeof source.dryRun, 'boolean', 'Production dry-run flag is missing');
  if (!allowDryRun) assert.equal(source.dryRun, false, 'Dry-run cannot supply a production baseline');
  const start = Date.parse(source.startedAt);
  const end = Date.parse(source.endedAt);
  assert.ok(Number.isFinite(start) && Number.isFinite(end) && end >= start, 'Invalid production start/end time');
  assert.deepEqual(source.imagePipeline, { maxSize: 2048, quality: 0.7 }, 'Production image pipeline mismatch');
  if (actualScope === 'text') {
    assert.deepEqual(source.preparedImages, [], 'Text-only production run must not record prepared images');
    assert.equal(source.imageIndependence.closestPair, null, 'Text-only production run must not record image independence pairs');
  } else {
    const expectedSources = [...new Set(currentManifestCases(undefined, actualScope).flatMap((entry) => entry.image ? [entry.image.sourceId] : []))].sort();
    assert.deepEqual(source.preparedImages.map((entry) => entry.sourceId).sort(), expectedSources,
      'Production image preprocessing is incomplete');
    for (const image of source.preparedImages) assert.match(image.sha256, /^[a-f0-9]{64}$/);
    assert.equal(source.imageIndependence.nearDuplicateSimilarityLimit,
      BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit, 'Production image similarity limit mismatch');
    const pair = source.imageIndependence.closestPair;
    assert.ok(pair && expectedSources.includes(pair.leftSourceId) && expectedSources.includes(pair.rightSourceId)
      && pair.leftSourceId !== pair.rightSourceId && Number.isFinite(pair.similarity)
      && pair.similarity >= 0 && pair.similarity < BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit,
    'Production images failed independence check');
  }
  return actualScope;
}

export function productionProfileDigest(source: ProductionSource): string {
  return createHash('sha256').update(JSON.stringify({
    revision: source.preflight.revision, lockfiles: source.preflight.lockfiles,
    dependencies: source.dependencies, models: source.models, modules: source.modulePaths,
    manifest: source.manifestDigest, policy: source.executionPolicy,
  })).digest('hex');
}

function assertCaseIds(actual: readonly string[], expected: readonly string[], label: string) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), `${label} cases are incomplete or duplicated`);
}

export function validateProductionRaw(
  raw: ProductionRawOutput,
  allowDryRun = false,
  requiredScope?: ProductionScope,
): ProductionScope {
  assert.equal(raw.schemaVersion, 1, 'Unsupported production raw output');
  assert.equal(raw.fatalError, undefined, 'Production subprocess failed');
  const scope = validateProductionSource(raw.source, allowDryRun, requiredScope ?? inferProductionScope(raw.source.manifestDigest));
  assertCaseIds(raw.results.map((entry) => entry.id), currentManifestCases(undefined, scope).map((entry) => entry.id), 'Raw production');
  for (const entry of raw.results) {
    assert.equal(entry.error, undefined, `Production case has an error: ${entry.id}`);
    assert.ok(Number.isFinite(entry.durationMs) && entry.durationMs >= 0, `Invalid duration: ${entry.id}`);
    if (raw.source.dryRun) assert.equal(entry.result, null, 'Dry-run contains a model result');
    else ClassifyResultSchema.parse(entry.result);
  }
  return scope;
}

interface BaselineView {
  timestamp: string;
  truthSetDigest: string;
  profile: { id: string; revision: string; digest: string };
  source: ProductionSource;
  testSetSize: number;
  reports: Array<{ totalItems: number; errors: number; results: Array<{
    text: string; error?: string; actual: unknown;
  }> }>;
  gates: Array<{ measurementValid: boolean }>;
  runKind: string;
  gate: { measurementValid: boolean; completeSuite: boolean; total: number; providerErrors: number; holdoutTotal: number };
  results: Array<{ id: string; error?: string; actual: unknown }>;
}

export type ProductionBaselineSuite = 'text' | 'bcrs-text' | 'bcrs-image' | 'bcrs';

/** Shared by candidate preflights and the offline release evidence checker. */
export function validateProductionBaseline(
  value: unknown,
  suite: ProductionBaselineSuite,
  candidateTimestamp: string,
): void {
  assert.ok(value && typeof value === 'object', 'Production baseline is missing');
  const baseline = value as BaselineView;
  const requiredScope: ProductionScope = suite === 'text' || suite === 'bcrs-text'
    ? 'text'
    : suite === 'bcrs-image'
      ? 'image'
      : 'all';
  validateProductionSource(baseline.source, false, requiredScope);
  assert.deepEqual(baseline.profile, { ...PRODUCTION_PROFILE, digest: productionProfileDigest(baseline.source) },
    'Production profile identity mismatch');
  assert.equal(baseline.timestamp, baseline.source.endedAt, 'Production timestamp must be subprocess end time');
  const delta = Date.parse(candidateTimestamp) - Date.parse(baseline.timestamp);
  assert.ok(Number.isFinite(delta) && delta >= 0 && delta <= MAX_PAIR_AGE_MS,
    'Production and candidate must be within 24 hours, with production first');

  if (suite === 'text') {
    assert.equal(baseline.truthSetDigest, TEXT_TRUTH_SET_DIGEST, 'Production truth set mismatch');
    assert.equal(baseline.reports.length, 1, 'Production text report is incomplete');
    const report = baseline.reports[0];
    assert.equal(baseline.testSetSize, TEST_ITEMS.length);
    assert.equal(report.totalItems, TEST_ITEMS.length);
    assertCaseIds(report.results.map((entry) => entry.text), TEST_ITEMS.map((entry) => entry.text), 'Production text');
    assert.equal(report.errors, 0, 'Production text has errors');
    assert.deepEqual(baseline.gates.map((gate) => gate.measurementValid), [true]);
    assert.ok(report.results.every((entry) => entry.error === undefined && entry.actual !== null), 'Production text has case errors');
    for (const entry of report.results) {
      assert.ok(entry.actual && typeof entry.actual === 'object', 'Production text has no actual result');
      const actual = entry.actual as { channel: unknown; status: unknown; confidence: number };
      ChannelTypeSchema.nullable().parse(actual.channel);
      ClassifyStatusSchema.parse(actual.status);
      assert.ok(Number.isFinite(actual.confidence) && actual.confidence >= 0 && actual.confidence <= 1,
        'Production text confidence is invalid');
    }
    return;
  }

  if (suite === 'bcrs-text') {
    assert.equal(baseline.truthSetDigest, BCRS_TEXT_TRUTH_SET_DIGEST, 'Production BCRS text truth set mismatch');
    const expected = BCRS_TEXT_CASES.map((entry) => entry.id);
    assertCaseIds(baseline.results.map((entry) => entry.id), expected, 'Production BCRS text');
    assert.equal(baseline.runKind, 'text-complete');
    assert.equal(baseline.gate.measurementValid, true);
    assert.equal(baseline.gate.total, expected.length);
    assert.equal(baseline.gate.providerErrors, 0, 'Production BCRS text has errors');
    assert.ok(baseline.results.every((entry) => entry.error === undefined && entry.actual !== null), 'Production BCRS text has case errors');
    for (const entry of baseline.results) ClassifyResultSchema.parse(entry.actual);
    return;
  }

  if (suite === 'bcrs-image') {
    assert.equal(baseline.truthSetDigest, BCRS_IMAGE_TRUTH_SET_DIGEST, 'Production BCRS image truth set mismatch');
    const expected = BCRS_IMAGE_CASES.map((entry) => entry.id);
    assertCaseIds(baseline.results.map((entry) => entry.id), expected, 'Production BCRS image');
    assert.equal(baseline.runKind, 'image-complete');
    assert.equal(baseline.gate.measurementValid, true);
    assert.equal(baseline.gate.total, expected.length);
    assert.equal(baseline.gate.holdoutTotal, BCRS_IMAGE_CASES.filter((entry) => entry.partition === 'holdout').length);
    assert.equal(baseline.gate.providerErrors, 0, 'Production BCRS image has errors');
    assert.ok(baseline.results.every((entry) => entry.error === undefined && entry.actual !== null), 'Production BCRS image has case errors');
    for (const entry of baseline.results) ClassifyResultSchema.parse(entry.actual);
    return;
  }

  assert.equal(baseline.truthSetDigest, BCRS_TRUTH_SET_DIGEST, 'Production truth set mismatch');
  const expected = [...BCRS_TEXT_CASES, ...BCRS_IMAGE_CASES].map((entry) => entry.id);
  assertCaseIds(baseline.results.map((entry) => entry.id), expected, 'Production BCRS');
  assert.equal(baseline.runKind, 'complete');
  assert.equal(baseline.gate.completeSuite, true);
  assert.equal(baseline.gate.measurementValid, true);
  assert.equal(baseline.gate.total, expected.length);
  assert.equal(baseline.gate.holdoutTotal, BCRS_IMAGE_CASES.filter((entry) => entry.partition === 'holdout').length);
  assert.equal(baseline.gate.providerErrors, 0, 'Production BCRS has errors');
  assert.ok(baseline.results.every((entry) => entry.error === undefined && entry.actual !== null), 'Production BCRS has case errors');
  for (const entry of baseline.results) ClassifyResultSchema.parse(entry.actual);
}
