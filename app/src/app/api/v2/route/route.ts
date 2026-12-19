import { NextRequest, NextResponse } from 'next/server';
import {
  ApiV2ErrorResponseSchema,
  RouteRequestSchema,
  type ApiV2ErrorCode,
  type RouteRequest,
} from '@binwhere/core';
import { getRateLimitFailure, ROUTE_LIMITS } from '@/lib/rate-limit';
import { readJsonBodyWithLimit } from '@/lib/http-utils';
import { getWalkingRoute } from '@/lib/routing/osrm';
import { clientId, gridCell, logEvent } from '@/lib/telemetry';

const MAX_BODY_BYTES = 2 * 1024;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const startedAt = Date.now();
  const client = clientId(request);
  let originCell: string | undefined = undefined;
  let destinationCell: string | undefined = undefined;
  let roadNetworkVersion: string | undefined;
  const record = (status: number, code?: ApiV2ErrorCode) => logEvent('route', {
    client,
    ok: status === 200,
    http: status,
    code,
    originCell,
    destinationCell,
    roadNetworkVersion,
    ms: Date.now() - startedAt,
  });
  const fail = (code: ApiV2ErrorCode, error: string, status: number, headers?: HeadersInit) => {
    record(status, code);
    return NextResponse.json(ApiV2ErrorResponseSchema.parse({ code, error }), { status, headers });
  };

  const blocked = getRateLimitFailure(request, ROUTE_LIMITS);
  if (blocked) {
    return fail(
      blocked.code,
      blocked.error,
      blocked.status,
      blocked.status === 429 ? { 'Retry-After': String(blocked.retryAfterS) } : undefined,
    );
  }

  let input: RouteRequest;
  try {
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return fail('INVALID_INPUT', 'Expected application/json', 400);
    }
    input = RouteRequestSchema.parse(await readJsonBodyWithLimit(request, MAX_BODY_BYTES));
  } catch {
    return fail('INVALID_INPUT', 'Invalid input', 400);
  }
  originCell = gridCell(input.origin.lat, input.origin.lng);
  destinationCell = gridCell(input.destination.lat, input.destination.lng);

  const result = await getWalkingRoute(input);
  switch (result.kind) {
    case 'success':
      roadNetworkVersion = result.route.roadNetworkVersion;
      record(200);
      return NextResponse.json(result.route);
    case 'not_on_network':
      return fail('ROUTE_NOT_ON_NETWORK', 'No walkable road within 50 m', 422);
    case 'not_found':
      return fail('ROUTE_NOT_FOUND', 'No walking route found', 422);
    case 'invalid_response':
      roadNetworkVersion = result.roadNetworkVersion;
      return fail('INVALID_RESPONSE', 'Invalid routing response', 502);
    case 'invalid_port':
      return fail('ROUTING_UNAVAILABLE', 'Invalid BINWHERE_ROUTING_PORT configuration', 503);
    case 'unavailable':
      return fail('ROUTING_UNAVAILABLE', 'Routing service is unavailable', 503);
    case 'busy':
      return fail('SERVER_BUSY', 'Routing service is busy', 503);
    case 'timeout':
      return fail('ROUTING_TIMEOUT', 'Routing service timed out', 504);
  }
}
