import { parsePointProperties, PointsLayerSchema, type PointsLayer } from '@binwhere/core';
import type { McpPointRecord } from './types';

interface PointFeature {
  geometry: { type: string; coordinates: number[] };
  properties: Record<string, unknown>;
}

export function readMcpSnapshot(
  manifest: { generatedAt?: unknown },
  readLayer: (layer: PointsLayer) => PointFeature[],
  source: 'verified' | 'external',
) {
  const dataDate = typeof manifest.generatedAt === 'string' ? manifest.generatedAt.slice(0, 10) : 'unknown';
  const points: McpPointRecord[] = [];
  for (const channel of PointsLayerSchema.options) {
    for (const feature of readLayer(channel)) {
      const { geometry, properties } = feature;
      if (source === 'external' && (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates))) continue;
      const [lng, lat] = geometry.coordinates;
      if (source === 'external' && (typeof lat !== 'number' || typeof lng !== 'number')) continue;

      const { details, ewasteAccepts } = parsePointProperties(
        source === 'external' ? properties ?? {} : properties, channel, source,
      );
      const { name, address, postalCode, accepts, openingHours } = details;
      const donationCategories = channel === 'donation' && accepts
        ? accepts.split(',').map((item) => item.trim()).filter(Boolean)
        : undefined;
      points.push({
        channel, name, address, postalCode, lat, lng,
        ...(accepts ? { accepts } : {}),
        ...(ewasteAccepts ? { ewasteAccepts } : {}),
        ...(donationCategories ? { donationCategories } : {}),
        ...(openingHours ? { openingHours } : {}),
      });
    }
  }
  return { points, dataDate };
}
