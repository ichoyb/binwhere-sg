import {
  ALBA_COLLECTION_URL,
  DONATION_CATEGORIES,
  EWASTE_ITEM_KINDS,
  isDonationItemKind,
  isEwasteItemKind,
  isSingaporeCoordinates,
  PLANNING_AREAS,
  SITE_URL,
  type DonationItemKind,
  type EwasteAccept,
  type EwasteItemKind,
  type ItemKind,
  type NearbyChannel,
  type PlanningArea,
} from '@binwhere/core';
import type {
  FindPointsInput,
  FindPointsOutput,
  FoundPoint,
  LocationPrecision,
  McpPointRecord,
} from './types';

const VALID_CHANNELS = new Set<NearbyChannel>([
  'blue_bin',
  'return_point',
  'ewaste',
  'ewaste_battery',
  'lighting',
  'textile',
  'donation',
]);

const AREA_ALIASES: Readonly<Record<string, string>> = {
  amk: 'AM',
  cck: 'CK',
  je: 'JE',
  jw: 'JW',
  bt: 'BT',
  bp: 'BP',
  bb: 'BK',
  bm: 'BM',
  tp: 'TP',
  pr: 'PR',
  pg: 'PG',
  sk: 'SE',
  qt: 'QT',
  rv: 'RV',
  mp: 'MP',
  wd: 'WD',
  ys: 'YS',
  sb: 'SB',
};

// Matches the iOS app's radius ladder: 1 km first, then 5 km, then nearest-point fallback.
const PRIMARY_RADIUS_KM = 1;
const EXPANDED_RADIUS_KM = 5;
const FALLBACK_MAX_POINTS = 3;

const EARTH_RADIUS_KM = 6371;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function roundKm(km: number): number {
  return Math.round(km * 100) / 100;
}

interface Centroid {
  lat: number;
  lng: number;
}

export interface PostalIndex {
  exact: Map<string, Centroid>;
  sector: Map<string, Centroid>;
}

interface Accumulator {
  latSum: number;
  lngSum: number;
  count: number;
}

function addAccum(map: Map<string, Accumulator>, key: string, lat: number, lng: number): void {
  const existing = map.get(key);
  if (existing) {
    existing.latSum += lat;
    existing.lngSum += lng;
    existing.count += 1;
  } else {
    map.set(key, { latSum: lat, lngSum: lng, count: 1 });
  }
}

function finalizeCentroids(map: Map<string, Accumulator>): Map<string, Centroid> {
  const out = new Map<string, Centroid>();
  for (const [key, acc] of map) {
    out.set(key, { lat: acc.latSum / acc.count, lng: acc.lngSum / acc.count });
  }
  return out;
}

function extractPostalCode(point: McpPointRecord): string | null {
  const direct = point.postalCode.trim();
  if (/^\d{6}$/.test(direct)) return direct;
  const addrMatch = point.address.match(/\b(\d{6})\b/);
  return addrMatch ? addrMatch[1] : null;
}

export function buildPostalIndex(points: readonly McpPointRecord[]): PostalIndex {
  const exactAcc = new Map<string, Accumulator>();
  const sectorAcc = new Map<string, Accumulator>();

  for (const point of points) {
    const postal = extractPostalCode(point);
    if (!postal) continue;
    addAccum(exactAcc, postal, point.lat, point.lng);
    addAccum(sectorAcc, postal.slice(0, 2), point.lat, point.lng);
  }

  return {
    exact: finalizeCentroids(exactAcc),
    sector: finalizeCentroids(sectorAcc),
  };
}

function parsePostalInput(raw: string): string | null {
  const stripped = raw
    .trim()
    .replace(/^(?:singapore|sg|s)\s*/i, '')
    .trim();
  return /^\d{6}$/.test(stripped) ? stripped : null;
}

type ResolvedLocation =
  | { ok: true; lat: number; lng: number; label: string; precision: LocationPrecision; note?: string }
  | { ok: false; error: string };

