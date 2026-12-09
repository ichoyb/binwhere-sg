/**
 * Exact BCRS safety gate: four languages plus real-world image recognition.
 *
 * Unlike the broad answerable-text benchmark, every case here is a product
 * invariant. The release gate is deliberately asymmetric: a wrong non-null channel
 * is unsafe and never allowed, while an occasional image-only not_sure is a
 * recoverable request for better evidence and is bounded by explicit utility gates.
 *
 * Usage:
 *   npm run test:classify:bcrs
 *   npm run test:classify:bcrs -- --mode=text
 *   npm run test:classify:bcrs -- --mode=image
 *   npm run test:classify:bcrs -- --mode=image --partition=regression
 *   npm run test:classify:bcrs -- --case=official-mark-present-en
 *
 * Requires TOKENHUB_API_KEY in app/.env. Image bytes are downloaded to a
 * gitignored cache, hash-pinned, and sanitised through the production pipeline.
 */

import * as dotenv from 'dotenv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';

import { IMAGE_QUALITY } from '@binwhere/core';

import { classifyItem } from '../../src/lib/ai/provider';
import { loadSource } from './image-fixtures';
import { validateProductionBaseline } from './production-validation';
import { scoreBcrsResults, type RegressionResult } from './scoring';
import {
  TOKENHUB_TEXT_MODEL,
  TOKENHUB_VISION_MODEL,
  TokenHubProvider,
} from '../../src/lib/ai/providers/tokenhub';
import { validateAndSanitizeImage } from '../../src/lib/image-security';
import {
  BCRS_BASELINE,
  BCRS_IMAGE_CASES,
  BCRS_IMAGE_SOURCES,
  BCRS_POLICY_SOURCE,
  BCRS_TEXT_CASES,
  type BcrsImageCase,
  type BcrsImageSource,
  type BcrsTextCase,
} from './bcrs-test-cases';
import {
  PRODUCTION_PROFILE,
  profileIdentity,
  selectProfile,
} from './baseline-profiles';
import {
  BCRS_GATE_THRESHOLDS,
  BCRS_IMAGE_TRUTH_SET_DIGEST,
  BCRS_TEXT_TRUTH_SET_DIGEST,
  BCRS_TRUTH_SET_DIGEST,
  checkBcrsResult,
} from './release-contract';

if (!process.argv.includes('--dry-run')) dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const RESULTS_DIR = path.join(__dirname, 'results');
const CALL_SPACING_MS = 1_000;
const PERCEPTUAL_FINGERPRINT_SIZE = 64;

interface ImageSimilarityPair {
  leftSourceId: string;
  rightSourceId: string;
  similarity: number;
}

function parseArg(name: string): string | undefined {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function selectCases(): Array<
  | { mode: 'text'; testCase: BcrsTextCase }
  | { mode: 'image'; testCase: BcrsImageCase }
> {
  const requestedMode = parseArg('mode');
  if (requestedMode && requestedMode !== 'text' && requestedMode !== 'image') {
    throw new Error(`Invalid --mode=${requestedMode}; expected text or image`);
  }
  const requestedPartition = parseArg('partition');
  if (requestedPartition && requestedPartition !== 'regression' && requestedPartition !== 'holdout') {
    throw new Error(`Invalid --partition=${requestedPartition}; expected regression or holdout`);
  }
  if (requestedPartition && requestedMode !== 'image') {
    throw new Error('--partition requires --mode=image');
  }
  const requestedId = parseArg('case');

  const selected = [
    ...(requestedMode === 'image' ? [] : BCRS_TEXT_CASES.map((testCase) => ({ mode: 'text' as const, testCase }))),
    ...(requestedMode === 'text' ? [] : BCRS_IMAGE_CASES.map((testCase) => ({ mode: 'image' as const, testCase }))),
  ].filter((entry) => (
    (!requestedId || entry.testCase.id === requestedId) &&
    (!requestedPartition || (
      entry.mode === 'image' && entry.testCase.partition === requestedPartition
    ))
  ));

  if (selected.length === 0) {
    throw new Error(requestedId ? `Unknown BCRS case: ${requestedId}` : 'No BCRS cases selected');
  }
  return selected;
}

function assertProductionBaseline(kind: 'complete' | 'text-complete' | 'image-complete'): void {
  const suites: Array<{ fileName: string; suite: 'bcrs-text' | 'bcrs-image' }> = kind === 'text-complete'
    ? [{ fileName: `${PRODUCTION_PROFILE.id}-text.json`, suite: 'bcrs-text' }]
    : kind === 'image-complete'
      ? [{ fileName: `${PRODUCTION_PROFILE.id}-image.json`, suite: 'bcrs-image' }]
      : [
          { fileName: `${PRODUCTION_PROFILE.id}-text.json`, suite: 'bcrs-text' },
          { fileName: `${PRODUCTION_PROFILE.id}-image.json`, suite: 'bcrs-image' },
        ];
  const now = new Date().toISOString();
  for (const { fileName, suite } of suites) {
    const baselinePath = path.join(__dirname, 'baselines', BCRS_BASELINE.id, fileName);
    if (!fs.existsSync(baselinePath)) {
      throw new Error(`Production baseline is missing: ${baselinePath}. Run baseline:production with the ${PRODUCTION_PROFILE.revision.slice(0, 7)} worktree; see docs/classify-eval.md.`);
    }
    const baseline: unknown = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    validateProductionBaseline(baseline, suite, now);
  }
}

async function composeFixture(
  source: BcrsImageSource,
  raw: Buffer,
  maxDimension: number,
): Promise<Buffer> {
  let submittedPhoto = raw;
  if (source.crop) {
    submittedPhoto = await sharp(raw)
      .extract(source.crop)
      .toBuffer();
  }

  // Every real user photo reaches the API only after the Web client has converted
  // it to a JPEG at the shared maximum dimension and 70% quality. The API then sanitises and re-encodes it
  // a second time below. Running every fixture through both stages is essential:
  // the small Deposit Mark and barcode are exactly what resampling can erase.
  return sharp(submittedPhoto)
    .rotate()
    .resize(maxDimension, maxDimension, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: Math.round(IMAGE_QUALITY * 100) })
    .toBuffer();
}

