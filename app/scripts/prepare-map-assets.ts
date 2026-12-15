import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

export const MOBILE_MAP_ASSETS_DIR = path.join(__dirname, '..', '..', 'mobile', 'assets', 'map-assets');
export const WEB_MAP_ASSETS_DIR = path.join(__dirname, '..', 'public', 'map-assets-files');
export const MAPLIBRE_WORKER_SOURCE = path.join(
  __dirname,
  '..',
  'node_modules',
  'maplibre-gl',
  'dist',
  'maplibre-gl-worker.mjs',
);
export const MAPLIBRE_WORKER_FILE = 'maplibre-gl-worker.mjs';

/**
 * Exact web-served subset of the pinned offline map assets.
 * Keeping an explicit allowlist prevents arbitrary files from entering the Web bundle.
 */
export const WEB_MAP_ASSET_FILES = [
  'basemap.pmtiles',
  'trees.pmtiles',
  'country-mask.geojson',
  'sprite.json',
  'sprite.png',
  'sprite@2x.json',
  'sprite@2x.png',
  'fonts/Noto Sans Regular/0-255.pbf',
  'fonts/Noto Sans Regular/8192-8447.pbf',
  'FONT-LICENSE.txt',
] as const;

const MANIFEST_VERIFIED_FILES = [
  'basemap.pmtiles',
  'trees.pmtiles',
  'country-mask.geojson',
] as const;

interface MapAssetsManifest {
  generatedAt: string;
  files: Record<string, { sha256: string; bytes: number }>;
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function readManifest(sourceDir: string): MapAssetsManifest {
  const raw = fs.readFileSync(path.join(sourceDir, 'manifest.json'), 'utf8');
  return JSON.parse(raw) as MapAssetsManifest;
}

function verifyFilesAgainstManifest(targetDir: string, manifest: MapAssetsManifest, requireWorker = false): void {
  for (const relPath of WEB_MAP_ASSET_FILES) {
    const fullPath = path.join(targetDir, relPath);
    assert.ok(fs.existsSync(fullPath), `Missing map asset: ${relPath}`);
  }
  if (requireWorker) {
    const workerPath = path.join(targetDir, MAPLIBRE_WORKER_FILE);
    assert.ok(fs.existsSync(workerPath), `Missing MapLibre worker: ${MAPLIBRE_WORKER_FILE}`);
    assert.equal(
      sha256(fs.readFileSync(workerPath)),
      sha256(fs.readFileSync(MAPLIBRE_WORKER_SOURCE)),
      'MapLibre worker digest mismatch',
    );
  }
  for (const relPath of MANIFEST_VERIFIED_FILES) {
    const expected = manifest.files[relPath];
    assert.ok(expected?.sha256, `Manifest missing digest for ${relPath}`);
    const bytes = fs.readFileSync(path.join(targetDir, relPath));
    assert.equal(sha256(bytes), expected.sha256, `Map asset SHA256 mismatch: ${relPath}`);
  }
}

export function prepareWebMapAssets(
  sourceDir = MOBILE_MAP_ASSETS_DIR,
  outputDir = WEB_MAP_ASSETS_DIR,
): string {
  const manifest = readManifest(sourceDir);
  verifyFilesAgainstManifest(sourceDir, manifest, false);
  assert.ok(fs.existsSync(MAPLIBRE_WORKER_SOURCE), `Missing MapLibre worker source: ${MAPLIBRE_WORKER_SOURCE}`);

  const staging = `${outputDir}.staging-${process.pid}`;
  fs.mkdirSync(staging, { recursive: true });
  try {
    for (const relPath of WEB_MAP_ASSET_FILES) {
      const dest = path.join(staging, relPath);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(sourceDir, relPath), dest);
    }
    fs.copyFileSync(MAPLIBRE_WORKER_SOURCE, path.join(staging, MAPLIBRE_WORKER_FILE));
    verifyFilesAgainstManifest(staging, manifest, true);
    fs.rmSync(outputDir, { recursive: true, force: true });
    fs.renameSync(staging, outputDir);
    return manifest.generatedAt;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

export function verifyPackagedWebMapAssets(
  sourceDir = MOBILE_MAP_ASSETS_DIR,
  packagedDir = path.join(__dirname, '..', '.next', 'deploy', 'app', 'public', 'map-assets-files'),
): string {
  const manifest = readManifest(sourceDir);
  verifyFilesAgainstManifest(packagedDir, manifest, true);
  return manifest.generatedAt;
}

if (require.main === module) {
  const command = process.argv[2] ?? 'prepare';
  if (command === 'prepare') {
    console.log(`[map-assets] Staged verified web map assets (${prepareWebMapAssets()})`);
  } else if (command === 'verify-package') {
    console.log(`[map-assets] Verified packaged web map assets (${verifyPackagedWebMapAssets()})`);
  } else {
    throw new Error('Expected prepare-map-assets.ts prepare | verify-package');
  }
}
