import { createHash } from 'node:crypto';
import { parsePointProperties, PointsLayerSchema, type PointsResponse } from '@binwhere/core';
import { readPointLayer, readPointManifest } from './data-gov/snapshot';

let cached: PointsResponse | undefined;

export function getPointsData(): PointsResponse {
  if (cached) return cached;

  const dataVersion = createHash('sha256').update(readPointManifest()).digest('hex');
  const layers: PointsResponse['layers'] = {
    blue_bin: [],
    return_point: [],
    ewaste: [],
    textile: [],
    donation: [],
  };
  const ewasteAccepts: NonNullable<PointsResponse['ewasteAccepts']> = [];

  for (const layer of PointsLayerSchema.options) {
    layers[layer] = readPointLayer(layer).map((feature) => {
      const [lng, lat] = feature.geometry.coordinates;
      const point = parsePointProperties(feature.properties, layer);
      if (point.ewasteAccepts) ewasteAccepts.push(point.ewasteAccepts);
      return [lat, lng, point.details.name, point.details.address];
    });
  }

  cached = { dataVersion, layers, ewasteAccepts };
  return cached;
}
