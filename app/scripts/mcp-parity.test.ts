import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { ItemKindSchema, NearbyChannelSchema, PLANNING_AREAS } from '@binwhere/core';
import { SEO_ITEMS } from '../src/data/seo-items';
import { getMcpHandler } from '../src/lib/mcp-server';

const requests: unknown[] = [];
function call(name: string, args: unknown) {
  requests.push({ jsonrpc: '2.0', id: requests.length, method: 'tools/call', params: { name, arguments: args } });
}
const guidance = (item: unknown) => call('get_sg_recycling_guidance', { item });
const points = (args: unknown) => call('find_recycling_points', args);

for (const item of SEO_ITEMS) guidance(item.name);
for (const area of PLANNING_AREAS) {
  for (const channel of NearbyChannelSchema.options) points({ channel, location: area.names.en });
}
const mainCases = requests.length;

for (const item of SEO_ITEMS) item.alsoKnownAs.forEach(guidance);
for (const item_kind of ItemKindSchema.options) {
  for (const channel of ['donation', 'ewaste']) points({ location: 'Bishan', channel, item_kind, limit: 10 });
}
for (const location of ['560123', '宏茂桥', 'ZZZ', '000000']) points({ channel: 'blue_bin', location });
points({});
points({ channel: 'bad' });
points({ channel: 'ewaste', lat: 0, lng: 0 });
points({ channel: 'textile', location: 'Bishan', lat: 1.3, lng: 103.8 });
points({ channel: 'donation', lat: 1.15, lng: 103.6, item_kind: 'furniture' });
guidance('');
guidance(0);
call('unknown', {});
requests.push({}, null, { jsonrpc: '2.0', id: 3000, method: 'initialize' }, { jsonrpc: '2.0', id: 3001, method: 'tools/list' });

// Compare the hosted handler on prepared data with real stdio frames on the compressed snapshot.
const result = spawnSync(process.execPath, ['--import', 'tsx', '../packages/mcp/src/stdio.ts'], {
  env: { ...process.env, BINWHERE_DATA_DIR: resolve('data/geo-snapshot') },
  input: requests.map(request => JSON.stringify(request)).join('\n') + '\n',
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
});
if (result.error) throw result.error;
assert.equal(result.status, 0, result.stderr);
const frames = result.stdout.trimEnd().split('\n');
assert.equal(frames.length, requests.length);
const handler = getMcpHandler();
requests.forEach((request, index) => {
  const { response, ok } = handler.handleMessage(request);
  if (index < mainCases) assert.ok(ok, `MCP request ${index} failed`);
  assert.equal(frames[index], JSON.stringify(response), `MCP request ${index} differs between transports`);
});
console.log(`PASS MCP hosted/stdio parity for ${mainCases} guide and area queries plus ${requests.length - mainCases} additional cases`);
