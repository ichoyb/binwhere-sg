import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as nearbyGet } from '../v1/nearby/route';
import { DELETE, GET, POST } from './route';

let ipCounter = 1;

function nextIp(): string {
  ipCounter += 1;
  return `198.51.100.${ipCounter}`;
}

function mcpPost(
  body: unknown,
  opts?: { ip?: string; origin?: string; protocolVersion?: string; rawBody?: string },
): NextRequest {
  const ip = opts?.ip ?? nextIp();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'cf-connecting-ip': ip,
  };
  if (opts?.origin) headers.origin = opts.origin;
  if (opts?.protocolVersion) headers['mcp-protocol-version'] = opts.protocolVersion;

  return new NextRequest('https://binwhere.sg/api/mcp', {
    method: 'POST',
    headers,
    body: opts?.rawBody ?? JSON.stringify(body),
  });
}

async function runTest(name: string, fn: () => Promise<void>) {
  await fn();
  console.log(`PASS ${name}`);
}

async function main() {
  await runTest('GET and DELETE return 405 with Allow: POST', async () => {
    const getRes = await GET();
    assert.equal(getRes.status, 405);
    assert.equal(getRes.headers.get('allow'), 'POST');

    const delRes = await DELETE();
    assert.equal(delRes.status, 405);
    assert.equal(delRes.headers.get('allow'), 'POST');
  });

  await runTest('initialize, notifications/initialized, and tools/list work end-to-end', async () => {
    const initRes = await POST(
      mcpPost({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', clientInfo: { name: 'route-test', version: '1.0' } },
      }),
    );
    assert.equal(initRes.status, 200);
    const initJson = (await initRes.json()) as { result: { protocolVersion: string; serverInfo: { name: string } } };
    assert.equal(initJson.result.protocolVersion, '2025-06-18');
    assert.equal(initJson.result.serverInfo.name, 'binwhere-singapore');

    const notifRes = await POST(mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized' }));
    assert.equal(notifRes.status, 202);
    assert.equal(await notifRes.text(), '');

    const listRes = await POST(mcpPost({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    assert.deepEqual(
      listJson.result.tools.map((t) => t.name),
      ['get_sg_recycling_guidance', 'find_recycling_points'],
    );
  });

  await runTest('tools/call works against real 15,237 Singapore points and 75 guides', async () => {
    const guideRes = await POST(
      mcpPost({
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: {
          name: 'get_sg_recycling_guidance',
          arguments: { item: 'power bank' },
        },
      }),
    );
    assert.equal(guideRes.status, 200);
    const guideJson = (await guideRes.json()) as {
      result: { structuredContent: { channel: string; item_kind: string; next_lookup_channel: string } };
    };
    assert.equal(guideJson.result.structuredContent.channel, 'ewaste');
    assert.equal(guideJson.result.structuredContent.item_kind, 'ict_equipment');
    assert.equal(guideJson.result.structuredContent.next_lookup_channel, 'ewaste');

    const pointsRes = await POST(
      mcpPost({
        jsonrpc: '2.0',
        id: 11,
        method: 'tools/call',
        params: {
          name: 'find_recycling_points',
          arguments: {
            channel: 'ewaste',
            item_kind: 'ict_equipment',
            location: 'Tampines',
            limit: 5,
          },
        },
      }),
    );
    assert.equal(pointsRes.status, 200);
    const pointsJson = (await pointsRes.json()) as {
      result: {
        structuredContent: {
          resolved_location: string;
          location_precision: string;
          count: number;
          points: Array<{ accepts?: string; map_url: string }>;
        };
      };
    };
    assert.equal(pointsJson.result.structuredContent.resolved_location, 'Tampines');
    assert.equal(pointsJson.result.structuredContent.location_precision, 'area');
    assert.ok(pointsJson.result.structuredContent.count > 0);
    for (const point of pointsJson.result.structuredContent.points) {
      assert.notEqual(point.accepts, 'Batteries', 'ICT filter must exclude battery-only boxes');
      assert.equal(point.map_url, 'https://binwhere.sg/map?layer=ewaste&ewaste=ict');
    }

    // Real 6-digit Singapore HDB postal code lookup
    const postalRes = await POST(
      mcpPost({
        jsonrpc: '2.0',
        id: 12,
        method: 'tools/call',
        params: {
          name: 'find_recycling_points',
          arguments: { channel: 'blue_bin', location: '560101', limit: 3 },
        },
      }),
    );
    assert.equal(postalRes.status, 200);
    const postalJson = (await postalRes.json()) as {
      result: { structuredContent: { location_precision: string; count: number } };
    };
    assert.ok(
      postalJson.result.structuredContent.location_precision === 'postal' ||
        postalJson.result.structuredContent.location_precision === 'sector',
    );
    assert.ok(postalJson.result.structuredContent.count > 0);
  });

  await runTest('rejects batch arrays, >16KB payloads, invalid protocol header, and bad origins', async () => {
    const batchRes = await POST(mcpPost([{ jsonrpc: '2.0', id: 1, method: 'ping' }]));
    assert.equal(batchRes.status, 400);

    const bigBody = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'get_sg_recycling_guidance', arguments: { item: 'x'.repeat(17_000) } },
    });
    const bigRes = await POST(mcpPost({}, { rawBody: bigBody }));
    assert.equal(bigRes.status, 413);

    const badProtoRes = await POST(
      mcpPost({ jsonrpc: '2.0', id: 1, method: 'ping' }, { protocolVersion: '1999-01-01' }),
    );
    assert.equal(badProtoRes.status, 400);

    const badOriginRes = await POST(
      mcpPost({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' }),
    );
    assert.equal(badOriginRes.status, 403);

    const localhostRes = await POST(
      mcpPost({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'http://localhost:6274' }),
    );
    assert.equal(localhostRes.status, 200);
  });

  await runTest('rate limits /api/mcp independently without affecting /api/v1/nearby', async () => {
    const sharedIp = '198.51.100.250';
    for (let i = 0; i < 60; i++) {
      const res = await POST(
        mcpPost(
          {
            jsonrpc: '2.0',
            id: i + 1,
            method: 'tools/call',
            params: { name: 'get_sg_recycling_guidance', arguments: { item: 'Milo packet drink' } },
          },
          { ip: sharedIp },
        ),
      );
      assert.equal(res.status, 200, `call #${i + 1} should pass`);
    }

    const throttled = await POST(
      mcpPost(
        {
          jsonrpc: '2.0',
          id: 61,
          method: 'tools/call',
          params: { name: 'get_sg_recycling_guidance', arguments: { item: 'Milo packet drink' } },
        },
        { ip: sharedIp },
      ),
    );
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get('retry-after')) >= 1);

    // Same IP calling /api/v1/nearby must NOT be blocked by MCP bucket.
    const nearbyReq = new NextRequest(
      'https://binwhere.sg/api/v1/nearby?lat=1.3691&lng=103.8454&channel=blue_bin',
      { headers: { 'cf-connecting-ip': sharedIp } },
    );
    const nearbyRes = await nearbyGet(nearbyReq);
    assert.equal(nearbyRes.status, 200);
  });

  await runTest('handles concurrent requests cleanly and never logs sensitive inputs in [evt]', async () => {
    const capturedLogs: string[] = [];
    const originalLog = console.log;
    console.log = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(' '));
    };

    try {
      const [resA, resB] = await Promise.all([
        POST(
          mcpPost({
            jsonrpc: '2.0',
            id: 'req-a',
            method: 'tools/call',
            params: { name: 'get_sg_recycling_guidance', arguments: { item: 'SecretProbeItem999' } },
          }),
        ),
        POST(
          mcpPost({
            jsonrpc: '2.0',
            id: 'req-b',
            method: 'tools/call',
            params: {
              name: 'find_recycling_points',
              arguments: { channel: 'blue_bin', lat: 1.3691, lng: 103.8454 },
            },
          }),
        ),
      ]);

      assert.equal(resA.status, 200);
      assert.equal(resB.status, 200);
      assert.equal(((await resA.json()) as { id: string }).id, 'req-a');
      assert.equal(((await resB.json()) as { id: string }).id, 'req-b');
    } finally {
      console.log = originalLog;
    }

    const evtLines = capturedLogs.filter((line) => line.startsWith('[evt]'));
    assert.ok(evtLines.length >= 2, 'expected [evt] logs for MCP requests');
    for (const line of evtLines) {
      assert.doesNotMatch(line, /SecretProbeItem999/);
      assert.doesNotMatch(line, /1\.3691|103\.8454|1\.37,103\.85/);
    }
  });

  console.log('All /api/mcp route tests passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
