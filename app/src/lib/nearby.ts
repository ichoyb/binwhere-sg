import {
  EWASTE_ITEM_KINDS, DONATION_CATEGORIES,
  type NearbyChannel, type NearbyQuery, type NearbyResponse, type EwasteItemKind, type DonationItemKind,
} from '@binwhere/core';
import type { SpatialIndex } from './data-gov/geo/spatial-index';
import {
  getBlueBinIndex, getReturnPointIndex, getTextileIndex, getReuseChannelsIndex, getEwasteIndex,
} from './data-gov/singleton';
import { parseEwasteDescription } from './ewaste';
import { getPointDetails } from './point-details';

const indexFor = {
  blue_bin: getBlueBinIndex,
  return_point: getReturnPointIndex,
  textile: getTextileIndex,
  donation: getReuseChannelsIndex,
  ewaste: getEwasteIndex,
  ewaste_battery: getEwasteIndex,
  lighting: getEwasteIndex,
} satisfies Record<NearbyChannel, () => SpatialIndex | undefined>;

// A missing index is distinct from a successful search with zero matches.
export function findNearby(input: NearbyQuery): NearbyResponse | null {
  const index = indexFor[input.channel]();
  if (!index) return null;

  const results = queryNearby(index, input).map(({ properties, coordinates, distanceKm }) => {
    const { name, address, postalCode, ...details } = getPointDetails(properties, input.channel);
    return {
      name, address, postalCode,
      distanceKm: Math.round(distanceKm * 1000) / 1000,
      lat: coordinates.latitude,
      lng: coordinates.longitude,
      ...details,
    };
  });
  return {
    channel: input.channel,
    center: { lat: input.lat, lng: input.lng },
    radiusKm: input.radius,
    count: results.length,
    results,
  };
}

export function queryNearby(index: SpatialIndex, input: NearbyQuery) {
  const ewasteItem = input.channel === 'ewaste' ? (input.itemKind ? EWASTE_ITEM_KINDS[input.itemKind as EwasteItemKind] : 'ict')
    : input.channel === 'ewaste_battery' ? 'battery'
      : input.channel === 'lighting' ? 'lamp' : undefined;
  const donationCategory = input.channel === 'donation' && input.itemKind
    ? DONATION_CATEGORIES[input.itemKind as DonationItemKind] : undefined;
  const acceptedItem = input.channel === 'donation' ? input.acceptedItem?.toLowerCase() : undefined;
  const results = index.queryRadius(
    { latitude: input.lat, longitude: input.lng },
    input.radius,
    ewasteItem || acceptedItem || donationCategory ? index.size : input.limit,
  );

  if (ewasteItem) {
    return results.filter(({ properties }) => (
      parseEwasteDescription(properties.DESCRIPTION as string, properties.OBJECTID).items.includes(ewasteItem)
    )).slice(0, input.limit);
  }
  if (donationCategory) {
    return results.filter(({ properties }) => (
      (properties.ACCEPTEDITEMS as string).split(',').map((category) => category.trim()).includes(donationCategory)
    )).slice(0, input.limit);
  }
  if (acceptedItem) {
    return results.filter(({ properties }) => (
      ((properties.ACCEPTEDITEMS as string) || '').toLowerCase().includes(acceptedItem)
    )).slice(0, input.limit);
  }
  return results;
}
