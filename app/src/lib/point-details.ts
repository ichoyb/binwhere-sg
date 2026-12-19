import { parsePointProperties, type NearbyChannel } from '@binwhere/core';

export function getPointDetails(properties: Record<string, unknown>, channel: NearbyChannel) {
  return parsePointProperties(properties, channel).details;
}
