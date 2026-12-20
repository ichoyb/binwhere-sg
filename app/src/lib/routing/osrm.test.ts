import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { getWalkingRoute } from './osrm';

const input = {
  origin: { lat: 1.33, lng: 103.82 },
  destination: { lat: 1.34, lng: 103.83 },
};
const version = 'a'.repeat(64);
const timestamp = '2026-11-01T21:21:36Z';
const geometry = { type: 'LineString', coordinates: [[103.821, 1.331], [103.831, 1.341]] };
const upstream = {
  code: 'Ok',
  data_version: `${version}@${timestamp}`,
  routes: [{ geometry, distance: 81.4, duration: 60.2 }],
  waypoints: [{ location: geometry.coordinates[0], distance: 2 }, { location: geometry.coordinates[1], distance: 3 }],
};

async function main() {
  const port = process.env.BINWHERE_ROUTING_PORT;
  delete process.env.BINWHERE_ROUTING_PORT;
  const fetcher = mock.method(globalThis, 'fetch', async () => Response.json(upstream));
  try {
    assert.deepEqual(await getWalkingRoute(input), {
      kind: 'success',
      route: {
        geometry, distanceM: 81.4, durationS: 60.2,
        snappedOrigin: { lat: 1.331, lng: 103.821, offsetM: 2 },
        snappedDestination: { lat: 1.341, lng: 103.831, offsetM: 3 },
        roadNetworkVersion: version, osmDataTimestamp: timestamp,
      },
    });
    const [url, init] = fetcher.mock.calls[0].arguments;
    assert.equal(url, 'http://127.0.0.1:5000/route/v1/foot');
    assert.equal(init?.redirect, 'manual');
    assert.equal(init?.cache, 'no-store');
    console.log('PASS OSRM uses loopback without cache or redirects and preserves snapped coordinate order');

    for (const data_version of [version, `${version}@bad`, `${version}@${timestamp}@extra`, 'private', undefined]) {
      fetcher.mock.mockImplementationOnce(async () => Response.json({ ...upstream, data_version }));
      const result = await getWalkingRoute(input);
      assert.equal(result.kind, 'invalid_response');
      assert.equal(result.roadNetworkVersion, data_version?.startsWith(version) ? version : undefined);
    }
    fetcher.mock.mockImplementationOnce(async () => Response.json({ ...upstream, waypoints: [] }));
    assert.deepEqual(await getWalkingRoute(input), { kind: 'invalid_response', roadNetworkVersion: version });
    console.log('PASS invalid OSRM data retains only a validated network version');

    let cancelled = false;
    fetcher.mock.mockImplementationOnce(async () => new Response(new ReadableStream({
      cancel() { cancelled = true; },
    }), { status: 302 }));
    assert.equal((await getWalkingRoute(input)).kind, 'invalid_response');
    assert.equal(cancelled, true);
    fetcher.mock.mockImplementationOnce(async () => { throw new Error('connection refused'); });
    assert.equal((await getWalkingRoute(input)).kind, 'unavailable');
    fetcher.mock.mockImplementationOnce(async () => new Response('{'));
    assert.equal((await getWalkingRoute(input)).kind, 'invalid_response');
    console.log('PASS unexpected HTTP bodies are cancelled, connection and response failures stay distinct');
  } finally {
    fetcher.mock.restore();
    if (port === undefined) delete process.env.BINWHERE_ROUTING_PORT;
    else process.env.BINWHERE_ROUTING_PORT = port;
  }
}

void main();
