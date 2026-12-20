/**
 * Explicitly refresh the versioned production GeoJSON snapshot.
 *
 * Fetch all sources into staging, then validate and publish one complete data
 * version for review. Fetch or validation failures leave the selected snapshot
 * and build inputs unchanged. Application builds never run this operation.
 *
 * Usage: npx tsx scripts/build-geo-data.ts
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import { DatasetClient } from '../src/lib/data-gov/api/dataset-client';
import { HttpClient } from '../src/lib/data-gov/api/http-client';
import { API_URLS, DATASET_IDS } from '../src/lib/data-gov/shared/constants';
import type { DatasetMetadata, GeoJSONFeatureCollection } from '../src/lib/data-gov/shared/types';
import {
  fetchAndConvertReusechannels,
  NEA_REUSE_API_URL,
} from './convert-reusechannels-data';
import {
  BCRS_LOCATOR_URL,
  BCRS_MAP_API_BASE_URL,
  fetchAndConvertRvmData,
} from './convert-rvm-data';
import {
  fetchAndConvertTextileData,
  TEXTILE_API_URL,
  TEXTILE_SOURCE_URL,
} from './convert-textile-data';
import {
  GEO_DATA_POLICIES,
  type GeoDataQualityPolicy,
  sha256,
  validateGeoData,
} from './geo-data-quality';
import { publishGeoSnapshot, type GeoDataManifest } from './geo-data-snapshot';
import { convertEwasteData } from './convert-ewaste-data';

const STAGING_DIR = path.join(
  __dirname,
  '..',
  'src',
  'data',
  `.generated-staging-${process.pid}`,
);

interface DatasetConfig {
  id: string;
  outputFile: string;
  label: string;
  manifestKey: 'recyclingBins' | 'ewaste';
  policy: GeoDataQualityPolicy;
}

const DATASETS: DatasetConfig[] = [
  {
    id: DATASET_IDS.RECYCLING_BINS,
    outputFile: 'recycling-bins.json',
    label: 'Recycling Bins (Blue Bins)',
    manifestKey: 'recyclingBins',
    policy: GEO_DATA_POLICIES.recyclingBins,
  },
  {
    id: DATASET_IDS.EWASTE_RECYCLING_POINTS,
    outputFile: 'ewaste-recycling-points.json',
    label: 'E-Waste Recycling Points',
    manifestKey: 'ewaste',
    policy: GEO_DATA_POLICIES.ewaste,
  },
];

function writeGeoJson(outputFile: string, geojson: GeoJSONFeatureCollection): string {
  const content = JSON.stringify(geojson);
  fs.writeFileSync(path.join(STAGING_DIR, outputFile), content);
  return sha256(content);
}

function fileSha256(outputPath: string): string {
  return sha256(fs.readFileSync(outputPath, 'utf-8'));
}

function logOutput(featureCount: number, outputPath: string, startedAt: number): void {
  const fileSizeKB = (fs.statSync(outputPath).size / 1024).toFixed(0);
  const elapsed = ((Date.now() - startedAt) / 1_000).toFixed(1);
  console.log(`  -> ${featureCount} features, ${fileSizeKB} KB, ${elapsed}s\n`);
}

function dataGovManifestEntry(
  dataset: DatasetConfig,
  metadata: DatasetMetadata,
  featureCount: number,
  retrievedAt: string,
  contentSha256: string,
): GeoDataManifest['datasets']['recyclingBins'] {
  return {
    outputFile: dataset.outputFile,
    sourceUrl: `${API_URLS.DATASET_METADATA}/datasets/${dataset.id}/metadata`,
    publisher: metadata.managedBy,
    sourceMode: 'build-fetch',
    retrievedAt,
    upstreamUpdatedAt: metadata.lastUpdatedAt,
    coverageStart: metadata.coverageStart ?? null,
    featureCount,
    minimumFeatureCount: dataset.policy.minimumFeatureCount,
    sha256: contentSha256,
  };
}

async function buildAllData(): Promise<GeoDataManifest> {
  const http = new HttpClient({ timeoutMs: 60_000, maxRetries: 3 });
  const client = new DatasetClient(http);
  const dataGovEntries = {} as Pick<GeoDataManifest['datasets'], 'recyclingBins' | 'ewaste'>;

  for (const dataset of DATASETS) {
    console.log(`[build-geo-data] Downloading: ${dataset.label} (${dataset.id})`);
    const startedAt = Date.now();
    const metadata = await client.getMetadata(dataset.id);
    const geojson = await client.getGeoJSON(dataset.id);
    validateGeoData(geojson, dataset.policy);

    const ewaste = dataset.manifestKey === 'ewaste' ? convertEwasteData(geojson) : null;
    const output = ewaste ? ewaste.geojson : geojson;
    const contentSha256 = writeGeoJson(dataset.outputFile, output);
    const outputPath = path.join(STAGING_DIR, dataset.outputFile);
    const retrievedAt = new Date().toISOString();
    dataGovEntries[dataset.manifestKey] = {
      ...dataGovManifestEntry(dataset, metadata, output.features.length, retrievedAt, contentSha256),
      ...(ewaste && {
        sourceRecordCount: ewaste.sourceRecordCount,
        excludedCollectionDriveCount: ewaste.excludedCollectionDriveCount,
      }),
    };
    logOutput(output.features.length, outputPath, startedAt);
  }

  console.log('[build-geo-data] Fetching Cloop / recycle.gov.sg Textile Bins...');
  const textileStartedAt = Date.now();
  const textile = await fetchAndConvertTextileData(STAGING_DIR);
  logOutput(textile.featureCount, textile.outputPath, textileStartedAt);

  console.log('[build-geo-data] Downloading NEA Reuse Channels (data.gov.sg)...');
  const reuseStartedAt = Date.now();
  const reuse = await fetchAndConvertReusechannels(STAGING_DIR, client);
  logOutput(reuse.featureCount, reuse.outputPath, reuseStartedAt);

  console.log('[build-geo-data] Fetching BCRS Return Points (recycle.gov.sg)...');
  const returnPointsStartedAt = Date.now();
  const returnPoints = await fetchAndConvertRvmData(STAGING_DIR);
  logOutput(returnPoints.featureCount, returnPoints.outputPath, returnPointsStartedAt);

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    datasets: {
      ...dataGovEntries,
      textile: {
        outputFile: path.basename(textile.outputPath),
        sourceUrl: TEXTILE_SOURCE_URL,
        sourceApiUrl: TEXTILE_API_URL,
        publisher: 'Cloop / recycle.gov.sg',
        sourceMode: 'build-fetch',
        retrievedAt: textile.retrievedAt,
        upstreamUpdatedAt: null,
        snapshotCapturedAt: textile.snapshotCapturedAt,
        maximumAgeDays: textile.maximumAgeDays,
        featureCount: textile.featureCount,
        minimumFeatureCount: GEO_DATA_POLICIES.textile.minimumFeatureCount,
        queryCount: textile.queryCount,
        queryRadiusMeters: textile.queryRadiusMeters,
        gridSpacingMeters: textile.gridSpacingMeters,
        observationCount: textile.observationCount,
        duplicateObservationCount: textile.duplicateObservationCount,
        responseDate: textile.responseDate,
        responseEtag: textile.responseEtag,
        sha256: fileSha256(textile.outputPath),
      },
      reuseChannels: {
        outputFile: path.basename(reuse.outputPath),
        sourceUrl: NEA_REUSE_API_URL,
        publisher: reuse.sourceOwner,
        sourceMode: 'build-fetch',
        retrievedAt: reuse.retrievedAt,
        upstreamUpdatedAt: reuse.sourceUpdatedAt,
        coverageStart: reuse.sourcePublishedAt,
        featureCount: reuse.featureCount,
        minimumFeatureCount: GEO_DATA_POLICIES.reuseChannels.minimumFeatureCount,
        sha256: fileSha256(reuse.outputPath),
      },
      returnPoints: {
        outputFile: path.basename(returnPoints.outputPath),
        sourceUrl: BCRS_LOCATOR_URL,
        sourceApiUrl: BCRS_MAP_API_BASE_URL,
        publisher: 'Beverage Container Return Scheme / recycle.gov.sg',
        sourceMode: 'build-fetch',
        retrievedAt: returnPoints.retrievedAt,
        upstreamUpdatedAt: null,
        featureCount: returnPoints.featureCount,
        minimumFeatureCount: GEO_DATA_POLICIES.returnPoints.minimumFeatureCount,
        sourceRecordCount: returnPoints.sourceRecordCount,
        invalidLocationRecordCount: returnPoints.invalidLocationRecordCount,
        queryCount: returnPoints.queryCount,
        queryRadiusMeters: returnPoints.queryRadiusMeters,
        gridSpacingMeters: returnPoints.gridSpacingMeters,
        observationCount: returnPoints.observationCount,
        duplicateObservationCount: returnPoints.duplicateObservationCount,
        machineStatusIncluded: false,
        responseDate: returnPoints.responseDate,
        responseEtag: returnPoints.responseEtag,
        sha256: fileSha256(returnPoints.outputPath),
      },
    },
  };
}

async function main(): Promise<void> {
  console.log('[build-geo-data] Refreshing the versioned data snapshot...\n');

  fs.rmSync(STAGING_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGING_DIR, { recursive: true });

  try {
    const manifest = await buildAllData();
    fs.writeFileSync(
      path.join(STAGING_DIR, 'data-manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    const version = publishGeoSnapshot(STAGING_DIR);
    console.log(`[build-geo-data] Verified candidate snapshot: ${version}`);
    console.log('[build-geo-data] Review and commit app/data/geo-snapshot before release.');
  } finally {
    fs.rmSync(STAGING_DIR, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('[build-geo-data] Fatal error:', error);
  process.exit(1);
});
