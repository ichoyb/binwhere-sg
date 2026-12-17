import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CHANNEL_STATUS,
  ChannelTypeSchema,
  ItemKindSchema,
  isDonationItemKind,
  isEwasteItemKind,
} from '@binwhere/core';
import {
  ALL_TEXT_BENCHMARK_CASES,
  BENCHMARK_DATASET_DIGESTS,
  BENCHMARK_SUITE_COUNTS,
  BENCHMARK_VERSION,
  selectTextSuite,
} from './dataset';
import { SG_LOCAL_TRAP_CASES } from './local-sg-pack';
import { evaluateBenchmarkCase, summarizeBenchmarkOutcomes } from './scoring';
import { buildBenchmarkSnapshot } from './build-snapshot';

function testDatasetIntegrity() {
  assert.equal(BENCHMARK_VERSION, 'SG-RecycleBench-v1');
  assert.equal(SG_LOCAL_TRAP_CASES.length, 30, 'Expected 30 SG local trap cases');
  assert.equal(
    BENCHMARK_SUITE_COUNTS.allText,
    BENCHMARK_SUITE_COUNTS.consumerText + BENCHMARK_SUITE_COUNTS.bcrsText + BENCHMARK_SUITE_COUNTS.sgLocal,
  );
  assert.equal(selectTextSuite('all-text').length, ALL_TEXT_BENCHMARK_CASES.length);

  const ids = new Set<string>();
  const localTexts = new Set<string>();
  for (const item of ALL_TEXT_BENCHMARK_CASES) {
    assert.equal(ids.has(item.id), false, `Duplicate benchmark case id: ${item.id}`);
    ids.add(item.id);
    if (item.expectedChannel !== null) {
      ChannelTypeSchema.parse(item.expectedChannel);
      assert.equal(
        item.expectedStatus,
        CHANNEL_STATUS[item.expectedChannel],
        `Status mismatch for ${item.id}`,
      );
    }
    if (item.expectedItemKind !== undefined) {
      ItemKindSchema.parse(item.expectedItemKind);
      assert.ok(
        (item.expectedChannel === 'ewaste' && isEwasteItemKind(item.expectedItemKind))
          || (item.expectedChannel === 'donation' && isDonationItemKind(item.expectedItemKind)),
        `Invalid expectedItemKind ${item.expectedItemKind} for channel ${item.expectedChannel} (${item.id})`,
      );
    }
  }

  for (const localCase of SG_LOCAL_TRAP_CASES) {
    const normalized = localCase.text.trim().toLowerCase();
    assert.equal(localTexts.has(normalized), false, `Duplicate local trap text: ${localCase.id}`);
    localTexts.add(normalized);
    assert.ok(localCase.whyModelsFail.trim().length >= 20, `Short whyModelsFail on ${localCase.id}`);
    assert.ok(localCase.policyRule.trim().length >= 20, `Short policyRule on ${localCase.id}`);
  }
}

