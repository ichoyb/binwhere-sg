import { ApiErrorCodeSchema, type ApiErrorCode } from './types/api';
import type { NearbyQueryInput } from './types/app';

type Eligibility = Pick<NearbyQueryInput, 'channel' | 'itemKind' | 'acceptedItem'>;

const limits = { web: 20, mobile: 1, mcp: 5 } as const;

export interface NearbySearchPolicy {
  readonly profile: keyof typeof limits;
  readonly filter: Eligibility;
  readonly radiiKm: readonly [number, ...number[]];
  readonly limit: number;
}

// Keep itemKind scoped to its channel. The same kind can qualify for donation and e-waste.
export function getNearbySearchPolicy(
  { channel, itemKind, acceptedItem }: Eligibility,
  profile: keyof typeof limits,
): NearbySearchPolicy {
  const filter = { channel, ...(itemKind && { itemKind }), ...(acceptedItem && { acceptedItem }) };
  const sparse = channel === 'donation' || (channel === 'ewaste' && itemKind === 'other_electrical');
  // The public MCP tool promises a 1 km first search for every channel.
  return { profile, filter, radiiKm: [sparse && profile !== 'mcp' ? 2 : 1, 5], limit: limits[profile] };
}

export type NearbyOutcome<T> =
  | { status: 'found'; points: [T, ...T[]]; searchedRadiusKm: number; expanded: boolean }
  | { status: 'empty'; searchedRadiusKm: number; expanded: boolean }
  | { status: 'nearest'; points: [T, ...T[]]; beyondRadiusKm: number }
  | { status: 'error'; code: ApiErrorCode; error: unknown };

function hasPoints<T>(points: T[]): points is [T, ...T[]] {
  return points.length > 0;
}

// Adapters must filter by eligibility before ordering and limiting. Only callers that
// explicitly supply a nearest search can go beyond the last bounded radius.
export async function resolveNearbyWithPolicy<T>(
  policy: NearbySearchPolicy,
  search: (query: Eligibility & { radius: number; limit: number }) => Promise<T[]>,
  options: {
    throwIfCancelled?: () => void;
    nearest?: (query: Eligibility & { limit: number }) => Promise<T[]>;
  } = {},
): Promise<NearbyOutcome<T>> {
  const { filter, limit, radiiKm } = policy;
  try {
    options.throwIfCancelled?.();
    for (const [index, radius] of radiiKm.entries()) {
      const points = await search({ ...filter, limit, radius });
      options.throwIfCancelled?.();
      if (hasPoints(points)) return { status: 'found', points, searchedRadiusKm: radius, expanded: index > 0 };
    }
    const last = radiiKm[radiiKm.length - 1];
    if (options.nearest) {
      const points = await options.nearest({ ...filter, limit });
      options.throwIfCancelled?.();
      if (hasPoints(points)) return { status: 'nearest', points, beyondRadiusKm: last };
    }
    return { status: 'empty', searchedRadiusKm: last, expanded: radiiKm.length > 1 };
  } catch (error) {
    const code = ApiErrorCodeSchema.safeParse(error && typeof error === 'object' && 'code' in error ? error.code : undefined);
    return { status: 'error', code: code.success ? code.data : 'UNKNOWN', error };
  }
}
