import assert from 'node:assert/strict';
import type { ClassifyResult, NextAction } from '@binwhere/core';
import { ApiError } from '../api/client';
import { answerInitiallyExpanded, automaticDestination, findDestination, optionalDestination } from './destination';

const uncertain: ClassifyResult = {
  item: 'Container', reason: 'Unknown', status: 'not_sure', channel: null, confidence: 0.3,
};
const action: NextAction = {
  type: 'check_container_type', channel: 'return_point', title: 'Check', instruction: 'Look', qualification: 'Scan',
};
for (const type of ['check_container_type', 'try_return_point'] as const) {
  const result = { ...uncertain, next_action: { ...action, type } };
  assert.equal(answerInitiallyExpanded(result), true);
  assert.equal(automaticDestination(result), null);
  assert.deepEqual(optionalDestination(result), type === 'check_container_type' ? { channel: 'return_point' } : null);
}
const confirmed: ClassifyResult = {
  ...uncertain, status: 'recyclable', channel: 'return_point', next_action: { ...action, type: 'return_container' },
};
assert.deepEqual(automaticDestination(confirmed), { channel: 'return_point' });
assert.equal(optionalDestination(confirmed), null);
assert.equal(answerInitiallyExpanded(confirmed), false);
console.log('PASS mobile result actions distinguish optional, legacy and confirmed return points');

async function main() {
  const original = globalThis.fetch;
  const center = { lat: 1.33, lng: 103.82 };
  const query = { channel: 'ewaste', itemKind: 'other_electrical' } as const;
  try {
    for (const failAt of [1, 5]) {
      for (const failure of ['cancel', 'cancel-body', 'limited', 'unavailable']) {
        const controller = new AbortController();
        const radii: number[] = [];
        globalThis.fetch = async (input, init) => {
          const url = new URL(String(input));
          const radius = Number(url.searchParams.get('radius'));
          radii.push(radius);
          assert.equal(url.pathname, '/api/v1/nearby');
          assert.equal(init?.signal, controller.signal);
          assert.deepEqual(Object.fromEntries(url.searchParams), {
            lat: '1.33', lng: '103.82', channel: 'ewaste', itemKind: 'other_electrical', limit: '1', radius: String(radius),
          });
          const empty = { channel: query.channel, center, radiusKm: radius, count: 0, results: [] };
          if (radius !== failAt) return Response.json(empty);
          if (failure === 'cancel') {
            controller.abort();
            throw controller.signal.reason;
          }
          if (failure === 'cancel-body') {
            const response = Response.json(empty);
            response.json = async () => { controller.abort(); return empty; };
            return response;
          }
          if (failure === 'limited') return new Response('busy', { status: 429, headers: { 'Retry-After': '9' } });
          return Response.json({ code: 'DATA_UNAVAILABLE', error: 'Unavailable' }, { status: 503 });
        };
        await assert.rejects(findDestination(query, center, controller.signal), (error) => {
          if (failure === 'cancel') return error === controller.signal.reason;
          if (failure === 'cancel-body') return error instanceof Error && error.message === 'API request cancelled';
          if (!(error instanceof ApiError)) return false;
          return failure === 'limited'
            ? error.status === 429 && error.code === 'RATE_LIMITED' && error.retryAfterSeconds === 9
            : error.status === 503 && error.code === 'DATA_UNAVAILABLE';
        });
        assert.deepEqual(radii, failAt === 1 ? [1] : [1, 5]);
      }
    }
    console.log('PASS mobile nearby preserves filters and cancellation on both attempts, stops on 429/503');
  } finally {
    globalThis.fetch = original;
  }
}

void main();
