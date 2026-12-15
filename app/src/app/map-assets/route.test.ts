import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { prepareWebMapAssets } from '../../../scripts/prepare-map-assets';
import { GET, HEAD } from './[...path]/route';

async function main() {
  prepareWebMapAssets();

  // Unknown or traversal paths must return 404
  const traversal = await GET(
    new NextRequest('https://binwhere.sg/map-assets/..%2F..%2Fpackage.json'),
    { params: Promise.resolve({ path: ['..', '..', 'package.json'] }) },
  );
  assert.equal(traversal.status, 404);

  // HEAD on basemap.pmtiles advertises byte ranges
  const headRes = await HEAD(
    new NextRequest('https://binwhere.sg/map-assets/basemap.pmtiles', { method: 'HEAD' }),
    { params: Promise.resolve({ path: ['basemap.pmtiles'] }) },
  );
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get('accept-ranges'), 'bytes');
  assert.equal(headRes.headers.get('content-type'), 'application/vnd.pmtiles');
  assert.ok(Number(headRes.headers.get('content-length')) > 1_000_000);
  console.log('PASS HEAD basemap.pmtiles advertises Accept-Ranges and Content-Length');

  // Byte range request returns 206 with exact PMTiles magic header ("PMTiles")
  const rangeRes = await GET(
    new NextRequest('https://binwhere.sg/map-assets/basemap.pmtiles', {
      headers: { range: 'bytes=0-126' },
    }),
    { params: Promise.resolve({ path: ['basemap.pmtiles'] }) },
  );
  assert.equal(rangeRes.status, 206);
  const bytes = Buffer.from(await rangeRes.arrayBuffer());
  assert.equal(bytes.length, 127);
  assert.equal(bytes.subarray(0, 7).toString('ascii'), 'PMTiles');
  assert.match(rangeRes.headers.get('content-range') ?? '', /^bytes 0-126\/\d+$/);
  console.log('PASS Range bytes=0-126 returns 206 with PMTiles header');

  // Invalid range returns 416
  const badRange = await GET(
    new NextRequest('https://binwhere.sg/map-assets/basemap.pmtiles', {
      headers: { range: 'bytes=999999999-1000000000' },
    }),
    { params: Promise.resolve({ path: ['basemap.pmtiles'] }) },
  );
  assert.equal(badRange.status, 416);
  console.log('PASS out-of-bounds Range returns 416');

  // Font glyph PBF path with space works
  const fontRes = await GET(
    new NextRequest('https://binwhere.sg/map-assets/fonts/Noto%20Sans%20Regular/0-255.pbf'),
    { params: Promise.resolve({ path: ['fonts', 'Noto Sans Regular', '0-255.pbf'] }) },
  );
  assert.equal(fontRes.status, 200);
  assert.equal(fontRes.headers.get('content-type'), 'application/x-protobuf');
  assert.ok((await fontRes.arrayBuffer()).byteLength > 10_000);
  console.log('PASS font PBF asset served cleanly');

  // MapLibre Web Worker script is served with strict JS MIME type
  const workerRes = await GET(
    new NextRequest('https://binwhere.sg/map-assets/maplibre-gl-worker.mjs'),
    { params: Promise.resolve({ path: ['maplibre-gl-worker.mjs'] }) },
  );
  assert.equal(workerRes.status, 200);
  assert.equal(workerRes.headers.get('content-type'), 'application/javascript; charset=utf-8');
  assert.ok((await workerRes.arrayBuffer()).byteLength > 100_000);
  console.log('PASS MapLibre Web Worker script served with JS MIME type');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
