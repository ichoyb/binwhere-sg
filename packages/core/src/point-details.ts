import { formatReturnPointOpeningHours } from './bcrs';
import { getEwasteAccepts, lookupEwasteDescription, parseEwasteDescription } from './ewaste-collection';
import type { EwasteAccept, PointsLayer } from './types/api-v2';
import type { NearbyChannel } from './types/app';

export const POINT_LAYER_FILES = {
  blue_bin: 'recycling-bins.json',
  return_point: 'return-points.json',
  ewaste: 'ewaste-recycling-points.json',
  textile: 'textile-bins.json',
  donation: 'reuse-channels.json',
} as const satisfies Record<PointsLayer, string>;

function toTitleCase(value: string): string {
  return value.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

function parseDescriptionHtml(html: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /<th>(\w+)<\/th>\s*<td>(.*?)<\/td>/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    attrs[match[1]] = match[2].trim();
  }
  return attrs;
}

export function parsePointProperties(
  properties: Record<string, unknown>,
  channel: NearbyChannel,
  source: 'verified' | 'external' = 'verified',
) {
  const external = source === 'external';
  const direct = (key: string) => {
    const value = properties[key];
    return external && typeof value !== 'string' ? '' : value as string;
  };
  const description = direct('Description');
  const parsed = description ? parseDescriptionHtml(description) : {};
  const property = (key: string) => direct(key) || parsed[key] || '';
  const block = property('ADDRESSBLOCKHOUSENUMBER');
  const street = property('ADDRESSSTREETNAME');
  const building = property('ADDRESSBUILDINGNAME');

  let name: string;
  let address: string;
  let accepts: string | undefined;
  let reuseType: string | undefined;
  let openingHours: string | undefined;
  let machineStatus: string | undefined;
  let ewasteAccepts: EwasteAccept[] | undefined;
  if (channel === 'blue_bin') {
    const parts: string[] = [];
    if (block) parts.push(`Blk ${block}`);
    if (street) parts.push(toTitleCase(street));
    name = parts.join(' ') || (building ? toTitleCase(building) : 'Blue Bin');
    address = building ? toTitleCase(building) : '';
  } else if (channel === 'textile') {
    name = property('NAME') || 'Textile Bin';
    address = property('DESCRIPTION');
  } else if (channel === 'return_point') {
    name = property('NAME') || 'Return Point';
    address = property('FULLADDRESS');
    openingHours = formatReturnPointOpeningHours(properties.OPENING_HOURS);
    machineStatus = property('MACHINE_STATUS');
  } else if (channel === 'donation') {
    name = property('NAME') || 'Donation Point';
    address = property('FULLADDRESS') || [block, street, building].filter(Boolean).join(', ');
    accepts = property('ACCEPTEDITEMS');
    reuseType = property('REUSETYPE');
  } else {
    name = property('NAME') || direct('Name') || 'E-Waste Point';
    address = street;
    // External snapshots historically keep unknown sites and omit tags for temporary drives.
    const collection = external
      ? lookupEwasteDescription(property('DESCRIPTION'))
      : parseEwasteDescription(direct('DESCRIPTION') || '', properties.OBJECTID);
    if (collection && !(external && collection.service === 'collection_drive')) {
      accepts = collection.accepts;
      ewasteAccepts = getEwasteAccepts(collection.items);
    }
  }

  return {
    details: {
      name, address, postalCode: property('ADDRESSPOSTALCODE'),
      ...(accepts && { accepts }),
      ...(reuseType && { reuseType }),
      ...(openingHours && { openingHours }),
      ...(machineStatus && { machineStatus }),
    },
    ewasteAccepts,
  };
}
