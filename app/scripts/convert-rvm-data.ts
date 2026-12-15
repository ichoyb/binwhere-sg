/**
 * Fetch and convert BCRS Return Points from Singapore's official recycle.gov.sg
 * locator API (`filter.BEVERAGE: true`, `binType: "BCRS_RETURN_POINT"`).
 *
 * Replaces the legacy returnright.sg/px-api fetcher after upstream Azure WAF
 * blocked automated requests (403). Live machineStatus is intentionally excluded
 * from static snapshots.
 *
 * Usage: npx tsx scripts/convert-rvm-data.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import type { GeoJSONFeature, GeoJSONFeatureCollection } from '../src/lib/data-gov/shared/types';
import { GEO_DATA_POLICIES, validateGeoData } from './geo-data-quality';
import {
  RECYCLE_GOV_SG_API_URL,
  RECYCLE_GOV_SG_URL,
  fetchRecycleGovIslandPoints,
  type RecycleGovOpeningHours,
  type RecycleGovPointRecord,
} from './recycle-gov-sg';

export const BCRS_LOCATOR_URL = RECYCLE_GOV_SG_URL;
export const BCRS_MAP_API_BASE_URL = RECYCLE_GOV_SG_API_URL;

const DEFAULT_GENERATED_DIR = path.join(__dirname, '..', 'src', 'data', 'generated');

export interface RvmConversionResult {
  geojson: GeoJSONFeatureCollection;
  sourceRecordCount: number;
  excludedNonBcrsCount: number;
  invalidLocationRecordCount: number;
}

export interface RvmBuildResult extends Omit<RvmConversionResult, 'geojson'> {
  featureCount: number;
  outputPath: string;
  queryCount: number;
  queryRadiusMeters: number;
  gridSpacingMeters: number;
  observationCount: number;
  duplicateObservationCount: number;
  retrievedAt: string;
  responseDate: string | null;
  responseEtag: string | null;
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isAlways24Hours(oh: RecycleGovOpeningHours): boolean {
  if (oh.alwaysOpen) return true;
  if (
    Array.isArray(oh.weekdayText) &&
    oh.weekdayText.length === 7 &&
    oh.weekdayText.every((line) => /open\s+24\s+hours/i.test(line))
  ) {
    return true;
  }
  if (
    Array.isArray(oh.periods) &&
    oh.periods.length === 7 &&
    oh.periods.every((p) => p.open?.time === '0000' && p.close?.time === '0000')
  ) {
    return true;
  }
  return false;
}

export function normalizeOpeningHours(input: unknown): string {
  if (!input) return '';
  if (typeof input === 'string') return input.trim();
  if (typeof input !== 'object' || Array.isArray(input)) return '';
  const oh = input as RecycleGovOpeningHours;
  if (isAlways24Hours(oh)) {
    return 'Mon - Sun: 24 Hrs';
  }
  const hasPeriods = Array.isArray(oh.periods) && oh.periods.length > 0;
  const hasWeekdayText = Array.isArray(oh.weekdayText) && oh.weekdayText.length > 0;
  if (!hasPeriods && !hasWeekdayText) return '';
  return JSON.stringify({
    alwaysOpen: Boolean(oh.alwaysOpen),
    ...(hasPeriods && { periods: oh.periods }),
    ...(hasWeekdayText && { weekdayText: oh.weekdayText }),
  });
}

export function convertRvmPayload(payload: unknown): RvmConversionResult {
  if (!Array.isArray(payload)) {
    throw new Error('BCRS payload must be an array of recycle.gov.sg point records');
  }

  const features: GeoJSONFeature[] = [];
  let excludedNonBcrsCount = 0;
  let invalidLocationRecordCount = 0;

  for (const entry of payload) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      invalidLocationRecordCount++;
      continue;
    }
    const record = entry as RecycleGovPointRecord;
    if (record.binType !== 'BCRS_RETURN_POINT') {
      excludedNonBcrsCount++;
      continue;
    }

    const id = cleanText(record.id);
    const name = cleanText(record.place);
    const lat = record.lat;
    const lng = record.long ?? record.lng;
    if (
      !id ||
      !name ||
      typeof lat !== 'number' ||
      !Number.isFinite(lat) ||
      typeof lng !== 'number' ||
      !Number.isFinite(lng)
    ) {
      invalidLocationRecordCount++;
      continue;
    }

    const remarks = cleanText(record.remarks);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        OBJECTID: id,
        NAME: name,
        FULLADDRESS: remarks,
        ADDRESSPOSTALCODE: '',
        OPENING_HOURS: normalizeOpeningHours(record.openingHours),
      },
    });
  }

  const totalCandidates = features.length + invalidLocationRecordCount;
  if (totalCandidates > 0 && invalidLocationRecordCount / totalCandidates > 0.01) {
    throw new Error(
      `BCRS invalid location ratio exceeded 1% (${invalidLocationRecordCount}/${totalCandidates})`,
    );
  }

  return {
    geojson: { type: 'FeatureCollection', features },
    sourceRecordCount: payload.length,
    excludedNonBcrsCount,
    invalidLocationRecordCount,
  };
}

export async function fetchAndConvertRvmData(
  outputDirectory = DEFAULT_GENERATED_DIR,
): Promise<RvmBuildResult> {
  const fetched = await fetchRecycleGovIslandPoints('BEVERAGE');
  const converted = convertRvmPayload(fetched.records);
  validateGeoData(converted.geojson, GEO_DATA_POLICIES.returnPoints);

  const outputPath = path.join(outputDirectory, 'return-points.json');
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(converted.geojson));

  return {
    featureCount: converted.geojson.features.length,
    outputPath,
    sourceRecordCount: converted.sourceRecordCount,
    excludedNonBcrsCount: converted.excludedNonBcrsCount,
    invalidLocationRecordCount: converted.invalidLocationRecordCount,
    queryCount: fetched.queryCount,
    queryRadiusMeters: fetched.queryRadiusMeters,
    gridSpacingMeters: fetched.gridSpacingMeters,
    observationCount: fetched.observationCount,
    duplicateObservationCount: fetched.duplicateObservationCount,
    retrievedAt: fetched.retrievedAt,
    responseDate: fetched.responseDate,
    responseEtag: fetched.responseEtag,
  };
}

if (require.main === module) {
  fetchAndConvertRvmData()
    .then((result) => {
      console.log(
        `Converted ${result.featureCount} BCRS return points (${result.queryCount} grid calls, ${result.observationCount} observations) -> ${result.outputPath}`,
      );
    })
    .catch((err) => {
      console.error('Error:', err);
      process.exit(1);
    });
}
