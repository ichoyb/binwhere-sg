import type { EwasteAccept, PointsLayer, PointsResponse } from '@binwhere/core';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import type { FilterSpecification, StyleSpecification } from 'maplibre-gl';

export const MAP_POINT_COLORS: Readonly<Record<PointsLayer, string>> = {
  blue_bin: '#28b8ff',
  return_point: '#20ffc0',
  ewaste: '#ffbf55',
  textile: '#cd8cff',
  donation: '#ff83b5',
};

export const MAP_LAYER_META: readonly {
  id: PointsLayer;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
}[] = [
  {
    id: 'return_point',
    label: 'BCRS Return Points',
    shortLabel: 'BCRS',
    color: MAP_POINT_COLORS.return_point,
    description: 'S$0.10 refund for marked plastic & metal drink containers (150 ml–3 L)',
  },
  {
    id: 'blue_bin',
    label: 'Blue Bins',
    shortLabel: 'Blue Bins',
    color: MAP_POINT_COLORS.blue_bin,
    description: 'Clean, dry paper, plastic, metal & glass recyclables',
  },
  {
    id: 'ewaste',
    label: 'E-Waste Points',
    shortLabel: 'E-Waste',
    color: MAP_POINT_COLORS.ewaste,
    description: 'Regulated ICT devices, power banks, batteries & lamps',
  },
  {
    id: 'textile',
    label: 'Textile Bins',
    shortLabel: 'Textile',
    color: MAP_POINT_COLORS.textile,
    description: 'Clean clothes, shoes, bags & household linen (Cloop)',
  },
  {
    id: 'donation',
    label: 'Donation Points',
    shortLabel: 'Donation',
    color: MAP_POINT_COLORS.donation,
    description: 'Charities & reuse channels for working items',
  },
];

export const ALL_POINT_LAYERS: readonly PointsLayer[] = [
  'blue_bin',
  'return_point',
  'ewaste',
  'textile',
  'donation',
];

export interface MapPointFeatureProps {
  id: string;
  layer: PointsLayer;
  name: string;
  address: string;
  /** Comma-delimited accepted kinds for ewaste points (e.g. ",ict,battery,lamp,"), empty otherwise. */
  ewasteTags: string;
}

export type MapPointsCollection = FeatureCollection<Point, MapPointFeatureProps>;

export const EMPTY_POINTS: MapPointsCollection = { type: 'FeatureCollection', features: [] };
export const EMPTY_ROUTE: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
export const EMPTY_LABELS: FeatureCollection<Point, { label: string }> = { type: 'FeatureCollection', features: [] };

export const SINGAPORE_ISLAND_CENTER: [number, number] = [103.8198, 1.3521];
export const SINGAPORE_MAX_BOUNDS: [[number, number], [number, number]] = [
  [103.55, 1.13],
  [104.12, 1.50],
];

