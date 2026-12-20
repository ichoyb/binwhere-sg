'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  getNearbySearchPolicy, resolveNearbyWithPolicy,
  type ItemKind, type NearbyChannel, type NearbyOutcome, type NearbyPoint, type NearbySearchPolicy,
} from '@binwhere/core';
import { ApiError, fetchNearby } from '@/lib/api-client';
import { trackNearbyQuery, type NearbyViewSource } from '@/lib/analytics';

type Query = { key: string; lat: number; lng: number; policy: NearbySearchPolicy };
type Outcome = NearbyOutcome<NearbyPoint>;
type Listener = (outcome: Outcome) => void;
type Flight = { controller: AbortController; listeners: Set<Listener> };

const nearbyCache = new Map<string, { outcome: Exclude<Outcome, { status: 'error' }>; expires: number }>();
const CACHE_TTL = 60_000;
const inFlight = new Map<string, Flight>();
// The server limits the entire nearby endpoint per IP, independent of the search filters.
let cooldown: { until: number; outcome: Extract<Outcome, { status: 'error' }> } | undefined;

function secondsLeft() {
  return cooldown ? Math.max(0, Math.ceil((cooldown.until - Date.now()) / 1000)) : 0;
}

async function search({ lat, lng, policy, key }: Query, flight: Flight, source?: NearbyViewSource) {
  const { signal } = flight.controller;
  let radius = policy.radiiKm[0];
  const outcome = await resolveNearbyWithPolicy(
    policy,
    async params => {
      if (cooldown && secondsLeft()) throw cooldown.outcome.error;
      radius = params.radius;
      return (await fetchNearby({ lat, lng, ...params }, signal)).results;
    },
    { throwIfCancelled: () => signal.throwIfAborted() },
  );
  if (signal.aborted) return;
  inFlight.delete(key);
  if (!flight.listeners.size) return;

  if (outcome.status === 'error') {
    const error = outcome.error;
    if (error !== cooldown?.outcome.error && error instanceof ApiError && error.code === 'RATE_LIMITED' && error.retryAfterSeconds) {
      const until = Date.now() + error.retryAfterSeconds * 1000;
      if (!cooldown || until > cooldown.until) cooldown = { until, outcome };
    }
  } else {
    nearbyCache.set(key, { outcome, expires: Date.now() + CACHE_TTL });
  }
  // Count one completed search at its initiating surface, including failed expansions.
  if (source && outcome.status !== 'nearest') {
    const status = outcome.status === 'error' && outcome.code === 'RATE_LIMITED' ? 'rate_limited' : outcome.status;
    trackNearbyQuery(policy.filter.channel, source, status, radius, radius !== policy.radiiKm[0]);
  }
  for (const notify of flight.listeners) notify(outcome);
}

function subscribe(query: Query, notify: Listener, source?: NearbyViewSource) {
  const { key } = query;
  const now = Date.now();
  for (const [id, entry] of nearbyCache) if (entry.expires <= now) nearbyCache.delete(id);
  const cached = nearbyCache.get(key);
  if (cached) return notify(cached.outcome);

  const current = inFlight.get(key);
  if (!current && cooldown && secondsLeft()) return notify(cooldown.outcome);
  const flight = current ?? { controller: new AbortController(), listeners: new Set<Listener>() };
  flight.listeners.add(notify);
  if (!current) {
    inFlight.set(key, flight);
    void search(query, flight, source);
  }

  return () => {
    flight.listeners.delete(notify);
    // A slide or Strict Mode can re-subscribe in the very same React commit.
    if (!flight.listeners.size) queueMicrotask(() => {
      if (!flight.listeners.size && inFlight.get(key) === flight) {
        inFlight.delete(key);
        flight.controller.abort();
      }
    });
  };
}

export function useNearby(
  userLocation: { lat: number; lng: number } | null,
  channel: NearbyChannel | null,
  acceptedItem?: string,
  itemKind?: ItemKind,
  source?: NearbyViewSource,
) {
  const lat = userLocation?.lat;
  const lng = userLocation?.lng;
  const query = useMemo(() => {
    if (lat === undefined || lng === undefined || !channel) return null;
    const policy = getNearbySearchPolicy({ channel, acceptedItem, itemKind }, 'web');
    return { lat, lng, policy, key: JSON.stringify([lat, lng, policy]) };
  }, [lat, lng, channel, acceptedItem, itemKind]);

  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ query: Query; outcome: Outcome; retryAfterSeconds: number } | null>(null);

  useEffect(() => {
    if (!query) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const unsubscribe = subscribe(query, outcome => {
      const remaining = outcome.status === 'error' && outcome.code === 'RATE_LIMITED' ? secondsLeft() : 0;
      setSettled({ query, outcome, retryAfterSeconds: remaining });
      if (remaining) {
        timer = setInterval(() => {
          const retryAfterSeconds = secondsLeft();
          setSettled({ query, outcome, retryAfterSeconds });
          if (!retryAfterSeconds) clearInterval(timer);
        }, 1000);
      }
    }, source);
    return () => {
      clearInterval(timer);
      unsubscribe?.();
    };
  }, [query, attempt, source]);

  // Ignore a previous search even on the first render, before effect cleanup.
  const current = settled?.query === query ? settled : null;
  const outcome = current?.outcome;
  function retry() {
    if (!query || !outcome || current?.retryAfterSeconds) return;
    nearbyCache.delete(query.key);
    setSettled(null);
    setAttempt(n => n + 1);
  }

  return {
    points: outcome && 'points' in outcome ? outcome.points : [],
    loading: !!query && !outcome,
    error: outcome?.status === 'error' ? outcome.code : null,
    searchedRadiusKm: outcome && 'searchedRadiusKm' in outcome ? outcome.searchedRadiusKm : null,
    expanded: outcome && 'expanded' in outcome ? outcome.expanded : false,
    retryAfterSeconds: current?.retryAfterSeconds ?? 0,
    retry,
  };
}
