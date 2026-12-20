'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Protocol } from 'pmtiles';
import { getPlanningArea, isSingaporeCoordinates, type EwasteAccept, type PointsLayer } from '@binwhere/core';
import { useIslandPoints, useIslandRoute } from '@/hooks/useIslandMapData';
import type { GeoDataCounts } from '@/lib/data-gov';
import { formatDistance } from '@/lib/format';
import { parseEwasteTags, parseMapParams, type MapOrigin, type SelectedPoint } from '@/lib/island-map';
import {
  EMPTY_LABELS,
  EMPTY_ROUTE,
  SINGAPORE_ISLAND_CENTER,
  SINGAPORE_MAX_BOUNDS,
  buildPointFilter,
  createBinWhereWebMapStyle,
  pointsResponseToGeoJSON,
  routeMidpoint,
} from '@/lib/web-map-style';
import { IslandMapControls } from './IslandMapControls';
import { MapPointCard } from './MapPointCard';

let pmtilesProtocolRegistered = false;

function ensurePmtilesProtocol() {
  if (pmtilesProtocolRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  pmtilesProtocolRegistered = true;
}

export default function IslandMapClient({ initialCounts }: { initialCounts: GeoDataCounts }) {
  const searchParams = useSearchParams();
  const { initialArea, initialLayers, initialEwaste } = useMemo(() => parseMapParams(searchParams), [searchParams]);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const points = useIslandPoints(initialCounts);
  const { pointsData } = points;

  const [visibleLayers, setVisibleLayers] = useState<PointsLayer[]>(initialLayers);
  const [ewasteFilter, setEwasteFilter] = useState<EwasteAccept | 'all'>(initialEwaste);
  const [selectedArea, setSelectedArea] = useState<string>(initialArea?.code ?? '');
  const [is3D, setIs3D] = useState(true);
  const is3DRef = useRef(true);
  useEffect(() => {
    is3DRef.current = is3D;
  }, [is3D]);

  const [userOrigin, setUserOrigin] = useState<MapOrigin | null>(
    initialArea
      ? { lat: initialArea.lat, lng: initialArea.lng, label: `${initialArea.names.en} centre` }
      : null,
  );
  const [pickingOrigin, setPickingOrigin] = useState(false);
  const pickingOriginRef = useRef(false);
  useEffect(() => {
    pickingOriginRef.current = pickingOrigin;
  }, [pickingOrigin]);

  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);
  const { routeState, calculateRoute, clearRoute } = useIslandRoute(selectedPoint, userOrigin, (parsed) => {
    const map = mapRef.current;
    if (map && parsed.geometry.coordinates.length >= 2) {
      const bounds = new maplibregl.LngLatBounds();
      for (const coord of parsed.geometry.coordinates) {
        bounds.extend(coord);
      }
      map.fitBounds(bounds, { padding: { top: 96, bottom: 220, left: 60, right: 60 }, maxZoom: 16.5, pitch: is3D ? 55 : 0 });
    }
  });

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
          clearRoute();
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
      clearRoute();
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [initialArea, clearRoute]);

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
      clearRoute();
      flyToLocation(area.lng, area.lat, 14.6);
    },
    [clearRoute, flyToLocation, is3D],
  );

  const handleToggle3D = useCallback(() => {
    setIs3D((prev) => {
      const next = !prev;
      mapRef.current?.easeTo({ pitch: next ? 55 : 0, duration: 500 });
      return next;
    });
  }, []);

  return (
    <div className="relative w-full h-[100dvh] bg-[#030b17] text-slate-100 overflow-hidden select-none">
      {/* Full-bleed MapLibre GL JS 3D Canvas */}
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

      <IslandMapControls
        points={points}
        selectedArea={selectedArea}
        onAreaSelect={handleAreaSelect}
        onPointSelect={(point) => {
          setSelectedPoint(point);
          clearRoute();
          flyToLocation(point.lng, point.lat, 16.2);
        }}
        visibleLayers={visibleLayers}
        setVisibleLayers={setVisibleLayers}
        ewasteFilter={ewasteFilter}
        setEwasteFilter={setEwasteFilter}
        userOrigin={userOrigin}
        onLocate={(origin) => {
          setUserOrigin(origin);
          clearRoute();
          flyToLocation(origin.lng, origin.lat, 15.8);
        }}
        pickingOrigin={pickingOrigin}
        setPickingOrigin={setPickingOrigin}
      />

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

      {selectedPoint && (
        <MapPointCard
          selectedPoint={selectedPoint}
          userOrigin={userOrigin}
          routeState={routeState}
          onCalculateRoute={calculateRoute}
          onClose={() => {
            setSelectedPoint(null);
            clearRoute();
          }}
        />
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
