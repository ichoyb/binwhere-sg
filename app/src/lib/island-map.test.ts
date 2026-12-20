import assert from 'node:assert/strict';
import { EWASTE_ITEM_KINDS, PLANNING_AREAS, parseEwasteDescription, type EwasteAccept, type PointsResponse } from '@binwhere/core';
import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { readPointLayer } from './data-gov/snapshot';
import { getPointsData } from './points';
import { parseEwasteTags, parseMapParams, searchMap, toggleLayer } from './island-map';
import { buildPointFilter, pointsResponseToGeoJSON } from './web-map-style';

const params = (query: string) => parseMapParams(new URLSearchParams(query));
const defaults = {
  initialArea: undefined,
  initialLayers: ['blue_bin', 'return_point', 'ewaste', 'textile', 'donation'],
  initialEwaste: 'all',
};
assert.deepEqual(params(''), defaults);
assert.deepEqual(params('area=+BS&layer=unknown,EWASTE&ewaste=ICT'), defaults);
const filtered = params('area=bs&layer=ewaste,+textile,unknown,ewaste&ewaste=non_regulated');
assert.equal(filtered.initialArea?.code, 'BS');
assert.deepEqual(filtered.initialLayers, ['ewaste', 'textile', 'ewaste']);
assert.equal(filtered.initialEwaste, 'non_regulated');
assert.deepEqual(toggleLayer(filtered.initialLayers, 'ewaste'), ['textile']);
assert.deepEqual(toggleLayer(['textile'], 'donation'), ['textile', 'donation']);
assert.deepEqual(buildPointFilter(toggleLayer(['textile'], 'textile'), 'all'), ['==', ['get', 'layer'], '__none__']);
console.log('PASS map URL defaults, layer order, duplicates, e-waste and last layer toggle');

assert.equal(PLANNING_AREAS.length, 32);
for (const area of PLANNING_AREAS) {
  assert.equal(params('area=' + area.code.toLowerCase()).initialArea, area);
  for (const query of [area.code, area.names.en, area.names.zh]) {
    const hit = searchMap(query, null).find((item) => item.key === 'area:' + area.code);
    assert.ok(hit?.kind === 'area' && hit.areaCode === area.code, query);
    assert.deepEqual([hit.lng, hit.lat], [area.lng, area.lat]);
  }
}
assert.deepEqual(searchMap(' 山 ', null), []);
console.log('PASS all 32 planning areas are searchable before points load');

const points: PointsResponse = {
  dataVersion: 'a'.repeat(64),
  layers: {
    return_point: [[1.35, 103.84, 'Bishan Mall', '']],
    ewaste: [[1.34, 103.82, 'Other', ''], [1.35, 103.85, 'Electronics', 'Bishan St 12']],
    textile: [[1.35, 103.85, 'Bishan', '']],
    donation: [[1.35, 103.85, 'Books', 'BISHAN']],
    blue_bin: Array.from({ length: 12 }, () => [1.35, 103.85, 'Bin', 'Bishan']),
  },
  ewasteAccepts: [['lamp'], ['ict', 'battery']],
};
const hits = searchMap(' BiSHan ', points);
assert.deepEqual(hits.map((hit) => hit.key), [
  'area:BS', 'return_point:0', 'ewaste:1', 'textile:0', 'donation:0',
  'blue_bin:0', 'blue_bin:1', 'blue_bin:2', 'blue_bin:3', 'blue_bin:4',
]);
assert.equal(hits[1].subtitle, 'BCRS Return Points');
const hit = hits[2];
assert.ok(hit.kind === 'point');
assert.deepEqual(hit.point, {
  id: 'ewaste:1', layer: 'ewaste', lat: 1.35, lng: 103.85,
  name: 'Electronics', address: 'Bishan St 12', ewasteAccepts: ['ict', 'battery'],
});
const feature = pointsResponseToGeoJSON(points).features.find((f) => f.properties.id === hit.key);
assert.ok(feature);
assert.deepEqual(parseEwasteTags(feature.properties.ewasteTags), hit.point.ewasteAccepts);
assert.deepEqual(parseEwasteTags(''), []);
const legacy = searchMap('Electronics', { ...points, ewasteAccepts: undefined })[0];
assert.ok(legacy.kind === 'point');
assert.deepEqual(legacy.point.ewasteAccepts, []);
console.log('PASS map search priority, 10-hit cap, source IDs, address matches and e-waste tags');

// Evaluate the actual MapLibre expression against v2 rows and the server's source descriptions.
const ewaste = pointsResponseToGeoJSON(getPointsData()).features.filter(f => f.properties.layer === 'ewaste');
const accepted = readPointLayer('ewaste').map(({ properties }) =>
  parseEwasteDescription(String(properties.DESCRIPTION), properties.OBJECTID).items);
assert.equal(ewaste.length, accepted.length);
const kinds = ['ict', 'battery', 'lamp', 'non_regulated', 'all_regulated'] as const;
function matches(kind: EwasteAccept, mixed = false) {
  const layers = mixed ? ['ewaste', 'textile'] as const : ['ewaste'] as const;
  const { filter } = featureFilter(buildPointFilter(layers, kind), 'filter');
  return (properties: { layer: string; ewasteTags: string }) => filter({ zoom: 12 }, { type: 'Point', properties });
}
for (const kind of kinds) {
  const test = matches(kind);
  const required = kind === 'all_regulated' ? EWASTE_ITEM_KINDS.large_household_appliance : kind;
  const actual = ewaste.map(f => test(f.properties));
  assert.deepEqual(actual, accepted.map(items => items.includes(required)), kind);
  console.log(`PASS map ${kind}: ${actual.filter(Boolean).length} of ${ewaste.length} match server eligibility`);
}
const small = matches('non_regulated', true);
assert.ok(small({ layer: 'ewaste', ewasteTags: ',non_regulated,' }));
assert.ok(!small({ layer: 'ewaste', ewasteTags: ',all_regulated,' }));
assert.ok(!small({ layer: 'ewaste', ewasteTags: '' }));
assert.ok(small({ layer: 'textile', ewasteTags: '' }));
assert.ok(!small({ layer: 'blue_bin', ewasteTags: '' }));
for (const kind of ['ict', 'battery', 'lamp', 'all_regulated'] as const) {
  assert.ok(matches(kind)({ layer: 'ewaste', ewasteTags: ',all_regulated,' }));
  assert.ok(!matches(kind)({ layer: 'ewaste', ewasteTags: ',non_regulated,' }));
}