function resolveAreaName(raw: string): ResolvedLocation {
  const query = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const aliasCode = AREA_ALIASES[query];
  if (aliasCode) {
    const area = PLANNING_AREAS.find((a) => a.code === aliasCode);
    if (area) {
      return {
        ok: true,
        lat: area.lat,
        lng: area.lng,
        label: area.names.en,
        precision: 'area',
      };
    }
  }

  const exactMatches: PlanningArea[] = [];
  const partialMatches: PlanningArea[] = [];

  for (const area of PLANNING_AREAS) {
    const names = [area.names.en, area.names.zh, area.names.ms, area.names.ta]
      .map((n) => n.toLowerCase());
    if (names.includes(query)) {
      exactMatches.push(area);
    } else if (names.some((n) => n.includes(query) || query.includes(n))) {
      partialMatches.push(area);
    }
  }

  if (exactMatches.length === 1) {
    const area = exactMatches[0];
    return { ok: true, lat: area.lat, lng: area.lng, label: area.names.en, precision: 'area' };
  }

  if (partialMatches.length === 1) {
    const area = partialMatches[0];
    return { ok: true, lat: area.lat, lng: area.lng, label: area.names.en, precision: 'area' };
  }

  if (partialMatches.length > 1) {
    const candidates = partialMatches.map((a) => a.names.en).join(', ');
    return {
      ok: false,
      error: `Ambiguous Singapore area "${raw.trim()}". Please specify one of: ${candidates} (or provide a 6-digit Singapore postal code).`,
    };
  }

  const allAreas = PLANNING_AREAS.map((a) => a.names.en).join(', ');
  return {
    ok: false,
    error: `Unknown Singapore location "${raw.trim()}". Provide a 6-digit Singapore postal code (e.g. "560123") or one of the 32 planning areas: ${allAreas}.`,
  };
}

function resolveLocation(input: FindPointsInput, postalIndex: PostalIndex): ResolvedLocation {
  if (input.lat !== undefined && input.lng !== undefined) {
    return {
      ok: true,
      lat: input.lat,
      lng: input.lng,
      label: `${input.lat.toFixed(4)}, ${input.lng.toFixed(4)}`,
      precision: 'exact',
    };
  }

  const loc = input.location?.trim() ?? '';
  const postal = parsePostalInput(loc);
  if (postal) {
    const exact = postalIndex.exact.get(postal);
    if (exact) {
      return {
        ok: true,
        lat: exact.lat,
        lng: exact.lng,
        label: `Singapore ${postal}`,
        precision: 'postal',
      };
    }
    const sectorCode = postal.slice(0, 2);
    const sector = postalIndex.sector.get(sectorCode);
    if (sector) {
      return {
        ok: true,
        lat: sector.lat,
        lng: sector.lng,
        label: `Singapore ${postal} (postal sector ${sectorCode})`,
        precision: 'sector',
        note: `Postal code ${postal} was not an exact match in the recycling-point index, so distances are estimated from Singapore postal sector ${sectorCode}.`,
      };
    }
    return {
      ok: false,
      error: `Postal code "${postal}" is not in the Singapore postal index. Try a nearby Singapore planning area name (e.g. "Tampines", "Ang Mo Kio") or user-provided lat/lng coordinates.`,
    };
  }

  return resolveAreaName(loc);
}

