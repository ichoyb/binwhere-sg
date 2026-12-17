#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import {
  formatReturnPointOpeningHours,
  ITEM_CATEGORIES,
  SITE_URL,
  type EwasteAccept,
} from '../../core/src';
import { createMcpHandler } from './protocol';
import type { McpItemGuide, McpPointRecord } from './types';

interface GeoFeature {
  geometry?: { type?: string; coordinates?: [number, number] };
  properties?: Record<string, unknown>;
}

interface GeoCollection {
  features: GeoFeature[];
}

interface DataManifest {
  generatedAt?: string;
}

const LAYER_FILES: ReadonlyArray<{
  channel: McpPointRecord['channel'];
  file: string;
}> = [
  { channel: 'blue_bin', file: 'recycling-bins.json' },
  { channel: 'return_point', file: 'return-points.json' },
  { channel: 'ewaste', file: 'ewaste-recycling-points.json' },
  { channel: 'textile', file: 'textile-bins.json' },
  { channel: 'donation', file: 'reuse-channels.json' },
];

const EWASTE_ACCEPT_BY_DESC: ReadonlyMap<string, { accepts: string; tags: readonly EwasteAccept[] }> = new Map([
  ['Bin collection; E-waste accepted: ICT equipment, Batteries and Lamps only', { accepts: 'ICT equipment, Batteries, Lamps', tags: ['ict', 'battery', 'lamp'] }],
  ['Bin collection; E-waste accepted: Batteries and Lamps only', { accepts: 'Batteries, Lamps', tags: ['battery', 'lamp'] }],
  ['Bin collection; E-waste accepted: Batteries only', { accepts: 'Batteries', tags: ['battery'] }],
  ['Manned collection (Contact staff for disposal); ; ; E-waste accepted: ICT equipment and Batteries only', { accepts: 'ICT equipment, Batteries', tags: ['ict', 'battery'] }],
  ['Bin collection; E-waste accepted: Non-regulated products only; E.g. Small household appliances, gaming consoles, audio systems, power supplies', { accepts: 'Small appliances', tags: ['non_regulated'] }],
  ['Manned collection (Contact staff for disposal); ; ; E-waste accepted: ICT equipment, Batteries and Lamps only', { accepts: 'ICT equipment, Batteries, Lamps', tags: ['ict', 'battery', 'lamp'] }],
  ['Manned collection (Contact staff for disposal); ; ; E-waste accepted: Batteries and Lamps only', { accepts: 'Batteries, Lamps', tags: ['battery', 'lamp'] }],
  ['Drop-off and Bin collection; All regulated consumer products under First Schedule at https://go.gov.sg/prod-def-sl, Large Household Appliances, ICT Equipment, Portable Batteries, Lamps, Electric Mobility Devices', { accepts: 'All regulated e-waste', tags: ['all_regulated'] }],
]);

