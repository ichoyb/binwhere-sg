import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_URL, type PointsLayer } from '@binwhere/core';
import {
  createMcpHandler,
  type McpItemGuide,
  type McpPointRecord,
  type McpServerDeps,
} from '@binwhere/mcp';
import { SEO_ITEMS } from '@/data/seo-items';
import type { GeoJSONFeatureCollection } from '@/lib/data-gov/shared/types';
import { getEwasteAccepts, parseEwasteDescription } from '@/lib/ewaste';
import { getPointDetails } from '@/lib/point-details';

const LAYER_FILES = {
  blue_bin: 'recycling-bins.json',
  return_point: 'return-points.json',
  ewaste: 'ewaste-recycling-points.json',
  textile: 'textile-bins.json',
  donation: 'reuse-channels.json',
} as const satisfies Record<PointsLayer, string>;

interface DataManifest {
  generatedAt?: string;
}

let cachedHandler: ReturnType<typeof createMcpHandler> | undefined;

function loadMcpDeps(): McpServerDeps {
  const directory = join(process.cwd(), 'src', 'data', 'generated');
  const manifest = JSON.parse(
    readFileSync(join(directory, 'data-manifest.json'), 'utf8'),
  ) as DataManifest;
  const dataDate = typeof manifest.generatedAt === 'string'
    ? manifest.generatedAt.slice(0, 10)
    : 'unknown';

  const points: McpPointRecord[] = [];
  for (const layer of Object.keys(LAYER_FILES) as PointsLayer[]) {
    const data = JSON.parse(
      readFileSync(join(directory, LAYER_FILES[layer]), 'utf8'),
    ) as GeoJSONFeatureCollection;

    for (const feature of data.features) {
      const [lng, lat] = feature.geometry.coordinates;
      const details = getPointDetails(feature.properties, layer);
      const ewasteAccepts = layer === 'ewaste'
        ? getEwasteAccepts(
            parseEwasteDescription(
              feature.properties.DESCRIPTION as string,
              feature.properties.OBJECTID,
            ).items,
          )
        : undefined;
      const donationCategories = layer === 'donation' && details.accepts
        ? details.accepts.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined;

      points.push({
        channel: layer,
        name: details.name,
        address: details.address,
        postalCode: details.postalCode,
        lat,
        lng,
        ...(details.accepts ? { accepts: details.accepts } : {}),
        ...(ewasteAccepts ? { ewasteAccepts } : {}),
        ...(donationCategories ? { donationCategories } : {}),
        ...(details.openingHours ? { openingHours: details.openingHours } : {}),
      });
    }
  }

  const guides: McpItemGuide[] = SEO_ITEMS.map((entry) => ({
    slug: entry.slug,
    name: entry.name,
    aliases: entry.alsoKnownAs,
    result: entry.result,
    singaporeNote: entry.singaporeNote,
    guideUrl: `${SITE_URL}/items/${entry.slug}`,
  }));

  return {
    guides,
    points,
    dataDate,
    serverVersion: '0.1.0',
  };
}

/**
 * Returns the stateless MCP handler backed by lazily loaded, immutable
 * production guides and open-data recycling points.
 */
export function getMcpHandler() {
  if (!cachedHandler) {
    cachedHandler = createMcpHandler(loadMcpDeps());
  }
  return cachedHandler;
}