export function validateFindPointsInput(raw: unknown): { ok: true; data: FindPointsInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Arguments must be a JSON object with "channel" and either "location" or "lat"/"lng".' };
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.channel !== 'string' || !VALID_CHANNELS.has(obj.channel as NearbyChannel)) {
    return {
      ok: false,
      error: '"channel" must be one of: blue_bin, return_point, ewaste, ewaste_battery, lighting, textile, donation.',
    };
  }
  const channel = obj.channel as NearbyChannel;

  const hasLocation = obj.location !== undefined && obj.location !== '';
  const hasLat = obj.lat !== undefined;
  const hasLng = obj.lng !== undefined;

  if (hasLocation && (hasLat || hasLng)) {
    return { ok: false, error: 'Provide either "location" (6-digit postal code or Singapore planning area) OR "lat"/"lng", not both.' };
  }
  if (!hasLocation && !hasLat && !hasLng) {
    return { ok: false, error: 'Location is required: provide "location" (6-digit Singapore postal code or planning area name) or user-provided "lat" and "lng".' };
  }
  if (hasLat !== hasLng) {
    return { ok: false, error: 'Both "lat" and "lng" must be provided together.' };
  }

  let location: string | undefined;
  if (hasLocation) {
    if (typeof obj.location !== 'string' || obj.location.trim().length === 0 || obj.location.trim().length > 100) {
      return { ok: false, error: '"location" must be a non-empty string (max 100 characters).' };
    }
    location = obj.location.trim();
  }

  let lat: number | undefined;
  let lng: number | undefined;
  if (hasLat && hasLng) {
    if (typeof obj.lat !== 'number' || typeof obj.lng !== 'number' || !Number.isFinite(obj.lat) || !Number.isFinite(obj.lng)) {
      return { ok: false, error: '"lat" and "lng" must be finite numbers.' };
    }
    if (!isSingaporeCoordinates(obj.lat, obj.lng)) {
      return { ok: false, error: 'Coordinates are outside Singapore bounds (lat 1.15–1.48, lng 103.58–104.10).' };
    }
    lat = obj.lat;
    lng = obj.lng;
  }

  let item_kind: ItemKind | undefined;
  if (obj.item_kind !== undefined) {
    if (typeof obj.item_kind !== 'string') {
      return { ok: false, error: '"item_kind" must be a string.' };
    }
    if (channel === 'ewaste') {
      if (!isEwasteItemKind(obj.item_kind as ItemKind)) {
        return {
          ok: false,
          error: 'For channel="ewaste", "item_kind" must be one of: ict_equipment, other_electrical, large_household_appliance, electric_mobility_device.',
        };
      }
      item_kind = obj.item_kind as ItemKind;
    } else if (channel === 'donation') {
      if (!isDonationItemKind(obj.item_kind as ItemKind)) {
        return {
          ok: false,
          error: 'For channel="donation", "item_kind" must be one of: clothing, books, furniture, toys, appliances.',
        };
      }
      item_kind = obj.item_kind as ItemKind;
    } else {
      return { ok: false, error: `"item_kind" is only supported when channel is "ewaste" or "donation" (not "${channel}").` };
    }
  }

  let limit = 5;
  if (obj.limit !== undefined) {
    if (typeof obj.limit !== 'number' || !Number.isInteger(obj.limit) || obj.limit < 1 || obj.limit > 10) {
      return { ok: false, error: '"limit" must be an integer between 1 and 10.' };
    }
    limit = obj.limit;
  }

  return {
    ok: true,
    data: { channel, location, lat, lng, item_kind, limit },
  };
}

function getRequiredEwasteAccept(channel: NearbyChannel, itemKind: ItemKind | undefined): EwasteAccept | undefined {
  if (channel === 'ewaste_battery') return 'battery';
  if (channel === 'lighting') return 'lamp';
  if (channel !== 'ewaste') return undefined;
  if (!itemKind) return 'ict';
  const mapped = EWASTE_ITEM_KINDS[itemKind as EwasteItemKind];
  if (mapped === 'large_appliance' || mapped === 'electric_mobility') return 'all_regulated';
  return mapped;
}

function matchesChannelAndKind(point: McpPointRecord, channel: NearbyChannel, itemKind: ItemKind | undefined): boolean {
  if (channel === 'ewaste' || channel === 'ewaste_battery' || channel === 'lighting') {
    if (point.channel !== 'ewaste') return false;
    const required = getRequiredEwasteAccept(channel, itemKind);
    if (!required) return true;
    const accepts = point.ewasteAccepts ?? [];
    if (required === 'all_regulated') return accepts.includes('all_regulated');
    if (required === 'non_regulated') return accepts.includes('non_regulated');
    // Points marked all_regulated accept ICT, battery, lamp, large appliances, and PMDs.
    return accepts.includes(required) || accepts.includes('all_regulated');
  }

  if (point.channel !== channel) return false;

  if (channel === 'donation' && itemKind) {
    const requiredCategory = DONATION_CATEGORIES[itemKind as DonationItemKind];
    if (!requiredCategory) return false;
    return (point.donationCategories ?? []).includes(requiredCategory);
  }

  return true;
}

