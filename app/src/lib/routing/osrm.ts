import { RouteResponseSchema, type RouteRequest, type RouteResponse } from '@binwhere/core';

const MAX_ACTIVE = 2;
const TIMEOUT_MS = 2000;
let activeRequests = 0;

type WalkingRouteResult =
  | { kind: 'success'; route: RouteResponse }
  | { kind: 'invalid_response'; roadNetworkVersion?: string }
  | { kind: 'invalid_port' | 'busy' | 'not_on_network' | 'not_found' | 'timeout' | 'unavailable' };

async function readRoute(response: Response): Promise<WalkingRouteResult> {
  // OSRM also uses HTTP 400 for legitimate NoSegment and NoRoute results.
  if (response.status !== 200 && response.status !== 400) {
    await response.body?.cancel();
    return { kind: 'invalid_response' };
  }
  const body = await response.json();
  if (body?.code === 'NoSegment') return { kind: 'not_on_network' };
  if (body?.code === 'NoRoute') return { kind: 'not_found' };
  if (!response.ok || body?.code !== 'Ok') return { kind: 'invalid_response' };

  const version = typeof body.data_version === 'string' ? body.data_version.split('@') : [];
  const route = body.routes?.[0];
  const origin = body.waypoints?.[0];
  const destination = body.waypoints?.[1];
  const parsed = RouteResponseSchema.safeParse({
    geometry: route?.geometry,
    distanceM: route?.distance,
    durationS: route?.duration,
    snappedOrigin: { lat: origin?.location?.[1], lng: origin?.location?.[0], offsetM: origin?.distance },
    snappedDestination: { lat: destination?.location?.[1], lng: destination?.location?.[0], offsetM: destination?.distance },
    roadNetworkVersion: version.length === 2 ? version[0] : undefined,
    osmDataTimestamp: version.length === 2 ? version[1] : undefined,
  });
  if (parsed.success) return { kind: 'success', route: parsed.data };

  // An invalid route can still identify the network. Never forward raw upstream values.
  const parsedVersion = RouteResponseSchema.shape.roadNetworkVersion.safeParse(version[0]);
  return { kind: 'invalid_response', roadNetworkVersion: parsedVersion.success ? parsedVersion.data : undefined };
}

export async function getWalkingRoute(input: RouteRequest): Promise<WalkingRouteResult> {
  const port = process.env.BINWHERE_ROUTING_PORT ?? '5000';
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) return { kind: 'invalid_port' };
  if (activeRequests >= MAX_ACTIVE) return { kind: 'busy' };

  activeRequests++;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let receivedResponse = false;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/route/v1/foot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        coordinates: [
          [input.origin.lng, input.origin.lat],
          [input.destination.lng, input.destination.lat],
        ],
        radiuses: [50, 50],
        overview: 'full',
        geometries: 'geojson',
      }),
      signal: controller.signal,
      redirect: 'manual',
      cache: 'no-store',
    });
    receivedResponse = true;
    // Keep the concurrency slot and deadline until the body has been consumed.
    return await readRoute(response);
  } catch {
    if (controller.signal.aborted) return { kind: 'timeout' };
    return { kind: receivedResponse ? 'invalid_response' : 'unavailable' };
  } finally {
    clearTimeout(timeout);
    activeRequests--;
  }
}
