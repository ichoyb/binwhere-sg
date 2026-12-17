import assert from 'node:assert/strict';
import { GET, buildLlmsTxt } from './route';

async function main() {
  const text = buildLlmsTxt();
  assert.ok(text.startsWith('# BinWhere\n'), 'llms.txt must start with H1 title');
  for (const required of [
    'https://binwhere.sg/map',
    'https://binwhere.sg/items',
    'https://binwhere.sg/areas',
    'https://binwhere.sg/benchmark',
    'https://binwhere.sg/mcp',
    'https://binwhere.sg/api/mcp',
    'https://binwhere.sg/reports/singapore-recycling-access-2026',
    'https://binwhere.sg/sitemap.xml',
  ]) {
    assert.ok(text.includes(required), `llms.txt missing link: ${required}`);
  }

  const res = GET();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/plain; charset=utf-8');
  const body = await res.text();
  assert.equal(body, text);
  console.log('PASS /llms.txt route returns valid Markdown index');
}

void main();
