import assert from 'node:assert/strict';

import type { GeoJSONFeatureCollection } from '../src/lib/data-gov/shared/types';
import { convertReusechannelsGeoJson } from './convert-reusechannels-data';

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`PASS ${name}`);
}

function sampleGeoJson(): GeoJSONFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [103.8585, 1.2823] },
        properties: {
          OBJECTID: 321,
          NAME: 'Donation Point',
          DESCRIPTION: 'Accepts reusable goods',
          ADDRESSBUILDINGNAME: 'Example Building',
          ADDRESSBLOCKHOUSENUMBER: '1',
          ADDRESSPOSTALCODE: '018989',
          ADDRESSSTREETNAME: 'Marina Boulevard',
          ACCEPTEDITEMS: 'Clothing',
          REUSETYPE: 'Donate',
          FULLADDRESS: '1 Marina Boulevard',
        },
      },
    ],
  };
}

runTest('convertReusechannelsGeoJson normalizes official data.gov.sg features', () => {
  const result = convertReusechannelsGeoJson(sampleGeoJson());
  assert.equal(result.features.length, 1);
  assert.deepEqual(result.features[0].geometry.coordinates, [103.8585, 1.2823]);
  assert.equal(result.features[0].properties.NAME, 'Donation Point');
  assert.equal(result.features[0].properties.ACCEPTEDITEMS, 'Clothing');
  assert.equal(result.features[0].properties.REUSETYPE, 'Donate');
});

runTest('convertReusechannelsGeoJson builds FULLADDRESS fallback from address fields', () => {
  const fc = sampleGeoJson();
  fc.features[0].properties.FULLADDRESS = '';
  const result = convertReusechannelsGeoJson(fc);
  assert.equal(result.features[0].properties.FULLADDRESS, '1, Marina Boulevard, Example Building');
});

runTest('convertReusechannelsGeoJson rejects missing required fields', () => {
  const fc = sampleGeoJson();
  fc.features[0].properties.ACCEPTEDITEMS = '';
  assert.throws(() => convertReusechannelsGeoJson(fc), /missing ACCEPTEDITEMS/);
});

runTest('convertReusechannelsGeoJson rejects invalid coordinates', () => {
  const fc = sampleGeoJson();
  fc.features[0].geometry.coordinates = [Number.NaN, 1.2823];
  assert.throws(() => convertReusechannelsGeoJson(fc), /invalid coordinates/);
});
