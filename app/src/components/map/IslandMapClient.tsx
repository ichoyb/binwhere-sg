'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Protocol } from 'pmtiles';
import {
  API_V2_PATHS,
  PLANNING_AREAS,
  PointsResponseSchema,
  RouteResponseSchema,
  getPlanningArea,
  isSingaporeCoordinates,
  type EwasteAccept,
  type PlanningArea,
  type PointsLayer,
  type PointsResponse,
  type RouteResponse,
} from '@binwhere/core';
import type { GeoDataCounts } from '@/lib/data-gov';
import { formatDistance, estimateWalkTime } from '@/lib/format';
import { getNavigationUrl } from '@/lib/navigation';
import {
  ALL_POINT_LAYERS,
  EMPTY_LABELS,
  EMPTY_ROUTE,
  MAP_LAYER_META,
  MAP_POINT_COLORS,
  SINGAPORE_ISLAND_CENTER,
  SINGAPORE_MAX_BOUNDS,
  buildPointFilter,
  createBinWhereWebMapStyle,
  haversineKm,
  pointsResponseToGeoJSON,
  routeMidpoint,
} from '@/lib/web-map-style';
import { AppleIcon, CameraIcon, TrackedAppStoreLink } from '@/components/site/TrackedLinks';

interface SelectedPoint {
  id: string;
  layer: PointsLayer;
  name: string;
  address: string;
  lat: number;
  lng: number;
  ewasteAccepts: EwasteAccept[];
}

interface SearchHit {
  kind: 'area' | 'point';
  key: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  layer?: PointsLayer;
  areaCode?: string;
  point?: SelectedPoint;
}

const EWASTE_FILTER_OPTIONS: readonly { id: EwasteAccept | 'all'; label: string }[] = [
  { id: 'all', label: 'All E-Waste' },
  { id: 'ict', label: 'ICT / Power Banks' },
  { id: 'battery', label: 'Batteries' },
  { id: 'lamp', label: 'Bulbs & Lamps' },
  { id: 'all_regulated', label: 'All Regulated' },
];

const EWASTE_BADGE_LABELS: Readonly<Record<EwasteAccept, string>> = {
  ict: 'ICT & Power Banks',
  battery: 'Batteries',
  lamp: 'Bulbs & Lamps',
  non_regulated: 'Small Appliances',
  all_regulated: 'All Regulated (incl. Large Appliances & PMD)',
};

let pmtilesProtocolRegistered = false;

function ensurePmtilesProtocol() {
  if (pmtilesProtocolRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  pmtilesProtocolRegistered = true;
}

function parseLayerParam(raw: string | null): PointsLayer[] {
  if (!raw) return [...ALL_POINT_LAYERS];
  const requested = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is PointsLayer => (ALL_POINT_LAYERS as readonly string[]).includes(s));
  return requested.length > 0 ? requested : [...ALL_POINT_LAYERS];
}

function parseEwasteParam(raw: string | null): EwasteAccept | 'all' {
  if (!raw) return 'all';
  const valid: readonly (EwasteAccept | 'all')[] = ['all', 'ict', 'battery', 'lamp', 'non_regulated', 'all_regulated'];
  return (valid as readonly string[]).includes(raw) ? (raw as EwasteAccept | 'all') : 'all';
}

function parseEwasteTags(tags: string): EwasteAccept[] {
  if (!tags) return [];
  return tags.split(',').filter(Boolean) as EwasteAccept[];
}

