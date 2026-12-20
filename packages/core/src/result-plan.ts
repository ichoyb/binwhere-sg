import { getResultDestinationQuery, requiresEwasteCollection, type ResultDestinationQuery } from './result-routing';
import type { ClassifyResult } from './types/classify';

export type ResultPlan =
  | { kind: 'uncertain'; query: null }
  | { kind: 'verify_container'; query: ResultDestinationQuery; action: 'check_container_type' | 'try_return_point' }
  | { kind: 'doorstep_collection'; query: null }
  | { kind: 'disposal_only'; query: null }
  | { kind: 'drop_off'; query: ResultDestinationQuery; role: 'primary' | 'donation_alternative' };

export function buildResultPlan(result: ClassifyResult): ResultPlan {
  const query = getResultDestinationQuery(result);
  if (query) {
    const action = result.next_action?.type;
    if (action === 'check_container_type' || action === 'try_return_point') {
      return { kind: 'verify_container', query, action };
    }
    return { kind: 'drop_off', query, role: result.channel === 'bulky_waste' ? 'donation_alternative' : 'primary' };
  }
  if (requiresEwasteCollection(result)) return { kind: 'doorstep_collection', query: null };
  if (result.status === 'not_sure') return { kind: 'uncertain', query: null };
  return { kind: 'disposal_only', query: null };
}
