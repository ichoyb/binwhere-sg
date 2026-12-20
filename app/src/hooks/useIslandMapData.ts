import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_V2_PATHS, PointsResponseSchema, RouteResponseSchema, type PointsLayer, type PointsResponse, type RouteResponse } from '@binwhere/core';
import type { GeoDataCounts } from '@/lib/data-gov';
import type { MapOrigin, SelectedPoint } from '@/lib/island-map';

export function useIslandPoints(initialCounts: GeoDataCounts) {
  const [pointsData, setPointsData] = useState<PointsResponse | null>(null);
  const [pointsLoading, setPointsLoading] = useState(true);
  const [pointsError, setPointsError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setPointsLoading(true);
    setPointsError(null);
    fetch(API_V2_PATHS.points, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 429 ? 'Too many requests — please wait a moment.' : 'Unable to load recycling points.');
        }
        return PointsResponseSchema.parse(await res.json());
      })
      .then((parsed) => {
        setPointsData(parsed);
        setPointsLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setPointsError(err instanceof Error ? err.message : 'Unable to load recycling points.');
        setPointsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const layerCounts = useMemo<Record<PointsLayer, number>>(() => {
    if (pointsData) {
      return {
        blue_bin: pointsData.layers.blue_bin.length,
        return_point: pointsData.layers.return_point.length,
        ewaste: pointsData.layers.ewaste.length,
        textile: pointsData.layers.textile.length,
        donation: pointsData.layers.donation.length,
      };
    }
    return {
      blue_bin: initialCounts.recyclingBins,
      return_point: initialCounts.returnPoints,
      ewaste: initialCounts.ewaste,
      textile: initialCounts.textile,
      donation: initialCounts.reuseChannels,
    };
  }, [pointsData, initialCounts]);

  const totalCount = useMemo(
    () => Object.values(layerCounts).reduce((sum, n) => sum + n, 0),
    [layerCounts],
  );

  return { pointsData, pointsLoading, pointsError, layerCounts, totalCount };
}

export interface RouteState {
  loading: boolean;
  data: RouteResponse | null;
  error: string | null;
}

export function useIslandRoute(
  selectedPoint: SelectedPoint | null,
  userOrigin: MapOrigin | null,
  onRoute: (route: RouteResponse) => void,
) {
  const [routeState, setRouteState] = useState<RouteState>({ loading: false, data: null, error: null });
  const clearRoute = useCallback(() => {
    setRouteState({ loading: false, data: null, error: null });
  }, []);

  async function calculateRoute() {
    if (!selectedPoint) return;
    if (!userOrigin) {
      setRouteState({
        loading: false,
        data: null,
        error: 'Set a starting point first (Locate Me, pick a Planning Area, or pin on map).',
      });
      return;
    }
    setRouteState({ loading: true, data: null, error: null });
    try {
      const res = await fetch(API_V2_PATHS.route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: userOrigin.lat, lng: userOrigin.lng },
          destination: { lat: selectedPoint.lat, lng: selectedPoint.lng },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const code = typeof json?.code === 'string' ? json.code : '';
        const message =
          code === 'ROUTE_NOT_ON_NETWORK'
            ? 'Start or destination is >50 m from a mapped walkway. Use Google Maps fallback below.'
            : code === 'RATE_LIMITED'
              ? 'Route limit reached (10/min). Please wait a moment.'
              : 'Walking route service is currently unavailable locally — straight-line distance shown below.';
        setRouteState({ loading: false, data: null, error: message });
        return;
      }
      const parsed = RouteResponseSchema.parse(json);
      setRouteState({ loading: false, data: parsed, error: null });
      onRoute(parsed);
    } catch {
      setRouteState({
        loading: false,
        data: null,
        error: 'Unable to reach walking route service. Use Google Maps fallback below.',
      });
    }
  }

  return { routeState, calculateRoute, clearRoute };
}
