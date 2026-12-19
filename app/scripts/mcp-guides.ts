import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_URL } from '@binwhere/core';
import type { McpItemGuide } from '@binwhere/mcp';
import { SEO_ITEMS } from '../src/data/seo-items';

const path = join(__dirname, '../../packages/mcp/data/guides.json');
const guides: McpItemGuide[] = SEO_ITEMS.map(({ slug, name, alsoKnownAs, result, singaporeNote }) => ({
  slug, name, aliases: alsoKnownAs, result, singaporeNote, guideUrl: `${SITE_URL}/items/${slug}`,
}));
const json = JSON.stringify(guides, null, 2) + '\n';

if (process.argv[2] === '--update') {
  writeFileSync(path, json);
  console.log(`Updated ${guides.length} MCP guides`);
} else {
  assert.equal(readFileSync(path, 'utf8'), json, 'MCP guides out of sync. Run npm run mcp:guides:update in app/');
  console.log(`PASS ${guides.length} MCP guides match the SEO projection`);
}