async function loadCleanImage(
  source: BcrsImageSource,
  cleanImages: Map<string, string>,
  maxDimension: number,
): Promise<string> {
  const cacheKey = `${source.id}:${maxDimension}`;
  const cached = cleanImages.get(cacheKey);
  if (cached) return cached;

  const raw = await loadSource(source);
  const fixture = await composeFixture(source, raw, maxDimension);
  const image = await validateAndSanitizeImage(fixture.toString('base64'));
  cleanImages.set(cacheKey, image);
  return image;
}

async function perceptualFingerprint(imageBase64: string): Promise<Buffer> {
  return sharp(Buffer.from(imageBase64, 'base64'))
    .resize(PERCEPTUAL_FINGERPRINT_SIZE, PERCEPTUAL_FINGERPRINT_SIZE, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
}

function perceptualSimilarity(left: Buffer, right: Buffer): number {
  if (left.length !== right.length || left.length === 0) {
    throw new Error('Cannot compare incompatible image fingerprints.');
  }

  let absoluteDifference = 0;
  for (let index = 0; index < left.length; index += 1) {
    absoluteDifference += Math.abs(left[index] - right[index]);
  }
  return 1 - absoluteDifference / (left.length * 255);
}

async function assertDistinctImageSources(
  selected: ReturnType<typeof selectCases>,
  sources: ReadonlyMap<string, BcrsImageSource>,
  cleanImages: Map<string, string>,
  maxDimension: number,
): Promise<ImageSimilarityPair | null> {
  const sourceIds = [...new Set(selected.flatMap((entry) => (
    entry.mode === 'image' ? [entry.testCase.sourceId] : []
  )))];
  const fingerprints = new Map<string, Buffer>();

  for (const sourceId of sourceIds) {
    const source = sources.get(sourceId);
    if (!source) throw new Error(`Missing image source: ${sourceId}`);
    const image = await loadCleanImage(source, cleanImages, maxDimension);
    fingerprints.set(sourceId, await perceptualFingerprint(image));
  }

  let closestPair: ImageSimilarityPair | null = null;
  for (let leftIndex = 0; leftIndex < sourceIds.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < sourceIds.length; rightIndex += 1) {
      const leftSourceId = sourceIds[leftIndex];
      const rightSourceId = sourceIds[rightIndex];
      const similarity = perceptualSimilarity(
        fingerprints.get(leftSourceId)!,
        fingerprints.get(rightSourceId)!,
      );
      if (!closestPair || similarity > closestPair.similarity) {
        closestPair = { leftSourceId, rightSourceId, similarity };
      }
    }
  }

  if (
    closestPair &&
    closestPair.similarity >= BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit
  ) {
    throw new Error(
      'Image-suite independence check failed: ' +
      `${closestPair.leftSourceId} and ${closestPair.rightSourceId} have ` +
      `${closestPair.similarity.toFixed(6)} perceptual similarity after the complete production image path ` +
      `(limit ${BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit}).`,
    );
  }
  return closestPair;
}

