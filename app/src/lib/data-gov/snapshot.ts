import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { POINT_LAYER_FILES, type PointsLayer } from '@binwhere/core';
import type { GeoJSONFeatureCollection } from './shared/types';

function generatedFile(file: string) {
  return join(process.cwd(), 'src', 'data', 'generated', file);
}

// The manifest's original bytes, including whitespace, define dataVersion.
export function readPointManifest() {
  return readFileSync(generatedFile('data-manifest.json'));
}

export function readPointLayer(layer: PointsLayer) {
  const path = generatedFile(POINT_LAYER_FILES[layer]);
  if (!existsSync(path)) {
    throw new Error(`[data-gov] Generated file not found: ${path}. Run "npm run prebuild" first.`);
  }
  const data = JSON.parse(readFileSync(path, 'utf8')) as GeoJSONFeatureCollection;
  return data.features;
}
