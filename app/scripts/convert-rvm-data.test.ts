import assert from 'node:assert/strict';

import { formatReturnPointOpeningHours } from '@binwhere/core';
import { convertRvmPayload, normalizeOpeningHours } from './convert-rvm-data';
import { mergeRecycleGovPayloads } from './recycle-gov-sg';

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS ${name}`);
}

function sampleRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cmvqeg8o3001k37zwbkdbyn6d',
    binType: 'BCRS_RETURN_POINT',
    materialTypes: ['BEVERAGE'],
    place: 'Blk 240, Tampines Street 21',
    lat: 1.355006,
    long: 103.947127,
    machineStatus: '40',
    remarks: null,
    openingHours: {
      alwaysOpen: false,
      periods: Array.from({ length: 7 }, (_, day) => ({
        open: { day, time: '0000' },
        close: { day: (day + 1) % 7, time: '0000' },
      })),
      weekdayText: [
        'Monday: Open 24 hours',
        'Tuesday: Open 24 hours',
        'Wednesday: Open 24 hours',
        'Thursday: Open 24 hours',
        'Friday: Open 24 hours',
        'Saturday: Open 24 hours',
        'Sunday: Open 24 hours',
      ],
    },
    ...overrides,
  };
}

runTest('convertRvmPayload converts BCRS_RETURN_POINT without machine status', () => {
  const result = convertRvmPayload([sampleRecord()]);
  assert.equal(result.geojson.features.length, 1);
  const feature = result.geojson.features[0];
  assert.deepEqual(feature.geometry.coordinates, [103.947127, 1.355006]);
  assert.equal(feature.properties.OBJECTID, 'cmvqeg8o3001k37zwbkdbyn6d');
  assert.equal(feature.properties.NAME, 'Blk 240, Tampines Street 21');
  assert.equal(feature.properties.OPENING_HOURS, 'Mon - Sun: 24 Hrs');
  assert.equal(formatReturnPointOpeningHours(feature.properties.OPENING_HOURS), '24 Hours');
  assert.equal('MACHINE_STATUS' in feature.properties, false);
});

runTest('normalizeOpeningHours preserves non-24h structured periods for @binwhere/core formatter', () => {
  const raw = normalizeOpeningHours({
    alwaysOpen: false,
    periods: Array.from({ length: 7 }, (_, day) => ({
      open: { day, time: '0800' },
      close: { day, time: '2230' },
    })),
    weekdayText: ['Monday: 08:00 AM - 10:30 PM'],
  });
  assert.equal(formatReturnPointOpeningHours(raw), '08:00 - 22:30');
});

runTest('convertRvmPayload excludes non-BCRS bin types', () => {
  const result = convertRvmPayload([
    sampleRecord(),
    sampleRecord({ id: 'other-1', binType: 'BIN_COLLECTION' }),
  ]);
  assert.equal(result.geojson.features.length, 1);
  assert.equal(result.excludedNonBcrsCount, 1);
});

runTest('mergeRecycleGovPayloads deduplicates overlapping grid observations and catches drift', () => {
  const rec = sampleRecord();
  const merged = mergeRecycleGovPayloads([[rec], [rec]]);
  assert.equal(merged.records.length, 1);
  assert.equal(merged.observationCount, 2);
  assert.equal(merged.duplicateObservationCount, 1);

  assert.throws(
    () => mergeRecycleGovPayloads([[rec], [{ ...rec, place: 'Changed Name' }]]),
    /changed static fields during grid fetch/,
  );
});