export default function IslandMapClient({ initialCounts }: { initialCounts: GeoDataCounts }) {
  const searchParams = useSearchParams();
  const initialAreaCode = searchParams.get('area')?.toUpperCase() ?? '';
  const initialArea = getPlanningArea(initialAreaCode);
  const initialLayers = useMemo(() => parseLayerParam(searchParams.get('layer')), [searchParams]);
  const initialEwaste = useMemo(() => parseEwasteParam(searchParams.get('ewaste')), [searchParams]);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [pointsData, setPointsData] = useState<PointsResponse | null>(null);
  const [pointsLoading, setPointsLoading] = useState(true);
  const [pointsError, setPointsError] = useState<string | null>(null);

  const [visibleLayers, setVisibleLayers] = useState<PointsLayer[]>(initialLayers);
  const [ewasteFilter, setEwasteFilter] = useState<EwasteAccept | 'all'>(initialEwaste);
  const [selectedArea, setSelectedArea] = useState<string>(initialArea?.code ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [is3D, setIs3D] = useState(true);
  const is3DRef = useRef(true);
  useEffect(() => {
    is3DRef.current = is3D;
  }, [is3D]);

  const [userOrigin, setUserOrigin] = useState<{ lat: number; lng: number; label: string } | null>(
    initialArea
      ? { lat: initialArea.lat, lng: initialArea.lng, label: `${initialArea.names.en} centre` }
      : null,
  );
  const [pickingOrigin, setPickingOrigin] = useState(false);
  const pickingOriginRef = useRef(false);
  useEffect(() => {
    pickingOriginRef.current = pickingOrigin;
  }, [pickingOrigin]);

  const [geoStatus, setGeoStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);

  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);
  const [routeState, setRouteState] = useState<{
    loading: boolean;
    data: RouteResponse | null;
    error: string | null;
  }>({ loading: false, data: null, error: null });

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

  // Fetch full island points once via /api/v2/points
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

  // Initialize MapLibre GL JS with BinWhere dark 3D PMTiles style
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    ensurePmtilesProtocol();
    maplibregl.setWorkerUrl(`${window.location.origin}/map-assets/maplibre-gl-worker.mjs`);
    const style = createBinWhereWebMapStyle(window.location.origin);

    const startCenter: [number, number] = initialArea
      ? [initialArea.lng, initialArea.lat]
      : SINGAPORE_ISLAND_CENTER;
    const startZoom = initialArea ? 14.5 : 10.7;
    const startPitch = initialArea ? 55 : 42;

    const map = new maplibregl.Map({
      container,
      style,
      center: startCenter,
      zoom: startZoom,
      pitch: startPitch,
      bearing: 0,
      minZoom: 9.5,
      maxZoom: 18,
      maxBounds: SINGAPORE_MAX_BOUNDS,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('load', () => {
      setMapReady(true);
    });

    map.on('mouseenter', 'point-core', () => {
      if (!pickingOriginRef.current) {
        map.getCanvas().style.cursor = 'pointer';
      }
    });
    map.on('mouseleave', 'point-core', () => {
      map.getCanvas().style.cursor = pickingOriginRef.current ? 'crosshair' : '';
    });

    map.on('click', (event: maplibregl.MapMouseEvent) => {
      if (pickingOriginRef.current) {
        const { lat, lng } = event.lngLat;
        if (isSingaporeCoordinates(lat, lng)) {
          setUserOrigin({ lat, lng, label: 'Pinned start point' });
          setRouteState({ loading: false, data: null, error: null });
          map.flyTo({
            center: [lng, lat],
            zoom: Math.max(map.getZoom(), 15.5),
            pitch: is3DRef.current ? 55 : 0,
            bearing: 0,
            duration: 1200,
          });
        }
        setPickingOrigin(false);
        return;
      }

      const hits = map.queryRenderedFeatures(event.point, { layers: ['point-core'] });
      if (hits.length === 0) return;
      const feature = hits[0];
      if (feature.geometry.type !== 'Point') return;
      const [lng, lat] = feature.geometry.coordinates as [number, number];
      const props = feature.properties ?? {};
      const layer = String(props.layer ?? 'blue_bin') as PointsLayer;
      setSelectedPoint({
        id: String(props.id ?? ''),
        layer,
        name: String(props.name ?? 'Recycling Point'),
        address: String(props.address ?? ''),
        lat,
        lng,
        ewasteAccepts: parseEwasteTags(String(props.ewasteTags ?? '')),
      });
      setRouteState({ loading: false, data: null, error: null });
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [initialArea]);

  // Collapse side panel by default on small screens so map stays visible
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setPanelOpen(false);
    }
  }, []);

  // Update cursor during pick-start mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickingOrigin ? 'crosshair' : '';
  }, [pickingOrigin]);

  // Feed points into GeoJSON source once both map and points are ready
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !pointsData) return;
    const source = map.getSource('points') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(pointsResponseToGeoJSON(pointsData));
    }
  }, [mapReady, pointsData]);

  // Apply layer + e-waste filters
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const filter = buildPointFilter(visibleLayers, ewasteFilter);
    for (const layerId of ['point-outer-glow', 'point-glow', 'point-core']) {
      if (map.getLayer(layerId)) {
        map.setFilter(layerId, filter);
      }
    }
  }, [mapReady, visibleLayers, ewasteFilter]);

  // Update user origin pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource('user') as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    if (!userOrigin) {
      source.setData(EMPTY_LABELS);
      return;
    }
    source.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [userOrigin.lng, userOrigin.lat] },
          properties: { label: userOrigin.label },
        },
      ],
    });
  }, [mapReady, userOrigin]);

  // Update destination marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource('destination') as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    if (!selectedPoint) {
      source.setData(EMPTY_LABELS);
      return;
    }
    source.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [selectedPoint.lng, selectedPoint.lat] },
          properties: { label: selectedPoint.name },
        },
      ],
    });
  }, [mapReady, selectedPoint]);

  // Update walking route line + midpoint distance bubble
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const routeSource = map.getSource('route') as maplibregl.GeoJSONSource | undefined;
    const distSource = map.getSource('distance') as maplibregl.GeoJSONSource | undefined;
    if (!routeSource || !distSource) return;

    if (!routeState.data) {
      routeSource.setData(EMPTY_ROUTE);
      distSource.setData(EMPTY_LABELS);
      return;
    }

    routeSource.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: routeState.data.geometry,
          properties: {},
        },
      ],
    });
    const mid = routeMidpoint(routeState.data.geometry.coordinates);
    distSource.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: mid },
          properties: { label: formatDistance(routeState.data.distanceM / 1000) },
        },
      ],
    });
  }, [mapReady, routeState.data]);

  const flyToLocation = useCallback(
    (lng: number, lat: number, zoom = 15.5) => {
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({
        center: [lng, lat],
        zoom,
        pitch: is3D ? 55 : 0,
        bearing: 0,
        duration: 1400,
      });
    },
    [is3D],
  );

  const handleAreaSelect = useCallback(
    (code: string) => {
      setSelectedArea(code);
      if (!code) {
        mapRef.current?.flyTo({
          center: SINGAPORE_ISLAND_CENTER,
          zoom: 10.7,
          pitch: is3D ? 42 : 0,
          bearing: 0,
          duration: 1200,
        });
        return;
      }
      const area = getPlanningArea(code);
      if (!area) return;
      setUserOrigin({ lat: area.lat, lng: area.lng, label: `${area.names.en} centre` });
      setRouteState({ loading: false, data: null, error: null });
      flyToLocation(area.lng, area.lat, 14.6);
    },
    [flyToLocation, is3D],
  );

  const handleToggleLayer = useCallback((layer: PointsLayer) => {
    setVisibleLayers((prev) =>
      prev.includes(layer) ? prev.filter((item) => item !== layer) : [...prev, layer],
    );
  }, []);

  const handleLocateMe = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('error');
      setGeoError('Location is not supported in this browser.');
      return;
    }
    setGeoStatus('locating');
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (!isSingaporeCoordinates(latitude, longitude)) {
          setGeoStatus('error');
          setGeoError('Your GPS position is outside Singapore. Pick a Planning Area instead.');
          return;
        }
        setGeoStatus('idle');
        setUserOrigin({ lat: latitude, lng: longitude, label: 'Your location' });
        setRouteState({ loading: false, data: null, error: null });
        flyToLocation(longitude, latitude, 15.8);
      },
      () => {
        setGeoStatus('error');
        setGeoError('Location permission denied. Choose a Planning Area or pin a start point.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, [flyToLocation]);

  const handleToggle3D = useCallback(() => {
    setIs3D((prev) => {
      const next = !prev;
      mapRef.current?.easeTo({ pitch: next ? 55 : 0, duration: 500 });
      return next;
    });
  }, []);

  const handleResetView = useCallback(() => {
    setSelectedArea('');
    mapRef.current?.flyTo({
      center: SINGAPORE_ISLAND_CENTER,
      zoom: 10.7,
      pitch: is3D ? 42 : 0,
      bearing: 0,
      duration: 1200,
    });
  }, [is3D]);

  // Explicit on-demand OSRM walking route request via POST /api/v2/route
  const handleCalculateRoute = useCallback(async () => {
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

      const map = mapRef.current;
      if (map && parsed.geometry.coordinates.length >= 2) {
        const bounds = new maplibregl.LngLatBounds();
        for (const coord of parsed.geometry.coordinates) {
          bounds.extend(coord);
        }
        map.fitBounds(bounds, { padding: { top: 96, bottom: 220, left: 60, right: 60 }, maxZoom: 16.5, pitch: is3D ? 55 : 0 });
      }
    } catch {
      setRouteState({
        loading: false,
        data: null,
        error: 'Unable to reach walking route service. Use Google Maps fallback below.',
      });
    }
  }, [selectedPoint, userOrigin, is3D]);

  // Client-side search across 32 Planning Areas + 15,067 points (malls, blocks, streets)
  const searchHits = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: SearchHit[] = [];

    for (const area of PLANNING_AREAS) {
      if (
        area.names.en.toLowerCase().includes(q) ||
        area.names.zh.includes(q) ||
        area.code.toLowerCase() === q
      ) {
        results.push({
          kind: 'area',
          key: `area:${area.code}`,
          title: area.names.en,
          subtitle: `${area.names.zh} · Planning Area`,
          lat: area.lat,
          lng: area.lng,
          areaCode: area.code,
        });
      }
    }

    if (pointsData) {
      // Search priority: Return Points & E-Waste & Textile & Donation before dense Blue Bins
      const order: PointsLayer[] = ['return_point', 'ewaste', 'textile', 'donation', 'blue_bin'];
      for (const layer of order) {
        const rows = pointsData.layers[layer];
        for (let i = 0; i < rows.length; i++) {
          if (results.length >= 10) break;
          const [lat, lng, name, address] = rows[i];
          if (name.toLowerCase().includes(q) || address.toLowerCase().includes(q)) {
            const accepts = layer === 'ewaste' ? (pointsData.ewasteAccepts?.[i] ?? []) : [];
            results.push({
              kind: 'point',
              key: `${layer}:${i}`,
              title: name,
              subtitle: address || MAP_LAYER_META.find((m) => m.id === layer)?.label || layer,
              lat,
              lng,
              layer,
              point: {
                id: `${layer}:${i}`,
                layer,
                name,
                address,
                lat,
                lng,
                ewasteAccepts: accepts,
              },
            });
          }
        }
        if (results.length >= 10) break;
      }
    }
    return results.slice(0, 10);
  }, [searchQuery, pointsData]);

  const handleSelectSearchHit = useCallback(
    (hit: SearchHit) => {
      setSearchOpen(false);
      setSearchQuery(hit.title);
      if (hit.kind === 'area' && hit.areaCode) {
        handleAreaSelect(hit.areaCode);
        return;
      }
      if (hit.point) {
        if (!visibleLayers.includes(hit.point.layer)) {
          setVisibleLayers((prev) => [...prev, hit.point!.layer]);
        }
        setSelectedPoint(hit.point);
        setRouteState({ loading: false, data: null, error: null });
        flyToLocation(hit.lng, hit.lat, 16.2);
      }
    },
    [handleAreaSelect, visibleLayers, flyToLocation],
  );

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (searchHits.length > 0) {
        handleSelectSearchHit(searchHits[0]);
      } else {
        setSearchOpen(true);
      }
    },
    [searchHits, handleSelectSearchHit],
  );

  const straightLineKm = useMemo(() => {
    if (!selectedPoint || !userOrigin) return null;
    return haversineKm(userOrigin.lat, userOrigin.lng, selectedPoint.lat, selectedPoint.lng);
  }, [selectedPoint, userOrigin]);

  const selectedLayerMeta = selectedPoint
    ? MAP_LAYER_META.find((m) => m.id === selectedPoint.layer)
    : null;

  return (
    <div className="relative w-full h-[100dvh] bg-[#030b17] text-slate-100 overflow-hidden select-none">
      {/* Full-bleed MapLibre GL JS 3D Canvas */}
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

      {/* Top Navigation Bar */}
      <header className="absolute top-0 inset-x-0 z-30 pointer-events-none">
        <div className="px-3 sm:px-5 pt-3 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 rounded-2xl bg-[#071321]/90 backdrop-blur-md border border-slate-700/60 px-3 sm:px-4 py-2 shadow-xl">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/binwhere-logo.png" alt="BinWhere" width={22} height={22} />
              <span className="text-base font-bold tracking-tight">
                <span className="text-emerald-400">Bin</span>
                <span className="text-sky-400">Where</span>
              </span>
            </Link>
            <span className="hidden md:inline-block h-4 w-px bg-slate-700" />
            <nav className="hidden md:flex items-center gap-1 text-xs font-medium text-slate-300">
              <Link href="/items" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                Items Guide
              </Link>
              <Link href="/areas" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                32 Areas
              </Link>
              <Link href="/reports/singapore-recycling-access-2026" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                2026 Report
              </Link>
              <Link href="/blog" className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors">
                Blog
              </Link>
            </nav>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              className="md:hidden inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#071321]/90 backdrop-blur-md border border-slate-700/60 text-xs font-semibold text-slate-100 shadow-lg"
            >
              <span>{panelOpen ? 'Hide Filters' : 'Filters'}</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-lg transition-colors"
            >
              <CameraIcon size={15} />
              <span>AI Scan</span>
            </Link>
            <TrackedAppStoreLink
              placement="site_header"
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/70 text-white text-xs sm:text-sm font-medium shadow-lg transition-colors"
            >
              <AppleIcon size={15} />
              <span>iPhone App</span>
            </TrackedAppStoreLink>
          </div>
        </div>
      </header>

      {/* Pick-origin hint banner */}
      {pickingOrigin && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-emerald-950/95 border border-emerald-400/50 px-4 py-2 text-xs text-emerald-100 shadow-2xl">
          <span>Tap anywhere in Singapore to pin your walking start point</span>
          <button
            type="button"
            onClick={() => setPickingOrigin(false)}
            className="font-semibold text-emerald-300 hover:text-white underline"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Left Floating Control Panel (Search + Planning Areas + 5 Layers) */}
      {panelOpen && (
        <aside className="absolute top-16 left-3 sm:left-5 z-20 w-[calc(100vw-24px)] max-w-[330px] max-h-[calc(100dvh-120px)] overflow-y-auto rounded-2xl bg-[#071321]/92 backdrop-blur-md border border-slate-700/60 p-4 shadow-2xl space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight">
                Singapore Recycling Map
              </h1>
              <p className="text-xs text-slate-400">
                {pointsLoading
                  ? 'Loading island-wide network…'
                  : `${totalCount.toLocaleString('en-SG')} verified drop-off points`}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetView}
              className="text-xs text-sky-300 hover:text-sky-200 font-medium px-2 py-1 rounded-lg hover:bg-white/5"
            >
              Island View
            </button>
          </div>

          {pointsError && (
            <p role="alert" className="text-xs text-amber-200 bg-amber-950/70 border border-amber-500/40 rounded-lg px-3 py-2">
              {pointsError}
            </p>
          )}

          {/* Search box (Planning Area, Mall, Street, Block) */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <label htmlFor="map-search-input" className="sr-only">
              Search planning area, mall, or street
            </label>
            <input
              id="map-search-input"
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search mall, street, or town…"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/50 focus:border-emerald-400"
            />
            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-[#0b1b2d] border border-slate-700 shadow-2xl max-h-60 overflow-y-auto z-40">
                {searchHits.length > 0 ? (
                  <ul className="divide-y divide-slate-800">
                    {searchHits.map((hit) => (
                      <li key={hit.key}>
                        <button
                          type="button"
                          onClick={() => handleSelectSearchHit(hit)}
                          className="w-full text-left px-3 py-2.5 hover:bg-white/10 transition-colors flex items-start gap-2.5"
                        >
                          <span
                            className="mt-1 w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: hit.layer ? MAP_POINT_COLORS[hit.layer] : '#38bdf8',
                            }}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-white truncate">{hit.title}</span>
                            <span className="block text-[11px] text-slate-400 truncate">{hit.subtitle}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-3 py-2.5 text-xs text-slate-400">
                    No matching town, mall, or street found. Try picking a Planning Area below.
                  </p>
                )}
              </div>
            )}
          </form>

          {/* 32 Planning Area Jump */}
          <div>
            <label htmlFor="planning-area-select" className="block text-xs font-medium text-slate-400 mb-1.5">
              Jump to URA Planning Area (32)
            </label>
            <select
              id="planning-area-select"
              value={selectedArea}
              onChange={(e) => handleAreaSelect(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
            >
              <option value="">All Singapore (Island View)</option>
              {PLANNING_AREAS.map((area: PlanningArea) => (
                <option key={area.code} value={area.code}>
                  {area.names.en} ({area.names.zh})
                </option>
              ))}
            </select>
          </div>

          {/* 5 Layer Toggles */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-400">Recycling Layers</span>
              <button
                type="button"
                onClick={() =>
                  setVisibleLayers((prev) =>
                    prev.length === ALL_POINT_LAYERS.length ? ['return_point'] : [...ALL_POINT_LAYERS],
                  )
                }
                className="text-sky-300 hover:text-sky-200 font-medium"
              >
                {visibleLayers.length === ALL_POINT_LAYERS.length ? 'BCRS Only' : 'Show All'}
              </button>
            </div>
            <div className="space-y-1.5">
              {MAP_LAYER_META.map((layer) => {
                const active = visibleLayers.includes(layer.id);
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => handleToggleLayer(layer.id)}
                    aria-pressed={active}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-slate-800/80 border-slate-600 text-white'
                        : 'bg-slate-900/40 border-slate-800 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{
                          backgroundColor: layer.color,
                          boxShadow: active ? `0 0 10px ${layer.color}` : 'none',
                          opacity: active ? 1 : 0.3,
                        }}
                      />
                      <span className="text-xs font-semibold truncate">{layer.label}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {layerCounts[layer.id].toLocaleString('en-SG')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* E-Waste Granular Filter (powered by ewasteAccepts) */}
          {visibleLayers.includes('ewaste') && (
            <div className="pt-1 border-t border-slate-800">
              <p className="text-xs font-medium text-amber-300/90 mb-1.5">
                E-Waste Accepted Type
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EWASTE_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEwasteFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      ewasteFilter === opt.id
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-400/60'
                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Origin controls */}
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={geoStatus === 'locating'}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-semibold transition-colors"
            >
              {geoStatus === 'locating' ? 'Locating…' : 'Use My GPS'}
            </button>
            <button
              type="button"
              onClick={() => setPickingOrigin((v) => !v)}
              className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                pickingOrigin
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {pickingOrigin ? 'Tap Map…' : 'Pin Start Point'}
            </button>
          </div>
          {userOrigin && (
            <p className="text-xs text-slate-400">
              Start point: <span className="text-emerald-300 font-medium">{userOrigin.label}</span>
            </p>
          )}
          {geoError && <p className="text-xs text-amber-300">{geoError}</p>}
        </aside>
      )}

      {/* Quick 3D/2D Toggle above MapLibre controls */}
      <div className="absolute bottom-28 right-2.5 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleToggle3D}
          title="Toggle 3D buildings tilt"
          className="w-8 h-8 rounded-lg bg-[#071321]/90 border border-slate-700/70 text-xs font-bold text-slate-100 hover:bg-slate-800 shadow-lg"
        >
          {is3D ? '3D' : '2D'}
        </button>
      </div>

      {/* Selected Point Detail Card + On-Demand OSRM Walking Route */}
      {selectedPoint && selectedLayerMeta && (
        <section
          aria-label="Selected recycling point"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-14 z-30 w-[calc(100vw-24px)] max-w-[380px] rounded-2xl bg-[#071321]/95 backdrop-blur-md border border-slate-600/70 p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full mb-1.5"
                style={{
                  backgroundColor: `${selectedLayerMeta.color}22`,
                  color: selectedLayerMeta.color,
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selectedLayerMeta.color }} />
                {selectedLayerMeta.label}
              </span>
              <h2 className="text-sm font-bold text-white leading-snug">{selectedPoint.name}</h2>
              {selectedPoint.address && (
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">{selectedPoint.address}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedPoint(null);
                setRouteState({ loading: false, data: null, error: null });
              }}
              aria-label="Close details"
              className="text-slate-400 hover:text-white text-sm px-2 py-1 rounded-lg hover:bg-white/10 shrink-0"
            >
              ✕
            </button>
          </div>

          {selectedPoint.ewasteAccepts.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedPoint.ewasteAccepts.map((kind) => (
                <span
                  key={kind}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-200 border border-amber-400/30"
                >
                  {EWASTE_BADGE_LABELS[kind]}
                </span>
              ))}
            </div>
          )}

          {/* Distance / Route summary */}
          <div className="mt-3 pt-2.5 border-t border-slate-800 space-y-2">
            {routeState.data ? (
              <div className="flex items-center justify-between text-xs bg-emerald-950/60 border border-emerald-400/30 rounded-xl px-3 py-2">
                <span className="text-emerald-200 font-semibold">
                  OSRM Walk Route: {formatDistance(routeState.data.distanceM / 1000)}
                </span>
                <span className="text-emerald-300 font-mono">
                  ~{Math.max(1, Math.round(routeState.data.durationS / 60))} min
                </span>
              </div>
            ) : straightLineKm !== null ? (
              <p className="text-xs text-slate-400">
                Straight-line from {userOrigin?.label}:{' '}
                <span className="text-slate-200 font-medium">
                  {formatDistance(straightLineKm)} (~{estimateWalkTime(straightLineKm)} min walk)
                </span>
              </p>
            ) : (
              <p className="text-xs text-slate-400">
                Pick a Planning Area, Use My GPS, or Pin Start Point to compute a walking route.
              </p>
            )}

            {routeState.error && (
              <p className="text-xs text-amber-300 leading-snug">{routeState.error}</p>
            )}

            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleCalculateRoute}
                disabled={routeState.loading}
                className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                {routeState.loading ? 'Routing…' : 'Walking Route'}
              </button>
              <a
                href={getNavigationUrl(selectedPoint.lat, selectedPoint.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold transition-colors"
              >
                Google Maps ↗
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Bottom Attribution Strip */}
      <div className="absolute bottom-1.5 right-12 z-10 text-[11px] text-slate-400 bg-[#030b17]/75 px-2.5 py-1 rounded-lg backdrop-blur-sm">
        © OpenStreetMap · NEA · BCRS · Cloop ·{' '}
        <Link href="/data-license" className="underline hover:text-white">
          Data Licences
        </Link>
      </div>
    </div>
  );
}
