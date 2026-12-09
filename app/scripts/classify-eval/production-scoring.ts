import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ClassifyResultSchema } from '@binwhere/core';

import { PRODUCTION_PROFILE } from './baseline-profiles';
import { BCRS_BASELINE, BCRS_IMAGE_CASES, BCRS_IMAGE_SOURCES, BCRS_POLICY_SOURCE, BCRS_TEXT_CASES } from './bcrs-test-cases';
import {
  BCRS_IMAGE_TRUTH_SET_DIGEST,
  BCRS_TEXT_TRUTH_SET_DIGEST,
  BCRS_TRUTH_SET_DIGEST,
  TEXT_GATE_THRESHOLDS,
  TEXT_TRUTH_SET_DIGEST,
  checkBcrsResult,
} from './release-contract';
import { TEST_ITEMS, TEXT_BASELINE } from './test-items';
import { currentManifestCases } from './production-manifest';
import { productionProfileDigest, validateProductionRaw } from './production-validation';
import { evaluateReport, scoreBcrsResults, scoreTextResults, serializeTextReport } from './scoring';
import type { ProductionRawOutput } from './production-types';

/** Truth and application-copy assertions are the same ones used by the candidate. */
export function scoreProductionRaw(raw: ProductionRawOutput) {
  const scope = validateProductionRaw(raw);
  const byId = new Map(raw.results.map((entry) => [entry.id, entry]));
  const common = {
    timestamp: raw.source.endedAt,
    profile: { ...PRODUCTION_PROFILE, digest: productionProfileDigest(raw.source) },
    source: raw.source,
  };
  const sourceMap = new Map(BCRS_IMAGE_SOURCES.map((source) => [source.id, source]));

  let text;
  let bcrsText;
  if (scope === 'text' || scope === 'all') {
    const textManifest = currentManifestCases(undefined, 'text');
    const report = scoreTextResults(TEST_ITEMS.map((item, index) => {
      const entry = byId.get(textManifest[index].id)!;
      const result = ClassifyResultSchema.parse(entry.result);
      return {
        item,
        result,
        durationMs: entry.durationMs,
        channelMatch: result.channel === item.expectedChannel,
        statusMatch: result.status === item.expectedStatus,
      };
    }), false);
    text = {
      ...common,
      baseline: TEXT_BASELINE,
      truthSetDigest: TEXT_TRUTH_SET_DIGEST,
      models: { text: raw.source.models.text },
      thresholds: TEXT_GATE_THRESHOLDS,
      testSetSize: TEST_ITEMS.length,
      gates: [evaluateReport(report, false)],
      reports: [serializeTextReport(report)],
    };

    const bcrsTextResults = BCRS_TEXT_CASES.map((testCase) => {
      const entry = byId.get(testCase.id)!;
      const actual = ClassifyResultSchema.parse(entry.result);
      return {
        id: testCase.id,
        mode: 'text' as const,
        locale: testCase.locale,
        partition: 'regression' as const,
        expected: testCase,
        actual,
        assertions: checkBcrsResult({ ...testCase, expectedItemKind: undefined }, actual, testCase.locale, true),
        durationMs: entry.durationMs,
        sourcePageUrl: undefined,
      };
    });
    const { gate: bcrsTextGate } = scoreBcrsResults(bcrsTextResults, true, 0, true, false);
    bcrsText = {
      ...common,
      runKind: 'text-complete',
      baseline: BCRS_BASELINE,
      truthSetDigest: BCRS_TEXT_TRUTH_SET_DIGEST,
      models: { text: raw.source.models.text },
      policySource: BCRS_POLICY_SOURCE,
      gate: bcrsTextGate,
      results: bcrsTextResults,
    };
  }

  let bcrsImage;
  if (scope === 'image' || scope === 'all') {
    const bcrsImageResults = BCRS_IMAGE_CASES.map((testCase) => {
      const entry = byId.get(testCase.id)!;
      const actual = ClassifyResultSchema.parse(entry.result);
      return {
        id: testCase.id,
        mode: 'image' as const,
        locale: testCase.locale,
        partition: testCase.partition,
        expected: testCase,
        actual,
        assertions: checkBcrsResult({ ...testCase, expectedItemKind: undefined }, actual, testCase.locale, true),
        durationMs: entry.durationMs,
        sourcePageUrl: sourceMap.get(testCase.sourceId)?.sourcePageUrl,
      };
    });
    const { gate: bcrsImageGate } = scoreBcrsResults(
      bcrsImageResults,
      true,
      BCRS_IMAGE_CASES.filter((entry) => entry.partition === 'holdout').length,
    );
    bcrsImage = {
      ...common,
      runKind: 'image-complete',
      baseline: BCRS_BASELINE,
      truthSetDigest: BCRS_IMAGE_TRUTH_SET_DIGEST,
      models: { image: raw.source.models.image },
      policySource: BCRS_POLICY_SOURCE,
      imagePipeline: `web <=${raw.source.imagePipeline.maxSize}px JPEG quality ${Math.round(raw.source.imagePipeline.quality * 100)}, then production server sanitiser`,
      imageIndependence: raw.source.imageIndependence,
      sources: BCRS_IMAGE_SOURCES,
      gate: bcrsImageGate,
      results: bcrsImageResults,
    };
  }

  let bcrs;
  if (scope === 'all' && bcrsText && bcrsImage) {
    const combinedResults = [...bcrsText.results, ...bcrsImage.results];
    const { gate } = scoreBcrsResults(
      combinedResults,
      true,
      BCRS_IMAGE_CASES.filter((entry) => entry.partition === 'holdout').length,
    );
    bcrs = {
      ...common,
      runKind: 'complete',
      baseline: BCRS_BASELINE,
      truthSetDigest: BCRS_TRUTH_SET_DIGEST,
      models: raw.source.models,
      policySource: BCRS_POLICY_SOURCE,
      imagePipeline: bcrsImage.imagePipeline,
      imageIndependence: raw.source.imageIndependence,
      sources: BCRS_IMAGE_SOURCES,
      gate,
      results: combinedResults,
    };
  }

  return { scope, text, bcrsText, bcrsImage, bcrs };
}

export function writeProductionBaselines(raw: ProductionRawOutput, directory = join(__dirname, 'baselines')) {
  // Validate and score before creating anything: a dry run can never leave baseline files.
  const scored = scoreProductionRaw(raw);
  const written: string[] = [];
  const write = (baselineId: string, fileName: string, payload: unknown) => {
    const outputDirectory = join(directory, baselineId);
    mkdirSync(outputDirectory, { recursive: true });
    const output = join(outputDirectory, fileName);
    writeFileSync(output, JSON.stringify(payload, null, 2));
    written.push(output);
  };
  if (scored.text) write(scored.text.baseline.id, `${PRODUCTION_PROFILE.id}.json`, scored.text);
  if (scored.bcrsText) write(scored.bcrsText.baseline.id, `${PRODUCTION_PROFILE.id}-text.json`, scored.bcrsText);
  if (scored.bcrsImage) write(scored.bcrsImage.baseline.id, `${PRODUCTION_PROFILE.id}-image.json`, scored.bcrsImage);
  return written;
}
