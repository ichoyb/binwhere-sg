import assert from 'node:assert/strict';

import { convertTextilePayload } from './convert-textile-data';

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS ${name}`);
}

const livePoint = {
  id: 'point-1',
  place: 'Example Textile Bin',
  lat: 1.3,
  long: 103.8,
  binType: 'BIN_COLLECTION',
  remarks: 'Near the entrance',
};

runTest('convertTextilePayload converts a live recycle.gov.sg point (long)', () => {
  const result = convertTextilePayload([livePoint]);
  assert.equal(result.features.length, 1);
  assert.equal(result.features[0].properties.NAME, 'Example Textile Bin');
  assert.equal(result.features[0].properties.DESCRIPTION, 'Near the entrance');
  assert.deepEqual(result.features[0].geometry.coordinates, [103.8, 1.3]);
});

runTest('convertTextilePayload also accepts legacy lng property and null remarks', () => {
  const result = convertTextilePayload([
    { id: 'point-2', place: 'Legacy Bin', lat: 1.35, lng: 103.85, binType: 'Bin collection', remarks: null },
  ]);
  assert.equal(result.features.length, 1);
  assert.equal(result.features[0].properties.DESCRIPTION, '');
  assert.deepEqual(result.features[0].geometry.coordinates, [103.85, 1.35]);
});

runTest('convertTextilePayload rejects missing required fields', () => {
  assert.throws(
    () => convertTextilePayload([{ ...livePoint, place: '' }]),
    /missing place/,
  );
});

runTest('convertTextilePayload rejects invalid coordinates', () => {
  assert.throws(
    () => convertTextilePayload([{ ...livePoint, lat: '1.3' }]),
    /invalid coordinates/,
  );
});
