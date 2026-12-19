import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { NextRequest } from 'next/server';
import { DATASET_IDS, getReuseChannelsIndex } from '@/lib/data-gov';
import { GET } from './route';

const url = 'https://binwhere.sg/api/v1/nearby?lat=1.369123&lng=103.845456&channel=donation&itemKind=books';
const context = { channel: 'donation', kind: 'books', cell: '1.37,103.85' };

async function main() {
  const index = getReuseChannelsIndex();
  assert.ok(index);
  const events: Record<string, unknown>[] = [];
  mock.method(console, 'log', (line: string) => {
    if (line.startsWith('[evt] ')) events.push(JSON.parse(line.slice(6)));
  });
  const errors = mock.method(console, 'error', () => {});
  const check = async (request: NextRequest, http: number, code?: string) => {
    const response = await GET(request);
    assert.equal(response.status, http);
    assert.equal(events.length, 1);
    const { t, client, ms, ...event } = events.pop()!;
    assert.equal(typeof t, 'string');
    assert.match(String(client), /^[0-9a-f]{12}$/);
    assert.equal(typeof ms, 'number');
    assert.deepEqual(event, {
      evt: 'nearby', ok: http === 200, http,
      ...(code && { code }),
      ...(http === 200 || http >= 500 ? context : {}),
      ...(http === 200 && { radiusKm: 1, results: 0 }),
    });
    const body = await response.json();
    if (code) assert.equal(body.code, code);
    else assert.deepEqual(body.results, []);
  };

  try {
    const query = mock.method(index, 'queryRadius', () => []);
    await check(new NextRequest(url), 200);
    await check(new NextRequest(url + '&limit=0'), 400, 'INVALID_INPUT');
    await check(new NextRequest(url, { headers: { origin: 'https://attacker.example' } }), 403, 'FORBIDDEN');
    const headers = { 'cf-connecting-ip': '192.0.2.51' };
    for (let i = 0; i < 10; i++) await check(new NextRequest(url, { headers }), 200);
    await check(new NextRequest(url, { headers }), 429, 'RATE_LIMITED');
    assert.equal(query.mock.callCount(), 11);

    query.mock.mockImplementationOnce(() => [{
      properties: { ACCEPTEDITEMS: 'Books' }, distanceKm: -1,
      coordinates: { latitude: 1.33, longitude: 103.82 },
    }]);
    await check(new NextRequest(url), 502, 'INVALID_RESPONSE');
    query.mock.mockImplementationOnce(() => { throw new Error('index failure'); });
    await check(new NextRequest(url), 500, 'NEARBY_QUERY_FAILED');

    // The index was built above. An unregistered dataset must not look like an empty search.
    const ids: Record<keyof typeof DATASET_IDS, string> = DATASET_IDS;
    mock.property(ids, 'REUSE_CHANNELS', 'unavailable');
    await check(new NextRequest(url), 503, 'DATA_UNAVAILABLE');
    assert.equal(errors.mock.callCount(), 2);
  } finally {
    mock.restoreAll();
  }
  console.log('PASS nearby emits one private event on empty results and all six failure paths');
}

void main();
