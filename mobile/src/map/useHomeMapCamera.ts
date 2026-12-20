import type { CameraRef, MapRef, PressEvent, ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import type { Coordinates } from '../lib/location-source';
import { reportError } from '../lib/reporting';
import { cameraCommand, createMapCamera, islandCamera, neighborhoodCamera, type MapCameraTarget } from './camera';
import { startupCameraDecision } from './startup-camera';
import { neighborhoodMinZoom } from './style';

interface Options {
  width: number;
  height: number;
  reduceMotion: boolean;
  homeVisible: boolean;
  startupOrigin: Coordinates | null;
  onGesture: () => void;
}

export function useHomeMapCamera({ width, height, reduceMotion, homeVisible, startupOrigin, onGesture }: Options) {
  const initial = useRef(cameraCommand(islandCamera(width, height), 0)).current;
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const startupLocation = useRef<Coordinates | null>(null);
  const startupDecided = useRef(false);
  const userMoved = useRef(false);
  const [ready, setReady] = useState(false);
  const [neighborhood, setNeighborhood] = useState(false);
  const cameraSettled = useRef<(() => void) | null>(null);

  const move = useCallback(async (target: MapCameraTarget, durationMs = 1000) => {
    const camera = createMapCamera(mapRef.current!, cameraRef.current!);
    if (reduceMotion) await camera.jumpTo(target);
    else await camera.flyTo(target, durationMs);
  }, [reduceMotion]);

  useEffect(() => {
    if (!startupLocation.current && startupOrigin) startupLocation.current = startupOrigin;
    const decision = startupCameraDecision({ ready, hasLocation: startupLocation.current !== null,
      homeVisible, userMoved: userMoved.current, decided: startupDecided.current });
    if (decision === 'wait') return;
    startupDecided.current = true;
    if (decision === 'skip') return;
    const { lng, lat } = startupLocation.current!;
    void move(neighborhoodCamera([lng, lat]), 2000)
      .catch((error) => reportError(error, { operation: 'startup-map-camera' }));
  }, [ready, startupOrigin, homeVisible, move]);

  const moveAndWait = useCallback(async (target: MapCameraTarget, durationMs = 1000) => {
    cameraSettled.current?.();
    await move(target, durationMs);
    await new Promise<void>((resolve) => { cameraSettled.current = resolve; });
  }, [move]);

  async function selectAt(nativeEvent: PressEvent, onPoint: (id: string) => void) {
    const map = mapRef.current!;
    const current = await createMapCamera(map, cameraRef.current!).read();
    if (current.zoom < neighborhoodMinZoom) {
      userMoved.current = true;
      await move({ ...current, center: nativeEvent.lngLat,
        zoom: Math.min(current.zoom + 2, neighborhoodMinZoom) });
      return;
    }
    const [x, y] = nativeEvent.point;
    const features = await map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['point-core'] });
    if (features.length > 0) onPoint(String(features[0].id));
  }

  const cameraChanged = ({ nativeEvent }: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    setNeighborhood(nativeEvent.zoom >= neighborhoodMinZoom);
    if (nativeEvent.userInteraction) {
      userMoved.current = true;
      onGesture();
    }
  };

  function onRegionDidChange(event: NativeSyntheticEvent<ViewStateChangeEvent>) {
    cameraChanged(event);
    const resolve = cameraSettled.current;
    cameraSettled.current = null;
    resolve?.();
  }

  return {
    ready, neighborhood, move, moveAndWait, selectAt,
    mapProps: {
      ref: mapRef,
      onDidFinishLoadingMap: () => setReady(true),
      onRegionIsChanging: cameraChanged,
      onRegionDidChange,
    },
    cameraProps: { ref: cameraRef, initialViewState: initial },
  };
}
