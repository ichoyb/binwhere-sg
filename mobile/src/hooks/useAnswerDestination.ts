import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClassifyResult, Locale, NearbyPoint, TranslationKey } from '@binwhere/core';
import { automaticDestination, findDestination, type DestinationQuery } from '../lib/destination';
import { getMobileError } from '../lib/api-error';
import { locationFailureNotice, sameLocationSelection, type Coordinates, type LocationFailure } from '../lib/location-source';
import { useAppState } from '../state/AppState';
import { useWalkingRoute } from './useWalkingRoute';

export type DestinationState =
  | { kind: 'idle' | 'loading' }
  | { kind: 'found'; point: NearbyPoint; user: Coordinates }
  | { kind: 'notice'; message: TranslationKey; reason?: LocationFailure }
  | { kind: 'failed'; message: string };

export function useAnswerDestination(
  result: ClassifyResult,
  locale: Locale,
  onSearchStart: (query: DestinationQuery) => void,
) {
  const { resolveLocation, locationSelection, getLocationSelection, locationPermission } = useAppState();
  const finding = useRef(false);
  const nearbyRequest = useRef<AbortController | null>(null);
  const [query, setQuery] = useState<DestinationQuery | null>(() => automaticDestination(result));
  const [retry, setRetry] = useState(0);
  const [destination, setDestinationState] = useState<DestinationState>({ kind: 'idle' });
  const routeTarget = useMemo(() => destination.kind === 'found'
    ? { origin: destination.user, destination: { lat: destination.point.lat, lng: destination.point.lng } }
    : null, [destination]);
  const walking = useWalkingRoute(routeTarget);

  useEffect(() => {
    if (!query) return;
    const source = getLocationSelection();
    const controller = new AbortController();
    nearbyRequest.current = controller;
    const current = () => !controller.signal.aborted && sameLocationSelection(source, getLocationSelection());
    finding.current = true;
    onSearchStart(query);
    setDestinationState({ kind: 'loading' });
    void (async () => {
      try {
        const located = await resolveLocation();
        if (!current()) return;
        if (located.kind === 'failed') {
          setDestinationState({ kind: 'notice', message: locationFailureNotice(located.reason).message, reason: located.reason });
          return;
        }
        const user = located.location;
        const point = await findDestination(query, user, controller.signal);
        if (current()) setDestinationState(point ? { kind: 'found', point, user }
          : { kind: 'notice', message: 'nearby.noPoints' });
      } catch (error) {
        if (current()) setDestinationState({ kind: 'failed', message: getMobileError(error, locale) });
      } finally {
        if (current()) finding.current = false;
      }
    })();
    return () => controller.abort();
  }, [query, retry, locale, resolveLocation, locationSelection, getLocationSelection, onSearchStart]);

  useEffect(() => {
    if (destination.kind === 'notice' && destination.reason === 'denied'
      && locationPermission?.granted && !finding.current) setRetry((value) => value + 1);
  }, [destination, locationPermission?.granted]);

  function cancelForLocationChange() {
    nearbyRequest.current?.abort();
    walking.cancel();
    setDestinationState({ kind: 'loading' });
  }

  return {
    query, setQuery, destination, walking, cancelForLocationChange,
    retryDestination: () => setRetry(value => value + 1),
  };
}
