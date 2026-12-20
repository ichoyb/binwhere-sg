import type { EwasteAccept, PointsLayer } from '@binwhere/core';
import rawStats from '@/data/planning-area-stats.json';

export interface AreaPointSampleBcrs {
  name: string;
  address: string;
  hours: string;
  is24h: boolean;
  lat: number;
  lng: number;
}

export interface AreaPointSampleEwaste {
  name: string;
  address: string;
  accepts: string;
  acceptsIct: boolean;
  lat: number;
  lng: number;
}

export interface AreaPointSampleTextile {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface AreaPointSampleDonation {
  name: string;
  address: string;
  accepts: string;
  lat: number;
  lng: number;
}

export interface PlanningAreaStat {
  code: string;
  slug: string;
  name: string;
  zhName: string;
  region: string;
  lat: number;
  lng: number;
  areaKm2: number;
  counts: {
    blueBins: number;
    returnPoints: number;
    returnPoints24h: number;
    ewaste: number;
    ewasteIct: number;
    ewasteBattery: number;
    ewasteLamp: number;
    ewasteAllRegulated: number;
    textile: number;
    donation: number;
    total: number;
  };
  rates: {
    returnPoints24hPct: number;
    ewasteIctPct: number;
    blueBinsPerKm2: number;
    returnPointsPerKm2: number;
    ewastePerKm2: number;
    totalPerKm2: number;
  };
  proximity: {
    anchorMode: 'blue_bins' | 'land_grid_200m';
    anchorCount: number;
    medianBcrsM: number;
    p90BcrsM: number;
    bcrsWithin400mPct: number;
    bcrsWithin800mPct: number;
    medianBcrs24hM: number;
    bcrs24hWithin800mPct: number;
    medianEwasteM: number;
    medianEwasteIctM: number;
    ewasteIctWithin800mPct: number;
    medianTextileM: number;
    textileWithin800mPct: number;
  };
  ranks: {
    totalPoints: number;
    returnPoints: number;
    bcrsDensity: number;
    bcrsProximity: number;
    ewasteIctProximity: number;
  };
  samples: {
    returnPoints: AreaPointSampleBcrs[];
    ewaste: AreaPointSampleEwaste[];
    textile: AreaPointSampleTextile[];
    donation: AreaPointSampleDonation[];
  };
}

export interface IslandRecyclingSummary {
  totalPoints: number;
  blueBins: number;
  returnPoints: number;
  returnPoints24h: number;
  returnPoints24hPct: number;
  ewaste: number;
  ewasteIct: number;
  ewasteIctPct: number;
  textile: number;
  donation: number;
  outside32Areas: {
    blue: number;
    bcrs: number;
    ewaste: number;
    textile: number;
    donation: number;
  };
  estateAnchorCount: number;
  medianBcrsM: number;
  bcrsWithin400mPct: number;
  bcrsWithin800mPct: number;
  medianBcrs24hM: number;
  medianEwasteM: number;
  medianEwasteIctM: number;
  medianTextileM: number;
}

export interface PlanningAreaStatsFile {
  generatedFromDataVersion: string;
  snapshotGeneratedAt: string;
  uraBoundaryDatasetId: string;
  uraBoundaryLicence: string;
  islandSummary: IslandRecyclingSummary;
  areas: PlanningAreaStat[];
}

export const PLANNING_AREA_STATS = rawStats as PlanningAreaStatsFile;

export function getAreaStatBySlug(slug: string): PlanningAreaStat | undefined {
  return PLANNING_AREA_STATS.areas.find((a) => a.slug === slug);
}

export function getAreaStatByCode(code: string): PlanningAreaStat | undefined {
  return PLANNING_AREA_STATS.areas.find((a) => a.code === code);
}

export function getEligibleIslandPointCount(
  mapQuery: { layer: PointsLayer; ewaste?: EwasteAccept } | null,
): number | null {
  if (!mapQuery) return null;
  const s = PLANNING_AREA_STATS.islandSummary;
  if (mapQuery.layer === 'blue_bin') return s.blueBins;
  if (mapQuery.layer === 'return_point') return s.returnPoints;
  if (mapQuery.layer === 'textile') return s.textile;
  if (mapQuery.layer === 'donation') return s.donation;
  if (mapQuery.layer === 'ewaste') {
    if (mapQuery.ewaste === 'ict') return s.ewasteIct;
    return s.ewaste;
  }
  return null;
}

export function buildMapHref(mapQuery: { layer: PointsLayer; ewaste?: EwasteAccept }): string {
  const params = new URLSearchParams({ layer: mapQuery.layer });
  if (mapQuery.ewaste) params.set('ewaste', mapQuery.ewaste);
  return `/map?${params.toString()}`;
}