export function pointsResponseToGeoJSON(response: PointsResponse): MapPointsCollection {
  const features: Feature<Point, MapPointFeatureProps>[] = [];
  for (const layer of ALL_POINT_LAYERS) {
    const rows = response.layers[layer];
    for (let index = 0; index < rows.length; index++) {
      const [lat, lng, name, address] = rows[index];
      const accepts = layer === 'ewaste' ? response.ewasteAccepts?.[index] : undefined;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          id: `${layer}:${index}`,
          layer,
          name,
          address,
          ewasteTags: accepts && accepts.length > 0 ? `,${accepts.join(',')},` : '',
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

export function buildPointFilter(
  visibleLayers: readonly PointsLayer[],
  ewasteFilter: EwasteAccept | 'all',
): FilterSpecification {
  if (visibleLayers.length === 0) {
    return ['==', ['get', 'layer'], '__none__'];
  }
  if (ewasteFilter === 'all' || !visibleLayers.includes('ewaste')) {
    return ['in', ['get', 'layer'], ['literal', [...visibleLayers]]];
  }
  const nonEwaste = visibleLayers.filter((l) => l !== 'ewaste');
  const ewasteMatch: FilterSpecification = ewasteFilter === 'all_regulated'
    ? ['all', ['==', ['get', 'layer'], 'ewaste'], ['>=', ['index-of', ',all_regulated,', ['get', 'ewasteTags']], 0]]
    : [
        'all',
        ['==', ['get', 'layer'], 'ewaste'],
        [
          'any',
          ['>=', ['index-of', `,${ewasteFilter},`, ['get', 'ewasteTags']], 0],
          ['>=', ['index-of', ',all_regulated,', ['get', 'ewasteTags']], 0],
        ],
      ];

  if (nonEwaste.length === 0) {
    return ewasteMatch;
  }
  return [
    'any',
    ['in', ['get', 'layer'], ['literal', nonEwaste]],
    ewasteMatch,
  ];
}

/**
 * Web MapLibre GL JS style mirroring mobile/src/map/style.ts (BinWhere dark 3D theme)
 * using the self-hosted PMTiles basemap, trees, country mask, sprites and glyphs.
 */
export function createBinWhereWebMapStyle(origin: string): StyleSpecification {
  const assetBase = `${origin}/map-assets`;
  const pointColorExpr = [
    'match',
    ['get', 'layer'],
    'blue_bin', MAP_POINT_COLORS.blue_bin,
    'return_point', MAP_POINT_COLORS.return_point,
    'ewaste', MAP_POINT_COLORS.ewaste,
    'textile', MAP_POINT_COLORS.textile,
    'donation', MAP_POINT_COLORS.donation,
    '#ffffff',
  ];

  return {
    version: 8,
    name: 'BinWhere Web 3D',
    glyphs: `${assetBase}/fonts/{fontstack}/{range}.pbf`,
    sprite: `${assetBase}/sprite`,
    light: {
      anchor: 'viewport',
      color: '#d9e3ff',
      intensity: 0.75,
      position: [1.5, 250, 55],
    },
    sources: {
      basemap: {
        type: 'vector',
        url: `pmtiles://${assetBase}/basemap.pmtiles`,
        attribution: '© OpenStreetMap contributors',
      },
      trees: {
        type: 'vector',
        url: `pmtiles://${assetBase}/trees.pmtiles`,
        attribution: '© OpenStreetMap contributors',
      },
      'country-mask': {
        type: 'geojson',
        data: `${assetBase}/country-mask.geojson`,
      },
      points: {
        type: 'geojson',
        data: EMPTY_POINTS,
        tolerance: 0.25,
      },
      route: {
        type: 'geojson',
        data: EMPTY_ROUTE,
        tolerance: 0,
      },
      destination: {
        type: 'geojson',
        data: EMPTY_LABELS,
      },
      user: {
        type: 'geojson',
        data: EMPTY_LABELS,
      },
      distance: {
        type: 'geojson',
        data: EMPTY_LABELS,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': '#030b17' },
      },
      {
        id: 'land',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'earth',
        paint: {
          'fill-color': ['interpolate', ['linear'], ['zoom'], 11, '#1b3447', 14, '#102238'],
          'fill-outline-color': ['interpolate', ['linear'], ['zoom'], 11, '#4c7183', 14, '#2c536e'],
        },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'water',
        paint: { 'fill-color': '#030b17' },
      },
      {
        id: 'coast-halo',
        type: 'line',
        source: 'basemap',
        'source-layer': 'earth',
        filter: ['==', ['geometry-type'], 'Polygon'],
        maxzoom: 12,
        paint: {
          'line-color': '#659bb3',
          'line-width': 2.4,
          'line-blur': 0.6,
          'line-opacity': 0.65,
        },
      },
      {
        id: 'country-mask',
        type: 'fill',
        source: 'country-mask',
        maxzoom: 12,
        paint: { 'fill-color': '#030b17' },
      },
      {
        id: 'park',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'landuse',
        minzoom: 11,
        filter: [
          'in',
          'kind',
          'park',
          'forest',
          'nature_reserve',
          'wood',
          'grass',
          'grassland',
          'garden',
          'meadow',
          'village_green',
          'scrub',
        ],
        paint: {
          'fill-color': '#16362d',
          'fill-outline-color': '#204538',
        },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'basemap',
        'source-layer': 'roads',
        minzoom: 12,
        filter: ['in', 'kind', 'highway', 'major_road', 'minor_road', 'path'],
        paint: {
          'line-color': '#172538',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 18, 10],
        },
      },
      {
        id: 'osm-trees',
        type: 'symbol',
        source: 'trees',
        'source-layer': 'trees',
        minzoom: 15,
        layout: {
          'icon-image': 'tree',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 15, 0.3, 18, 0.8],
          'icon-pitch-alignment': 'map',
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
        },
      },
      {
        id: 'road-major-glow',
        type: 'line',
        source: 'basemap',
        'source-layer': 'roads',
        minzoom: 12,
        filter: ['in', 'kind', 'highway', 'major_road'],
        paint: {
          'line-color': '#b3a47d',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 13],
          'line-blur': 4,
          'line-opacity': 0.2,
        },
      },
      {
        id: 'road-major',
        type: 'line',
        source: 'basemap',
        'source-layer': 'roads',
        minzoom: 12,
        filter: ['in', 'kind', 'highway', 'major_road'],
        paint: {
          'line-color': '#56616b',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.4, 18, 2.3],
        },
      },
      {
        id: 'road-path',
        type: 'line',
        source: 'basemap',
        'source-layer': 'roads',
        minzoom: 15,
        filter: ['==', 'kind', 'path'],
        paint: {
          'line-color': '#46584d',
          'line-width': 0.7,
        },
      },
      {
        id: 'building-footprints',
        type: 'fill',
        source: 'basemap',
        'source-layer': 'buildings',
        minzoom: 14,
        filter: ['!=', ['geometry-type'], 'Point'],
        paint: {
          'fill-color': '#213a50',
          'fill-outline-color': '#344f64',
        },
      },
      {
        id: 'building-3d',
        type: 'fill-extrusion',
        source: 'basemap',
        'source-layer': 'buildings',
        minzoom: 14,
        filter: ['all', ['has', 'height'], ['>', ['get', 'height'], 0], ['!=', ['geometry-type'], 'Point']],
        paint: {
          'fill-extrusion-color': '#667889',
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-pattern': 'windows',
        },
      },
      {
        id: 'building-roof',
        type: 'fill-extrusion',
        source: 'basemap',
        'source-layer': 'buildings',
        minzoom: 14,
        filter: ['all', ['has', 'height'], ['>', ['get', 'height'], 0], ['!=', ['geometry-type'], 'Point']],
        paint: {
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-base': ['get', 'height'],
          'fill-extrusion-color': '#344557',
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': false,
        },
      },
      {
        id: 'road-names',
        type: 'symbol',
        source: 'basemap',
        'source-layer': 'roads',
        minzoom: 15,
        filter: ['has', 'name'],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 12,
          'text-max-angle': 30,
          'text-padding': 8,
        },
        paint: {
          'text-color': '#a6b4c0',
          'text-halo-color': '#071321',
          'text-halo-width': 1.5,
        },
      },
      {
        id: 'point-outer-glow',
        type: 'circle',
        source: 'points',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 4, 14, 9, 16, 11],
          'circle-color': pointColorExpr as never,
          'circle-blur': 1,
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.08, 14, 0.18],
        },
      },
      {
        id: 'point-glow',
        type: 'circle',
        source: 'points',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 14, 5.5, 16, 7],
          'circle-color': pointColorExpr as never,
          'circle-blur': 0.8,
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.12, 14, 0.3],
        },
      },
      {
        id: 'point-core',
        type: 'circle',
        source: 'points',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.4, 11, 2.0, 13, 3.0, 14, 4.4, 16, 5.6],
          'circle-color': pointColorExpr as never,
          'circle-opacity': 0.96,
          'circle-stroke-color': '#030b17',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 1],
        },
      },
      {
        id: 'route-glow',
        type: 'line',
        source: 'route',
        paint: {
          'line-color': '#20ffc0',
          'line-width': 14,
          'line-opacity': 0.32,
          'line-blur': 7,
        },
      },
      {
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#b0ffdc',
          'line-width': 3.2,
        },
      },
      {
        id: 'destination-halo',
        type: 'circle',
        source: 'destination',
        paint: {
          'circle-radius': 15,
          'circle-color': '#20ffc0',
          'circle-opacity': 0.22,
          'circle-stroke-color': '#20ffc0',
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': 0.8,
        },
      },
      {
        id: 'destination-icon',
        type: 'symbol',
        source: 'destination',
        layout: {
          'icon-image': 'destination',
          'icon-allow-overlap': true,
        },
      },
      {
        id: 'user-icon',
        type: 'symbol',
        source: 'user',
        layout: {
          'icon-image': 'user',
          'icon-allow-overlap': true,
        },
      },
      {
        id: 'distance-bubble',
        type: 'symbol',
        source: 'distance',
        layout: {
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 13,
          'text-allow-overlap': true,
          'icon-image': 'bubble',
          'icon-text-fit': 'both',
          'icon-text-fit-padding': [4, 8, 4, 8],
          'icon-allow-overlap': true,
        },
        paint: {
          'text-color': '#e1ffea',
        },
      },
    ],
  };
}

export function routeMidpoint(coordinates: readonly [number, number][]): [number, number] {
  if (coordinates.length === 0) return SINGAPORE_ISLAND_CENTER;
  if (coordinates.length === 1) return coordinates[0];
  let total = 0;
  const lengths: number[] = [];
  for (let i = 1; i < coordinates.length; i++) {
    const dx = coordinates[i][0] - coordinates[i - 1][0];
    const dy = coordinates[i][1] - coordinates[i - 1][1];
    const len = Math.hypot(dx, dy);
    lengths.push(len);
    total += len;
  }
  if (total === 0) return coordinates[0];
  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (acc + lengths[i] >= half) {
      const ratio = lengths[i] === 0 ? 0 : (half - acc) / lengths[i];
      return [
        coordinates[i][0] + (coordinates[i + 1][0] - coordinates[i][0]) * ratio,
        coordinates[i][1] + (coordinates[i + 1][1] - coordinates[i][1]) * ratio,
      ];
    }
    acc += lengths[i];
  }
  return coordinates[coordinates.length - 1];
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
