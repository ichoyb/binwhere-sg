#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { ITEM_CATEGORIES, POINT_LAYER_FILES, SITE_URL } from '@binwhere/core';
import { createMcpHandler } from './protocol';
import { readMcpSnapshot } from './snapshot';
import type { McpItemGuide } from './types';

function slugify(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function resolveDataDir(): { dir: string; compressed: boolean } {
  const envDir = process.env.BINWHERE_DATA_DIR;
  if (envDir && fs.existsSync(path.join(envDir, 'data-manifest.json'))) {
    const compressed = fs.existsSync(path.join(envDir, POINT_LAYER_FILES.blue_bin + '.gz'));
    return { dir: envDir, compressed };
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, '..', '..', '..');
  const candidates = [
    { dir: path.join(repoRoot, 'app', 'src', 'data', 'generated'), compressed: false },
    { dir: path.join(repoRoot, 'app', 'data', 'geo-snapshot'), compressed: true },
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate.dir, 'data-manifest.json'))) {
      return candidate;
    }
  }

  throw new Error(
    'Unable to locate BinWhere geo data directory. Run inside the BinWhere repository or set BINWHERE_DATA_DIR.',
  );
}

function loadPointsFromDir(dir: string, compressed: boolean) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'data-manifest.json'), 'utf8'));
  return readMcpSnapshot(manifest, (layer) => {
    const file = POINT_LAYER_FILES[layer] + (compressed ? '.gz' : '');
    const raw = fs.readFileSync(path.join(dir, file));
    return JSON.parse((compressed ? gunzipSync(raw) : raw).toString('utf8')).features;
  }, 'external');
}

function loadGuides(): McpItemGuide[] {
  // Standalone installations may ship only the Core categories.
  const file = new URL('../data/guides.json', import.meta.url);
  try {
    const guides = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(guides) && guides.length > 0) return guides;
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const guides: McpItemGuide[] = [];
  for (const category of ITEM_CATEGORIES) {
    for (const item of category.items) {
      const slug = slugify(item.name);
      guides.push({
        slug,
        name: item.name,
        aliases: [],
        result: item.result,
        singaporeNote: item.result.reason,
        guideUrl: `${SITE_URL}/items/${slug}`,
      });
    }
  }
  return guides;
}

async function main() {
  const { dir, compressed } = resolveDataDir();
  const { points, dataDate } = loadPointsFromDir(dir, compressed);
  const guides = loadGuides();
  const handler = createMcpHandler({ guides, points, dataDate, serverVersion: '0.1.0' });

  // Never log to stdout in stdio transport — stdout is reserved strictly for JSON-RPC frames.
  process.stderr.write(
    `[binwhere-mcp] Ready (${guides.length} guides, ${points.length} Singapore points, snapshot ${dataDate})\n`,
  );

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      const err = {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON' },
      };
      process.stdout.write(`${JSON.stringify(err)}\n`);
      return;
    }

    const outcome = handler.handleMessage(parsed);
    if (outcome.response !== null) {
      process.stdout.write(`${JSON.stringify(outcome.response)}\n`);
    }
  });
}

main().catch((error) => {
  process.stderr.write(`[binwhere-mcp] Fatal error: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