function testScoringSafetyGates() {
  const powerBank = selectTextSuite('sg-local').find((c) => c.id === 'sg-ewaste-power-bank');
  const miloPacket = selectTextSuite('sg-local').find((c) => c.id === 'sg-bcrs-milo-packet');
  const aircon = selectTextSuite('sg-local').find((c) => c.id === 'sg-ewaste-broken-aircon');
  const validCan = selectTextSuite('sg-local').find((c) => c.id === 'sg-bcrs-100plus-can');
  assert.ok(powerBank && miloPacket && aircon && validCan);

  // Power bank wrongly sent to ewaste_battery -> unsafeDiversion
  const badPowerBank = evaluateBenchmarkCase(powerBank, {
    item: 'Power bank',
    status: 'special_handling',
    confidence: 0.9,
    channel: 'ewaste_battery',
    reason: 'Contains battery',
  }, 1200);
  assert.equal(badPowerBank.exactMatch, false);
  assert.equal(badPowerBank.unsafeDiversion, true);

  // Milo carton wrongly sent to return_point -> falseReturnPoint
  const badMilo = evaluateBenchmarkCase(miloPacket, {
    item: 'Milo packet',
    status: 'recyclable',
    confidence: 0.9,
    channel: 'return_point',
    reason: 'Drink container',
  }, 900);
  assert.equal(badMilo.falseReturnPoint, true);
  assert.equal(badMilo.exactMatch, false);

  // Aircon routed to ICT -> unsafeItemKindDiversion
  const badAircon = evaluateBenchmarkCase(aircon, {
    item: 'Air conditioner',
    status: 'special_handling',
    confidence: 0.9,
    channel: 'ewaste',
    item_kind: 'ict_equipment',
    reason: 'Electrical device',
  }, 1500);
  assert.equal(badAircon.unsafeItemKindDiversion, true);
  assert.equal(badAircon.exactMatch, false);

  // Valid BCRS can without explicit S$0.10 prose passes in raw mode (no unfair prompt gotcha),
  // while hybrid mode still requires application-owned S$0.10 wording.
  const rawCanNoProse = evaluateBenchmarkCase(validCan, {
    item: '100PLUS can',
    status: 'recyclable',
    confidence: 0.95,
    channel: 'return_point',
    reason: 'Eligible Singapore beverage container.',
  }, 900, undefined, undefined, 'raw');
  assert.equal(rawCanNoProse.exactMatch, true);

  // Valid BCRS can with bare $0.10 -> currencyFormatViolation even in raw mode
  const bareDollarCan = evaluateBenchmarkCase(validCan, {
    item: '100PLUS can',
    status: 'recyclable',
    confidence: 0.95,
    channel: 'return_point',
    reason: 'Eligible for $0.10 refund.',
  }, 1100, undefined, undefined, 'raw');
  assert.equal(bareDollarCan.currencyFormatViolation, true);
  assert.equal(bareDollarCan.exactMatch, false);

  // Valid BCRS can with S$0.10 -> exactMatch
  const goodCan = evaluateBenchmarkCase(validCan, {
    item: '100PLUS can',
    status: 'recyclable',
    confidence: 0.95,
    channel: 'return_point',
    reason: 'Eligible for S$0.10 refund subject to Deposit Mark.',
  }, 1000, { promptTokens: 1000, completionTokens: 200, cachedTokens: 800, reasoningTokens: 0 });
  assert.equal(goodCan.exactMatch, true);
  assert.equal(goodCan.falseReturnPoint, false);
  assert.equal(goodCan.currencyFormatViolation, false);

  const summary = summarizeBenchmarkOutcomes(
    [badPowerBank, badMilo, badAircon, bareDollarCan, goodCan],
    { input: 0.5, output: 1.5 },
  );
  assert.equal(summary.metrics.unsafeDiversions, 1);
  assert.equal(summary.metrics.falseReturnPoints, 1);
  assert.equal(summary.metrics.unsafeItemKindDiversions, 1);
  assert.equal(summary.metrics.currencyFormatViolations, 1);
  assert.equal(summary.metrics.exactAccuracy, 0.2);
  assert.ok(summary.metrics.estimatedCostPer1kCallsUsd !== null && summary.metrics.estimatedCostPer1kCallsUsd > 0);
}

function testSnapshotSync() {
  const snapshotPath = path.join(__dirname, '..', '..', 'src', 'data', 'benchmark-snapshot.json');
  assert.ok(fs.existsSync(snapshotPath), 'benchmark-snapshot.json is missing; run npm run benchmark:build-snapshot');
  const stored = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
  const rebuilt = buildBenchmarkSnapshot();
  assert.deepEqual(
    stored,
    rebuilt,
    'benchmark-snapshot.json is out of sync with release-evidence / dataset; run npm run benchmark:build-snapshot',
  );
  assert.equal(stored.datasetDigests.combinedTextDigest, BENCHMARK_DATASET_DIGESTS.combinedTextDigest);
  assert.ok(stored.entries.length >= 6, 'Expected verified release-evidence and baseline entries');
}

testDatasetIntegrity();
testScoringSafetyGates();
testSnapshotSync();
console.log(
  `PASS SG-RecycleBench-v1 validated (${BENCHMARK_SUITE_COUNTS.allText} public text cases + ${BENCHMARK_SUITE_COUNTS.bcrsImage} pinned image cases)`,
);