function buildMapUrl(channel: NearbyChannel, itemKind: ItemKind | undefined): string {
  // Never place user coordinates or postal codes into outbound URLs.
  if (channel === 'ewaste' || channel === 'ewaste_battery' || channel === 'lighting') {
    const accept = getRequiredEwasteAccept(channel, itemKind);
    return accept ? `${SITE_URL}/map?layer=ewaste&ewaste=${accept}` : `${SITE_URL}/map?layer=ewaste`;
  }
  return `${SITE_URL}/map?layer=${channel}`;
}

export function findSingaporeRecyclingPoints(
  input: FindPointsInput,
  points: readonly McpPointRecord[],
  postalIndex: PostalIndex,
  dataDate: string,
): { ok: true; data: FindPointsOutput } | { ok: false; error: string } {
  const resolved = resolveLocation(input, postalIndex);
  if (!resolved.ok) return resolved;

  const limit = input.limit ?? 5;
  const mapUrl = buildMapUrl(input.channel, input.item_kind);

  const candidates: Array<{ point: McpPointRecord; distanceKm: number }> = [];
  for (const point of points) {
    if (!matchesChannelAndKind(point, input.channel, input.item_kind)) continue;
    const distanceKm = haversineKm(resolved.lat, resolved.lng, point.lat, point.lng);
    candidates.push({ point, distanceKm });
  }

  candidates.sort((a, b) => a.distanceKm - b.distanceKm);

  const notes: string[] = [];
  if (resolved.note) notes.push(resolved.note);
  if (input.channel === 'ewaste' && (input.item_kind === 'large_household_appliance' || input.item_kind === 'electric_mobility_device')) {
    notes.push(`Showing all-regulated drop-off points. For bulky regulated e-waste, you can also book ALBA doorstep collection at ${ALBA_COLLECTION_URL}.`);
  }

  let searchRadiusKm = PRIMARY_RADIUS_KM;
  let selected = candidates.filter((c) => c.distanceKm <= PRIMARY_RADIUS_KM).slice(0, limit);

  if (selected.length === 0) {
    searchRadiusKm = EXPANDED_RADIUS_KM;
    selected = candidates.filter((c) => c.distanceKm <= EXPANDED_RADIUS_KM).slice(0, limit);
  }

  if (selected.length === 0 && candidates.length > 0) {
    selected = candidates.slice(0, Math.min(limit, FALLBACK_MAX_POINTS));
    searchRadiusKm = Math.max(EXPANDED_RADIUS_KM, Math.ceil(selected[selected.length - 1].distanceKm));
    notes.push(`No matching points found within ${EXPANDED_RADIUS_KM} km; showing the nearest available point(s) in Singapore.`);
  }

  const formatted: FoundPoint[] = selected.map(({ point, distanceKm }) => ({
    name: point.name,
    address: point.address,
    ...(point.postalCode ? { postal_code: point.postalCode } : {}),
    straight_line_km: roundKm(distanceKm),
    ...(point.accepts ? { accepts: point.accepts } : {}),
    ...(point.openingHours ? { opening_hours: point.openingHours } : {}),
    map_url: mapUrl,
  }));

  return {
    ok: true,
    data: {
      channel: input.channel,
      resolved_location: resolved.label,
      location_precision: resolved.precision,
      search_radius_km: searchRadiusKm,
      data_date: dataDate,
      count: formatted.length,
      ...(notes.length ? { note: notes.join(' ') } : {}),
      points: formatted,
    },
  };
}
