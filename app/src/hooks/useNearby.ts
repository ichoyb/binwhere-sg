'use client';

import { useState, useEffect, useRef } from 'react';
import {
  getNearbySearchPolicy, resolveNearbyWithPolicy,
  type ApiErrorCode, type ItemKind, type NearbyChannel, type NearbyPoint,
} from '@binwhere/core';
import { fetchNearby } from '@/lib/api-client';

const nearbyCache = new Map<string, { points: NearbyPoint[]; timestamp: number }>();
const CACHE_TTL = 60_000;

export function useNearby(
  userLocation: { lat: number; lng: number } | null,
  channel: NearbyChannel | null,
  acceptedItem?: string,
  itemKind?: ItemKind,
) {
  const [points, setPoints] = useState<NearbyPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!userLocation || !channel) {
      setPoints([]);
      return;
    }

    const { lat, lng } = userLocation;
    const policy = getNearbySearchPolicy({ channel, acceptedItem, itemKind }, 'web');
    const key = JSON.stringify([lat.toFixed(4), lng.toFixed(4), policy]);
    const cached = nearbyCache.get(key);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      setPoints(cached.points);
      setLoading(false);
      return;
    }

    if (lastKeyRef.current === key && loading) return;
    lastKeyRef.current = key;

    let cancelled = false;
    setLoading(true);
    setError(null);

    void resolveNearbyWithPolicy(
      policy,
      async params => (await fetchNearby({ lat, lng, ...params })).results,
      { throwIfCancelled() { if (cancelled) throw new Error('Nearby search cancelled'); } },
    ).then((outcome) => {
      if (cancelled) return;
      if (outcome.status === 'error') {
        setError(outcome.code);
      } else {
        const results = outcome.status === 'empty' ? [] : outcome.points;
        setPoints(results);
        nearbyCache.set(key, { points: results, timestamp: Date.now() });
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation?.lat, userLocation?.lng, channel, acceptedItem, itemKind]);

  return { points, loading, error };
}
