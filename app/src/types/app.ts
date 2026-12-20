/** Re-export domain app types from @binwhere/core */
export type {
  AppView,
  ScanHistoryItem,
  NearbyChannel,
  NearbyPoint,
  NearbyResponse,
} from '@binwhere/core';
export { ScanHistorySchema } from '@binwhere/core';

export type GeolocationState =
  | { status: 'idle' | 'locating' | 'denied' | 'unavailable' | 'unsupported' }
  | { status: 'granted'; location: { lat: number; lng: number } };