function toTitleCase(value: string): string {
  return value.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function parseDescriptionHtml(html: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /<th>(\w+)<\/th>\s*<td>(.*?)<\/td>/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    attrs[match[1]] = match[2].trim();
  }
  return attrs;
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function resolveDataDir(): { dir: string; compressed: boolean } {
  const envDir = process.env.BINWHERE_DATA_DIR;
  if (envDir && fs.existsSync(path.join(envDir, 'data-manifest.json'))) {
    const compressed = fs.existsSync(path.join(envDir, 'recycling-bins.json.gz'));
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

function readJsonFile<T>(filePath: string, compressed: boolean): T {
  const fullPath = compressed ? `${filePath}.gz` : filePath;
  const raw = fs.readFileSync(fullPath);
  const text = compressed ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
  return JSON.parse(text) as T;
}

function loadPointsFromDir(dir: string, compressed: boolean): { points: McpPointRecord[]; dataDate: string } {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'data-manifest.json'), 'utf8')) as DataManifest;
  const dataDate = typeof manifest.generatedAt === 'string'
    ? manifest.generatedAt.slice(0, 10)
    : 'unknown';

  const points: McpPointRecord[] = [];
  for (const { channel, file } of LAYER_FILES) {
    const collection = readJsonFile<GeoCollection>(path.join(dir, file), compressed);
    for (const feature of collection.features) {
      if (feature.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) continue;
      const [lng, lat] = feature.geometry.coordinates;
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;

      const props = feature.properties ?? {};
      const parsedHtml = typeof props.Description === 'string' && props.Description
        ? parseDescriptionHtml(props.Description)
        : {};
      const prop = (name: string) =>
        (typeof props[name] === 'string' ? (props[name] as string) : '') || parsedHtml[name] || '';

      const block = prop('ADDRESSBLOCKHOUSENUMBER');
      const street = prop('ADDRESSSTREETNAME');
      const building = prop('ADDRESSBUILDINGNAME');
      const postalCode = prop('ADDRESSPOSTALCODE');

      let name = '';
      let address = '';
      if (channel === 'blue_bin') {
        const parts: string[] = [];
        if (block) parts.push(`Blk ${block}`);
        if (street) parts.push(toTitleCase(street));
        name = parts.join(' ') || (building ? toTitleCase(building) : 'Blue Bin');
        address = building ? toTitleCase(building) : '';
      } else if (channel === 'textile') {
        name = prop('NAME') || 'Textile Bin';
        address = prop('DESCRIPTION');
      } else if (channel === 'return_point') {
        name = prop('NAME') || 'Return Point';
        address = prop('FULLADDRESS');
      } else if (channel === 'donation') {
        name = prop('NAME') || 'Donation Point';
        address = prop('FULLADDRESS') || [block, street, building].filter(Boolean).join(', ');
      } else {
        name = prop('NAME') || (typeof props.Name === 'string' ? props.Name : '') || 'E-Waste Point';
        address = street;
      }

      let accepts: string | undefined;
      let ewasteAccepts: readonly EwasteAccept[] | undefined;
      let donationCategories: readonly string[] | undefined;
      let openingHours: string | undefined;

      if (channel === 'ewaste') {
        const desc = prop('DESCRIPTION').trim().replace(/\s+/g, ' ');
        const parsed = EWASTE_ACCEPT_BY_DESC.get(desc);
        if (parsed) {
          accepts = parsed.accepts;
          ewasteAccepts = parsed.tags;
        }
      } else if (channel === 'donation') {
        const acceptedItems = prop('ACCEPTEDITEMS');
        if (acceptedItems) {
          accepts = acceptedItems;
          donationCategories = acceptedItems.split(',').map((s) => s.trim()).filter(Boolean);
        }
      } else if (channel === 'return_point') {
        openingHours = formatReturnPointOpeningHours(props.OPENING_HOURS);
      }

      points.push({
        channel,
        name,
        address,
        postalCode,
        lat,
        lng,
        ...(accepts ? { accepts } : {}),
        ...(ewasteAccepts ? { ewasteAccepts } : {}),
        ...(donationCategories ? { donationCategories } : {}),
        ...(openingHours ? { openingHours } : {}),
      });
    }
  }

  return { points, dataDate };
}

async function loadGuides(): Promise<McpItemGuide[]> {
  // Prefer the full 75 curated production guides when running inside the BinWhere repo.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const seoItemsPath = path.resolve(here, '..', '..', '..', 'app', 'src', 'data', 'seo-items.ts');
  if (fs.existsSync(seoItemsPath)) {
    try {
      const mod = (await import(seoItemsPath)) as {
        SEO_ITEMS?: ReadonlyArray<{
          slug: string;
          name: string;
          alsoKnownAs: readonly string[];
          result: McpItemGuide['result'];
          singaporeNote: string;
        }>;
      };
      if (Array.isArray(mod.SEO_ITEMS) && mod.SEO_ITEMS.length > 0) {
        return mod.SEO_ITEMS.map((entry) => ({
          slug: entry.slug,
          name: entry.name,
          aliases: entry.alsoKnownAs,
          result: entry.result,
          singaporeNote: entry.singaporeNote,
          guideUrl: `${SITE_URL}/items/${entry.slug}`,
        }));
      }
    } catch {
      // Fall through to @binwhere/core baseline categories.
    }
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
  const guides = await loadGuides();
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
