import { NextRequest, NextResponse } from 'next/server';
import { NearbyQuerySchema, NearbyResponseSchema, type ApiErrorCode } from '@binwhere/core';
import { findNearby } from '@/lib/nearby';
import { checkRateLimit, DEFAULT_LIMITS } from '@/lib/rate-limit';
import { clientId, gridCell, logEvent, type EventFields } from '@/lib/telemetry';

export async function GET(request: NextRequest) {
  const startedAt = Date.now();
  const client = clientId(request);
  let context: EventFields = {};
  const record = (http: number, code?: ApiErrorCode, summary?: { radiusKm: number; results: number }) => {
    logEvent('nearby', {
      client, ok: http === 200, http, code, ...context, ...summary, ms: Date.now() - startedAt,
    });
  };
  const fail = (code: ApiErrorCode, error: string, status: number, details?: unknown) => {
    record(status, code);
    return NextResponse.json(
      { code, error, ...(details === undefined ? {} : { details }) },
      { status },
    );
  };

  const blocked = checkRateLimit(request, DEFAULT_LIMITS);
  if (blocked) {
    record(blocked.status, blocked.status === 403 ? 'FORBIDDEN' : 'RATE_LIMITED');
    return blocked;
  }

  const parsedInput = NearbyQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsedInput.success) return fail('INVALID_INPUT', 'Invalid input', 400, parsedInput.error.issues);

  const input = parsedInput.data;
  context = { channel: input.channel, kind: input.itemKind, cell: gridCell(input.lat, input.lng) };
  try {
    const nearby = findNearby(input);
    if (!nearby) return fail('DATA_UNAVAILABLE', 'Recycling point data is unavailable', 503);

    const parsed = NearbyResponseSchema.safeParse(nearby);
    if (!parsed.success) {
      console.error('[api/v1/nearby] Invalid response:', parsed.error.issues);
      return fail('INVALID_RESPONSE', 'Invalid nearby response', 502);
    }

    // Zero matches are a successful search and must be visible in telemetry.
    record(200, undefined, { radiusKm: input.radius, results: parsed.data.count });
    return NextResponse.json(parsed.data);
  } catch (error) {
    console.error('[api/v1/nearby] Error:', error);
    return fail('NEARBY_QUERY_FAILED', 'Nearby query failed', 500);
  }
}
