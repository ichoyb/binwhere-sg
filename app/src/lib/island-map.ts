import {
  EWASTE_ITEM_KINDS, PLANNING_AREAS, getPlanningArea, isEwasteItemKind,
  type EwasteAccept, type PointsLayer, type PointsResponse, type ResultDestinationQuery,
} from '@binwhere/core';
import { ALL_POINT_LAYERS, MAP_LAYER_META } from './web-map-style';

export interface MapOrigin {
  lat: number;
  lng: number;
  label: string;
}

export interface SelectedPoint {
  id: string;
  layer: PointsLayer;
  name: string;
  address: string;
  lat: number;
  lng: number;
  ewasteAccepts: EwasteAccept[];
}

export type SearchHit = {
  key: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
} & (
  | { kind: 'area'; areaCode: string }
  | { kind: 'point'; layer: PointsLayer; point: SelectedPoint }
);

function parseLayerParam(raw: string | null): PointsLayer[] {
  if (!raw) return [...ALL_POINT_LAYERS];
  const requested = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is PointsLayer => (ALL_POINT_LAYERS as readonly string[]).includes(s));
  return requested.length > 0 ? requested : [...ALL_POINT_LAYERS];
}

function parseEwasteParam(raw: string | null): EwasteAccept | 'all' {
  if (!raw) return 'all';
  const valid: readonly (EwasteAccept | 'all')[] = ['all', 'ict', 'battery', 'lamp', 'non_regulated', 'all_regulated'];
  return (valid as readonly string[]).includes(raw) ? (raw as EwasteAccept | 'all') : 'all';
}

export function parseMapParams(params: Pick<URLSearchParams, 'get'>) {
  return {
    initialArea: getPlanningArea(params.get('area')?.toUpperCase() ?? ''),
    initialLayers: parseLayerParam(params.get('layer')),
    initialEwaste: parseEwasteParam(params.get('ewaste')),
  };
}

// The public map accepts only layer and e-waste filters, never an origin or a donation category.
export function destinationMapHref({ channel, itemKind }: ResultDestinationQuery): string | null {
  switch (channel) {
    case 'blue_bin':
    case 'return_point':
    case 'textile':
    case 'donation':
      return `/map?layer=${channel}`;
    case 'ewaste_battery': return '/map?layer=ewaste&ewaste=battery';
    case 'lighting': return '/map?layer=ewaste&ewaste=lamp';
    case 'ewaste': {
      const kind = itemKind ?? 'ict_equipment';
      if (!isEwasteItemKind(kind)) return null;
      const accept = EWASTE_ITEM_KINDS[kind];
      if (accept === 'large_appliance' || accept === 'electric_mobility') return null;
      return `/map?layer=ewaste&ewaste=${accept}`;
    }
  }
}

export function parseEwasteTags(tags: string): EwasteAccept[] {
  if (!tags) return [];
  return tags.split(',').filter(Boolean) as EwasteAccept[];
}

export function toggleLayer(layers: readonly PointsLayer[], layer: PointsLayer): PointsLayer[] {
  return layers.includes(layer) ? layers.filter((item) => item !== layer) : [...layers, layer];
}

export function searchMap(searchQuery: string, pointsData: PointsResponse | null): SearchHit[] {
  const q = searchQuery.trim().toLowerCase();
  if (q.length < 2) return [];
  const results: SearchHit[] = [];

  for (const area of PLANNING_AREAS) {
    if (
      area.names.en.toLowerCase().includes(q) ||
      area.names.zh.includes(q) ||
      area.code.toLowerCase() === q
    ) {
      results.push({
        kind: 'area',
        key: `area:${area.code}`,
        title: area.names.en,
        subtitle: `${area.names.zh} · Planning Area`,
        lat: area.lat,
        lng: area.lng,
        areaCode: area.code,
      });
    }
  }

  if (pointsData) {
    // Search priority: Return Points & E-Waste & Textile & Donation before dense Blue Bins
    const order: PointsLayer[] = ['return_point', 'ewaste', 'textile', 'donation', 'blue_bin'];
    for (const layer of order) {
      const rows = pointsData.layers[layer];
      for (let i = 0; i < rows.length; i++) {
        if (results.length >= 10) break;
        const [lat, lng, name, address] = rows[i];
        if (name.toLowerCase().includes(q) || address.toLowerCase().includes(q)) {
          const accepts = layer === 'ewaste' ? (pointsData.ewasteAccepts?.[i] ?? []) : [];
          results.push({
            kind: 'point',
            key: `${layer}:${i}`,
            title: name,
            subtitle: address || MAP_LAYER_META.find((m) => m.id === layer)?.label || layer,
            lat,
            lng,
            layer,
            point: {
              id: `${layer}:${i}`,
              layer,
              name,
              address,
              lat,
              lng,
              ewasteAccepts: accepts,
            },
          });
        }
      }
      if (results.length >= 10) break;
    }
  }
  return results.slice(0, 10);
}
