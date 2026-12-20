/**
 * Fetch and convert Cloop / recycle.gov.sg textile recycling bins to GeoJSON.
 *
 * Online refreshes query recycle.gov.sg via an overlapping Singapore grid and
 * record the retrieval timestamp in the manifest while keeping the 366-day
 * maximum age policy enforced during offline builds.
 *
 * Usage: npx tsx scripts/convert-textile-data.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import type { GeoJSONFeature, GeoJSONFeatureCollection } from '../src/lib/data-gov/shared/types';
import { GEO_DATA_POLICIES, validateGeoData } from './geo-data-quality';
import {
  RECYCLE_GOV_SG_API_URL,
  RECYCLE_GOV_SG_URL,
  fetchRecycleGovIslandPoints,
  type RecycleGovPointRecord,
} from './recycle-gov-sg';

export const TEXTILE_SOURCE_URL = RECYCLE_GOV_SG_URL;
export const TEXTILE_API_URL = RECYCLE_GOV_SG_API_URL;
export const TEXTILE_MAXIMUM_AGE_DAYS = 366;

const DEFAULT_GENERATED_DIR = path.join(__dirname, '..', 'src', 'data', 'generated');

export interface TextileBuildResult {
  featureCount: number;
  outputPath: string;
  snapshotCapturedAt: string;
  retrievedAt: string;
  maximumAgeDays: number;
  queryCount: number;
  queryRadiusMeters: number;
  gridSpacingMeters: number;
  observationCount: number;
  duplicateObservationCount: number;
  responseDate: string | null;
  responseEtag: string | null;
}

function requiredText(value: unknown, field: string, index: number): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Textile point ${index} is missing ${field}`);
  }
  return value.trim();
}

export function convertTextilePayload(payload: unknown): GeoJSONFeatureCollection {
  if (!Array.isArray(payload)) {
    throw new Error('Textile payload is not an array');
  }

  const features: GeoJSONFeature[] = payload.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Textile point ${index} is not an object`);
    }

    const point = entry as RecycleGovPointRecord;
    const lat = point.lat;
    const lng = point.long ?? point.lng;
    if (typeof lat !== 'number' || !Number.isFinite(lat) || typeof lng !== 'number' || !Number.isFinite(lng)) {
      throw new Error(`Textile point ${index} has invalid coordinates`);
    }

    requiredText(point.binType, 'binType', index);

    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        OBJECTID: requiredText(point.id, 'id', index),
        NAME: requiredText(point.place, 'place', index),
        DESCRIPTION: typeof point.remarks === 'string' ? point.remarks.trim() : '',
        ADDRESSPOSTALCODE: '',
        ACCESSRESTRICTION: 'Public',
      },
    };
  });

  return { type: 'FeatureCollection', features };
}

export async function fetchAndConvertTextileData(
  outputDirectory = DEFAULT_GENERATED_DIR,
): Promise<TextileBuildResult> {
  const fetched = await fetchRecycleGovIslandPoints('TEXTILE');
  const geojson = convertTextilePayload(fetched.records);
  validateGeoData(geojson, GEO_DATA_POLICIES.textile);

  const outputPath = path.join(outputDirectory, 'textile-bins.json');
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(geojson));

  return {
    featureCount: geojson.features.length,
    outputPath,
    snapshotCapturedAt: fetched.retrievedAt,
    retrievedAt: fetched.retrievedAt,
    maximumAgeDays: TEXTILE_MAXIMUM_AGE_DAYS,
    queryCount: fetched.queryCount,
    queryRadiusMeters: fetched.queryRadiusMeters,
    gridSpacingMeters: fetched.gridSpacingMeters,
    observationCount: fetched.observationCount,
    duplicateObservationCount: fetched.duplicateObservationCount,
    responseDate: fetched.responseDate,
    responseEtag: fetched.responseEtag,
  };
}

if (require.main === module) {
  fetchAndConvertTextileData()
    .then((result) => {
      console.log(
        `Converted ${result.featureCount} textile bins (${result.queryCount} grid calls) -> ${result.outputPath}`,
      );
    })
    .catch((err) => {
      console.error('Error:', err);
      process.exit(1);
    });
}
