/**
 * Shared client for Singapore's official recycle.gov.sg tRPC locator API.
 *
 * The endpoint enforces an effective radius cap (~12.6 km), so full-island
 * refreshes query an overlapping 4x6 grid (10 km radius, ~8.8 km spacing,
 * half-diagonal ~6.2 km < 10 km) and deduplicate strictly by source id.
 */

export const RECYCLE_GOV_SG_URL = 'https://www.recycle.gov.sg/';
export const RECYCLE_GOV_SG_API_URL =
  'https://www.recycle.gov.sg/api/trpc/recyclingPoints.filteredWithinRadius';

export const RECYCLE_GOV_QUERY_RADIUS_METERS = 10_000;
export const RECYCLE_GOV_GRID_SPACING_METERS = 8_800;

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 750;
const QUERY_CONCURRENCY = 4;

const GRID_LATS = [1.22, 1.30, 1.38, 1.46] as const;
const GRID_LNGS = [103.63, 103.71, 103.79, 103.87, 103.95, 104.03] as const;

const FILTER_KEYS = [
  'PAPER',
  'PLASTIC',
  'METAL',
  'GLASS',
  'EWASTE',
  'TEXTILE',
  'BEVERAGE',
  'OTHER',
] as const;

const EWASTE_FILTER_KEYS = [
  'BATTERIES',
  'LAMPS',
  'ICT_EQUIPMENT',
  'INK',
  'TONER_CARTRIDGES',
] as const;

export type RecycleGovMaterialFilter = (typeof FILTER_KEYS)[number];

export interface RecycleGovGridPoint {
  lat: number;
  lng: number;
}

export interface RecycleGovOpeningHours {
  alwaysOpen?: boolean;
  periods?: Array<{
    open?: { day?: number; time?: string };
    close?: { day?: number; time?: string };
  }>;
  weekdayText?: string[];
}

export interface RecycleGovPointRecord {
  id?: unknown;
  binType?: unknown;
  materialTypes?: unknown;
  eWasteTypes?: unknown;
  place?: unknown;
  lat?: unknown;
  long?: unknown;
  lng?: unknown;
  remarks?: unknown;
  openingHours?: unknown;
  machineStatus?: unknown;
}

export interface RecycleGovGridFetchResult {
  records: RecycleGovPointRecord[];
  queryCount: number;
  queryRadiusMeters: number;
  gridSpacingMeters: number;
  observationCount: number;
  duplicateObservationCount: number;
  retrievedAt: string;
  responseDate: string | null;
  responseEtag: string | null;
}

export function createRecycleGovIslandGrid(): RecycleGovGridPoint[] {
  const points: RecycleGovGridPoint[] = [];
  for (const lat of GRID_LATS) {
    for (const lng of GRID_LNGS) {
      points.push({ lat, lng });
    }
  }
  return points;
}

function buildFilterPayload(material: RecycleGovMaterialFilter, point: RecycleGovGridPoint) {
  const filter = Object.fromEntries(FILTER_KEYS.map((key) => [key, key === material]));
  const eWasteFilter = Object.fromEntries(EWASTE_FILTER_KEYS.map((key) => [key, false]));
  return {
    json: {
      center: { lat: point.lat, long: point.lng },
      radius: RECYCLE_GOV_QUERY_RADIUS_METERS,
      filter,
      eWasteFilter,
    },
  };
}

function staticIdentityFingerprint(record: RecycleGovPointRecord): string {
  const lng = record.long ?? record.lng;
  return JSON.stringify([
    typeof record.place === 'string' ? record.place.trim() : record.place ?? null,
    record.lat ?? null,
    lng ?? null,
    record.binType ?? null,
    typeof record.remarks === 'string' ? record.remarks.trim() : record.remarks ?? null,
  ]);
}

export function mergeRecycleGovPayloads(
  payloads: readonly RecycleGovPointRecord[][],
): {
  records: RecycleGovPointRecord[];
  observationCount: number;
  duplicateObservationCount: number;
} {
  const byId = new Map<string, { record: RecycleGovPointRecord; fingerprint: string }>();
  let observationCount = 0;
  let duplicateObservationCount = 0;

  for (const list of payloads) {
    for (const record of list) {
      observationCount++;
      const id = typeof record.id === 'string' ? record.id.trim() : '';
      if (!id) {
        throw new Error('recycle.gov.sg record is missing id');
      }
      const fingerprint = staticIdentityFingerprint(record);
      const existing = byId.get(id);
      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          throw new Error(`recycle.gov.sg record ${id} changed static fields during grid fetch`);
        }
        duplicateObservationCount++;
        continue;
      }
      byId.set(id, { record, fingerprint });
    }
  }

  const records = [...byId.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, entry]) => entry.record);

  return { records, observationCount, duplicateObservationCount };
}

async function fetchSingleGridCell(
  material: RecycleGovMaterialFilter,
  point: RecycleGovGridPoint,
): Promise<{ items: RecycleGovPointRecord[]; responseDate: string | null; responseEtag: string | null }> {
  const url = new URL(RECYCLE_GOV_SG_API_URL);
  url.searchParams.set('input', JSON.stringify(buildFilterPayload(material, point)));

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'BinWhere/1.0',
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        const message = `recycle.gov.sg ${material} query responded ${response.status}: ${response.statusText}`;
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          throw new Error(message);
        }
        throw new Error(message);
      }
      const json = (await response.json()) as {
        result?: { data?: { json?: unknown } };
      };
      const items = json?.result?.data?.json;
      if (!Array.isArray(items)) {
        throw new Error(`recycle.gov.sg ${material} response is missing result.data.json array`);
      }
      return {
        items: items as RecycleGovPointRecord[],
        responseDate: response.headers.get('date'),
        responseEtag: response.headers.get('etag'),
      };
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError;
}

export async function fetchRecycleGovIslandPoints(
  material: RecycleGovMaterialFilter,
): Promise<RecycleGovGridFetchResult> {
  const grid = createRecycleGovIslandGrid();
  const cellPayloads = new Array<RecycleGovPointRecord[]>(grid.length);
  let responseDate: string | null = null;
  let responseEtag: string | null = null;
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < grid.length) {
      const idx = nextIndex++;
      const res = await fetchSingleGridCell(material, grid[idx]);
      cellPayloads[idx] = res.items;
      if (!responseDate && res.responseDate) responseDate = res.responseDate;
      if (!responseEtag && res.responseEtag) responseEtag = res.responseEtag;
    }
  }

  await Promise.all(Array.from({ length: QUERY_CONCURRENCY }, () => worker()));
  const merged = mergeRecycleGovPayloads(cellPayloads);

  return {
    records: merged.records,
    queryCount: grid.length,
    queryRadiusMeters: RECYCLE_GOV_QUERY_RADIUS_METERS,
    gridSpacingMeters: RECYCLE_GOV_GRID_SPACING_METERS,
    observationCount: merged.observationCount,
    duplicateObservationCount: merged.duplicateObservationCount,
    retrievedAt: new Date().toISOString(),
    responseDate,
    responseEtag,
  };
}
