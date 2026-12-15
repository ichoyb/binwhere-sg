/**
 * Fetch NEA's "Channels for Donation, Resale and Repair" GeoJSON dataset from
 * data.gov.sg (replaces the retired nea.gov.sg/api/OneMap/GetMapData/reusechannels
 * endpoint) and normalize properties for BinWhere.
 *
 * Usage: npx tsx scripts/convert-reusechannels-data.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import { DatasetClient } from '../src/lib/data-gov/api/dataset-client';
import { HttpClient } from '../src/lib/data-gov/api/http-client';
import { API_URLS } from '../src/lib/data-gov/shared/constants';
import type { GeoJSONFeature, GeoJSONFeatureCollection } from '../src/lib/data-gov/shared/types';
import { GEO_DATA_POLICIES, validateGeoData } from './geo-data-quality';

export const NEA_REUSE_DATASET_ID = 'd_7e1f0da76a744c85e3d3ecc76642dcb5';
export const NEA_REUSE_API_URL = `${API_URLS.DATASET_METADATA}/datasets/${NEA_REUSE_DATASET_ID}/metadata`;

const DEFAULT_GENERATED_DIR = path.join(__dirname, '..', 'src', 'data', 'generated');

export interface ReuseBuildResult {
  featureCount: number;
  outputPath: string;
  sourceUpdatedAt: string | null;
  sourcePublishedAt: string | null;
  sourceOwner: string;
  retrievedAt: string;
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function requiredText(value: unknown, field: string, index: number): string {
  const text = cleanText(value);
  if (!text) {
    throw new Error(`NEA reuse channel ${index} is missing ${field}`);
  }
  return text;
}

export function convertReusechannelsGeoJson(
  raw: GeoJSONFeatureCollection,
): GeoJSONFeatureCollection {
  if (raw?.type !== 'FeatureCollection' || !Array.isArray(raw.features)) {
    throw new Error('NEA reuse channels payload is not a GeoJSON FeatureCollection');
  }

  const features: GeoJSONFeature[] = raw.features.map((feature, index) => {
    if (feature?.type !== 'Feature' || feature.geometry?.type !== 'Point') {
      throw new Error(`NEA reuse channel ${index} is not a Point feature`);
    }
    const [lng, lat] = feature.geometry.coordinates;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      throw new Error(`NEA reuse channel ${index} has invalid coordinates`);
    }

    const props = feature.properties ?? {};
    const name = requiredText(props.NAME, 'NAME', index);
    const fullAddress =
      cleanText(props.FULLADDRESS) ||
      [cleanText(props.ADDRESSBLOCKHOUSENUMBER), cleanText(props.ADDRESSSTREETNAME), cleanText(props.ADDRESSBUILDINGNAME)]
        .filter(Boolean)
        .join(', ');
    if (!fullAddress) {
      throw new Error(`NEA reuse channel ${index} is missing FULLADDRESS`);
    }

    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        NAME: name,
        DESCRIPTION: cleanText(props.DESCRIPTION),
        ADDRESSBUILDINGNAME: cleanText(props.ADDRESSBUILDINGNAME),
        ADDRESSBLOCKHOUSENUMBER: cleanText(props.ADDRESSBLOCKHOUSENUMBER),
        ADDRESSPOSTALCODE: cleanText(props.ADDRESSPOSTALCODE),
        ADDRESSSTREETNAME: cleanText(props.ADDRESSSTREETNAME),
        ACCEPTEDITEMS: requiredText(props.ACCEPTEDITEMS, 'ACCEPTEDITEMS', index),
        REUSETYPE: requiredText(props.REUSETYPE, 'REUSETYPE', index),
        FULLADDRESS: fullAddress,
      },
    };
  });

  return { type: 'FeatureCollection', features };
}

export async function fetchAndConvertReusechannels(
  outputDirectory = DEFAULT_GENERATED_DIR,
  sharedClient?: DatasetClient,
): Promise<ReuseBuildResult> {
  const client = sharedClient ?? new DatasetClient(new HttpClient({ timeoutMs: 60_000, maxRetries: 3 }));
  const metadata = await client.getMetadata(NEA_REUSE_DATASET_ID);
  const raw = await client.getGeoJSON(NEA_REUSE_DATASET_ID);
  const geojson = convertReusechannelsGeoJson(raw);
  validateGeoData(geojson, GEO_DATA_POLICIES.reuseChannels);

  const outputPath = path.join(outputDirectory, 'reuse-channels.json');
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(geojson));

  return {
    featureCount: geojson.features.length,
    outputPath,
    sourceUpdatedAt: metadata.lastUpdatedAt ?? null,
    sourcePublishedAt: metadata.coverageStart ?? null,
    sourceOwner: metadata.managedBy || 'National Environment Agency',
    retrievedAt: new Date().toISOString(),
  };
}

if (require.main === module) {
  fetchAndConvertReusechannels()
    .then((result) => {
      console.log(
        `Converted ${result.featureCount} reuse channels (data.gov.sg ${NEA_REUSE_DATASET_ID}) -> ${result.outputPath}`,
      );
    })
    .catch((err) => {
      console.error('Error:', err);
      process.exit(1);
    });
}