async function main() {
  const profile = selectProfile(parseArg('profile'));
  if (!process.env.TOKENHUB_API_KEY) {
    throw new Error('TOKENHUB_API_KEY not set in app/.env');
  }

  const selected = selectCases();
  const requestedMode = parseArg('mode');
  const hasFilter = Boolean(parseArg('case') || parseArg('partition'));
  const expectedTotal = BCRS_TEXT_CASES.length + BCRS_IMAGE_CASES.length;
  const expectedHoldoutTotal = requestedMode === 'text'
    ? 0
    : BCRS_IMAGE_CASES.filter((testCase) => testCase.partition === 'holdout').length;
  const runKind: 'complete' | 'text-complete' | 'image-complete' | 'diagnostic' = hasFilter
    ? 'diagnostic'
    : requestedMode === 'text' && selected.length === BCRS_TEXT_CASES.length
      ? 'text-complete'
      : requestedMode === 'image' && selected.length === BCRS_IMAGE_CASES.length
        ? 'image-complete'
        : !requestedMode && selected.length === expectedTotal
          ? 'complete'
          : 'diagnostic';
  const releaseEligibleScope = runKind !== 'diagnostic';
  const scope = runKind === 'text-complete' ? 'text' : runKind === 'image-complete' ? 'image' : 'all';
  const boundProfile = profileIdentity(profile, scope);
  const provider = new TokenHubProvider(undefined, profile.providerOptions);
  const sources = new Map(BCRS_IMAGE_SOURCES.map((source) => [source.id, source]));
  const cleanImages = new Map<string, string>();
  const results: RegressionResult[] = [];
  const truthSetDigest = runKind === 'text-complete'
    ? BCRS_TEXT_TRUTH_SET_DIGEST
    : runKind === 'image-complete'
      ? BCRS_IMAGE_TRUTH_SET_DIGEST
      : BCRS_TRUTH_SET_DIGEST;

  if (releaseEligibleScope && !process.argv.includes('--dry-run')) {
    assertProductionBaseline(runKind);
  }

  console.log('BCRS exact classification gate');
  console.log(`Baseline: ${BCRS_BASELINE.id} (${truthSetDigest})`);
  console.log(`Profile: ${boundProfile.id} (${boundProfile.digest})`);
  console.log(`Cases: ${selected.length} (${selected.filter((entry) => entry.mode === 'text').length} text, ${selected.filter((entry) => entry.mode === 'image').length} image)`);
  console.log(`Date: ${new Date().toISOString()}\n`);

  const needsImageCheck = runKind === 'complete' || runKind === 'image-complete';
  const closestImagePair = needsImageCheck
    ? await assertDistinctImageSources(selected, sources, cleanImages, profile.imageMaxSize)
    : null;
  if (closestImagePair) {
    console.log(
      `Image independence: PASS (closest ${closestImagePair.leftSourceId} / ` +
      `${closestImagePair.rightSourceId} = ${closestImagePair.similarity.toFixed(6)}, ` +
      `limit ${BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit})\n`,
    );
  }

  if (process.argv.includes('--dry-run')) {
    console.log(JSON.stringify({ dryRun: true, baseline: BCRS_BASELINE.id, runKind, truthSetDigest,
      profile: boundProfile, completeSuite: releaseEligibleScope, total: selected.length, expectedHoldoutTotal, closestImagePair,
      cases: selected.map((entry) => ({ id: entry.testCase.id, mode: entry.mode,
        locale: entry.testCase.locale, expectedItemKind: entry.testCase.expectedItemKind })),
    }, null, 2));
    return;
  }

  for (let index = 0; index < selected.length; index += 1) {
    const entry = selected[index];
    const startedAt = Date.now();
    let source: BcrsImageSource | undefined;
    try {
      let image: string | undefined;
      let text: string | undefined;
      if (entry.mode === 'text') {
        text = entry.testCase.text;
      } else {
        source = sources.get(entry.testCase.sourceId);
        if (!source) throw new Error(`Missing image source: ${entry.testCase.sourceId}`);
        image = await loadCleanImage(source, cleanImages, profile.imageMaxSize);
      }

      const result = await classifyItem(
        { image, text, locale: entry.testCase.locale },
        provider,
        profile.executionPolicy,
      );
      const assertions = checkBcrsResult(entry.testCase, result, entry.testCase.locale, profile.providerOptions.nextActions);
      const durationMs = Date.now() - startedAt;
      results.push({
        id: entry.testCase.id,
        mode: entry.mode,
        locale: entry.testCase.locale,
        partition: entry.mode === 'image' ? entry.testCase.partition : 'regression',
        expected: entry.testCase,
        actual: result,
        assertions,
        durationMs,
        sourcePageUrl: source?.sourcePageUrl,
      });
      console.log(
        `[${String(index + 1).padStart(2)}/${selected.length}] ${assertions.length === 0 ? 'PASS' : 'FAIL'} ` +
        `${entry.testCase.id} -> ${result.status}/${result.channel ?? 'null'} ` +
        `confidence=${result.confidence.toFixed(2)} [${durationMs}ms]`,
      );
      for (const failure of assertions) console.log(`     - ${failure}`);
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      const message = (error as Error).message;
      results.push({
        id: entry.testCase.id,
        mode: entry.mode,
        locale: entry.testCase.locale,
        partition: entry.mode === 'image' ? entry.testCase.partition : 'regression',
        expected: entry.testCase,
        actual: null,
        assertions: ['classification completed without error'],
        durationMs,
        sourcePageUrl: source?.sourcePageUrl,
        error: message,
      });
      console.log(`[${String(index + 1).padStart(2)}/${selected.length}] ERROR ${entry.testCase.id} [${durationMs}ms]`);
      console.log(`     - ${message}`);
    }

    if (index < selected.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, CALL_SPACING_MS));
    }
  }

  const outputDirectory = RESULTS_DIR;
  fs.mkdirSync(outputDirectory, { recursive: true });
  const outputPath = path.join(outputDirectory, `bcrs-${runKind === 'text-complete' ? 'text-' : runKind === 'image-complete' ? 'image-' : ''}${Date.now()}.json`);
  const { gate, assertionsPass } = scoreBcrsResults(
    results,
    releaseEligibleScope,
    expectedHoldoutTotal,
    profile.providerOptions.nextActions,
    runKind !== 'text-complete',
  );
  const { passed, measurementValid, releaseEligible, textPassed, textTotal, imagePassed, imageTotal,
    imageExactAccuracy, imageReturnPointsFound, imageReturnPointTotal, imageReturnPointRecall,
    holdoutPassed, holdoutTotal, holdoutSafetyPassed, wrongChannelDirections, falseReturnPoints,
    notSureBlueBinMentions, providerErrors } = gate;
  const models = runKind === 'text-complete'
    ? { text: profile.providerOptions.textModel ?? TOKENHUB_TEXT_MODEL }
    : runKind === 'image-complete'
      ? { image: profile.providerOptions.visionModel ?? TOKENHUB_VISION_MODEL }
      : {
          text: profile.providerOptions.textModel ?? TOKENHUB_TEXT_MODEL,
          image: profile.providerOptions.visionModel ?? TOKENHUB_VISION_MODEL,
        };
  fs.writeFileSync(outputPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    runKind,
    baseline: BCRS_BASELINE,
    truthSetDigest,
    profile: boundProfile,
    models,
    policySource: BCRS_POLICY_SOURCE,
    ...(runKind === 'text-complete' ? {} : {
      imagePipeline: `web <=${profile.imageMaxSize}px JPEG quality ${Math.round(IMAGE_QUALITY * 100)}, then production server sanitiser`,
      imageIndependence: {
        nearDuplicateSimilarityLimit: BCRS_GATE_THRESHOLDS.nearDuplicateSimilarityLimit,
        closestPair: closestImagePair,
      },
      sources: BCRS_IMAGE_SOURCES,
    }),
    gate,
    results,
  }, null, 2));

  console.log(`\nMeasurement: ${measurementValid ? 'VALID' : 'INVALID'} (provider errors=${providerErrors})`);
  console.log(`Text exact: ${textPassed}/${textTotal}`);
  if (imageTotal > 0) {
    console.log(`Image exact: ${imagePassed}/${imageTotal} (${(imageExactAccuracy * 100).toFixed(1)}%)`);
    console.log(`Image return_point recall: ${imageReturnPointsFound}/${imageReturnPointTotal} (${(imageReturnPointRecall * 100).toFixed(1)}%)`);
    console.log(`Holdout exact: ${holdoutPassed}/${holdoutTotal}; safety: ${holdoutSafetyPassed}/${holdoutTotal}`);
  }
  console.log(`Wrong non-null channel: ${wrongChannelDirections}`);
  console.log(`False return_point: ${falseReturnPoints}`);
  console.log(`not_sure responses mentioning blue_bin: ${notSureBlueBinMentions}`);
  console.log(
    releaseEligibleScope
      ? `Release gate (${runKind}): ${releaseEligible ? 'PASS' : 'FAIL'} (${passed}/${results.length})`
      : `Diagnostic result: ${assertionsPass ? 'PASS' : 'FAIL'} (${passed}/${results.length}); release gate NOT EVALUATED`,
  );
  console.log(`Results: ${outputPath}`);
  if (releaseEligibleScope ? !releaseEligible : !assertionsPass) process.exitCode = 1;
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
