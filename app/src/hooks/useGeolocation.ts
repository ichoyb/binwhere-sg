'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeolocationState } from '@/types/app';

// Some browsers pause the API timeout while the permission prompt is open.
const SAFETY_TIMEOUT_MS = 15_000;

export function useGeolocation() {
  const [geo, setGeo] = useState<GeolocationState>({ status: 'idle' });
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (pending.current !== null) clearTimeout(pending.current);
    pending.current = null;
  }, []);

  const requestLocation = useCallback(() => {
    if (geo.status === 'granted' || pending.current !== null) return;
    if (!navigator.geolocation?.getCurrentPosition) {
      setGeo({ status: 'unsupported' });
      return;
    }

    setGeo({ status: 'locating' });
    const timer = setTimeout(() => finish({ status: 'unavailable' }), SAFETY_TIMEOUT_MS);
    pending.current = timer;

    function finish(next: GeolocationState) {
      // A late callback must not settle a subsequent attempt.
      if (pending.current !== timer) return;
      clearTimeout(timer);
      pending.current = null;
      setGeo(next);
    }

    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => finish({ status: 'granted', location: { lat: coords.latitude, lng: coords.longitude } }),
        error => finish({ status: error.code === 1 ? 'denied' : 'unavailable' }),
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
      );
    } catch {
      finish({ status: 'unavailable' });
    }
  }, [geo.status]);

  return { geo, requestLocation };
}
