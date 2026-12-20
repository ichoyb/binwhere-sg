import {
  buildResultPlan, getNearbySearchPolicy, resolveNearbyWithPolicy, type ResultDestinationQuery,
  type ClassifyResult, type NearbyPoint, type PointsLayer,
} from '@binwhere/core';
import { fetchNearby } from '../api/client';
import type { Coordinates } from './location-source';

export type DestinationQuery = ResultDestinationQuery;
export type DestinationResult = (
  | { kind: 'found'; point: NearbyPoint }
  | { kind: 'empty' }
) & { searchedRadiusKm: number; expanded: boolean };

export function automaticDestination(result: ClassifyResult): DestinationQuery | null {
  const plan = buildResultPlan(result);
  return plan.kind === 'drop_off' && plan.query.channel !== 'blue_bin' ? plan.query : null;
}

export function answerInitiallyExpanded(result: ClassifyResult): boolean {
  return automaticDestination(result) === null;
}

export function optionalDestination(result: ClassifyResult): DestinationQuery | null {
  const plan = buildResultPlan(result);
  if (plan.kind === 'drop_off' && plan.query.channel === 'blue_bin') return plan.query;
  if (plan.kind === 'verify_container' && plan.action === 'check_container_type') return plan.query;
  return null;
}

export function destinationLayers(query: DestinationQuery): PointsLayer[] {
  switch (query.channel) {
    case 'blue_bin':
    case 'return_point':
    case 'textile':
      return [query.channel];
    case 'donation':
      return query.itemKind ? [] : ['donation'];
    case 'ewaste':
    case 'ewaste_battery':
    case 'lighting':
      return [];
  }
}

export async function findDestination(
  query: DestinationQuery,
  location: Coordinates,
  signal?: AbortSignal,
): Promise<DestinationResult> {
  const policy = getNearbySearchPolicy(query, 'mobile');
  const outcome = await resolveNearbyWithPolicy(
    policy,
    async params => (await fetchNearby({ ...location, ...params }, signal)).results,
    {
      throwIfCancelled() {
        if (signal?.aborted) throw signal.reason ?? new Error('API request cancelled');
      },
    },
  );
  switch (outcome.status) {
    case 'error': throw outcome.error;
    case 'nearest': throw new Error('Mobile searches must stay within the configured radii');
    case 'found':
      return { kind: 'found', point: outcome.points[0], searchedRadiusKm: outcome.searchedRadiusKm, expanded: outcome.expanded };
    case 'empty':
      return { kind: 'empty', searchedRadiusKm: outcome.searchedRadiusKm, expanded: outcome.expanded };
  }
}
