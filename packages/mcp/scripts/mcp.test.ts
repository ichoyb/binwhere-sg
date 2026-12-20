import assert from 'node:assert/strict';
import {
  buildPostalIndex,
  createMcpHandler,
  findSingaporeRecyclingPoints,
  MCP_TOOLS,
  readMcpSnapshot,
  validateFindPointsInput,
  type FindPointsInput,
  type GuidanceOutput,
  type FindPointsOutput,
  type McpItemGuide,
  type McpPointRecord,
} from '../src';

const FIXTURE_GUIDES: McpItemGuide[] = [
  {
    slug: 'milo-packet-drink',
    name: 'Milo Packet Drink',
    aliases: ['Packet drink carton', 'Chrysanthemum tea packet', 'Juice box'],
    result: {
      item: 'Milo Packet Drink',
      channel: 'blue_bin',
      status: 'recyclable',
      confidence: 0.95,
      reason: 'Empty rinsed Tetra Pak beverage cartons are accepted in blue bins.',
      preparation: ['Empty all liquid and rinse.', 'Flatten and place in blue bin.'],
    },
    singaporeNote: 'Packet drink cartons are NOT part of Singapore BCRS.',
    guideUrl: 'https://binwhere.sg/items/milo-packet-drink',
  },
  {
    slug: 'aluminium-drink-can',
    name: 'Aluminium drink can',
    aliases: ['Coke can', 'Beer can', '100PLUS can', 'Soda can'],
    result: {
      item: 'Aluminium drink can',
      channel: 'return_point',
      status: 'recyclable',
      confidence: 0.95,
      reason: 'Marked metal drink cans qualify for BCRS.',
      preparation: ['Empty liquid', 'Do not crush', 'Return to RVM'],
    },
    singaporeNote: 'Marked 150 ml–3 L cans carry a S$0.10 deposit.',
    guideUrl: 'https://binwhere.sg/items/aluminium-drink-can',
  },
  {
    slug: 'pet-drink-bottle',
    name: 'PET drink bottle',
    aliases: ['Mineral water bottle', '500ml soft drink bottle', '1.5L plastic bottle'],
    result: {
      item: 'PET drink bottle',
      channel: 'return_point',
      status: 'recyclable',
      confidence: 0.95,
      reason: 'Marked plastic drink bottles qualify for BCRS.',
      preparation: ['Empty liquid', 'Keep cap on and uncrushed'],
    },
    singaporeNote: 'Marked 150 ml–3 L plastic bottles carry a S$0.10 deposit.',
    guideUrl: 'https://binwhere.sg/items/pet-drink-bottle',
  },
  {
    slug: 'kopi-plastic-bag',
    name: 'Kopi Plastic Bag',
    aliases: ['Teh peng bag', 'Hawker drink bag', 'Dabao plastic bag'],
    result: {
      item: 'Kopi Plastic Bag',
      channel: 'general_waste',
      status: 'not_recyclable',
      confidence: 0.95,
      reason: 'Used hawker kopi bags are stained with drink residue and go to general waste.',
      preparation: ['Empty liquid and dispose in general waste.'],
    },
    singaporeNote: 'Hawker drink bags are contaminated with beverage residue.',
    guideUrl: 'https://binwhere.sg/items/kopi-plastic-bag',
  },
  {
    slug: 'power-bank',
    name: 'Power Bank',
    aliases: ['Portable charger', 'External battery pack'],
    result: {
      item: 'Power Bank',
      channel: 'ewaste',
      item_kind: 'ict_equipment',
      status: 'special_handling',
      confidence: 0.95,
      reason: 'Power banks are regulated ICT e-waste under NEA rules.',
      preparation: ['Tape exposed terminals if damaged.', 'Drop at an ICT e-waste bin.'],
    },
    singaporeNote: 'Power banks are ICT equipment, NOT portable battery-only bins.',
    guideUrl: 'https://binwhere.sg/items/power-bank',
  },
  {
    slug: 'fridge-washing-machine',
    name: 'Fridge / Washing Machine',
    aliases: ['Refrigerator', 'Dryer', 'Air conditioner'],
    result: {
      item: 'Fridge / Washing Machine',
      channel: 'ewaste',
      item_kind: 'large_household_appliance',
      status: 'special_handling',
      confidence: 0.95,
      reason: 'Large household appliances require ALBA doorstep collection.',
      preparation: ['Book ALBA doorstep collection.'],
    },
    singaporeNote: 'Too large for public e-waste bins.',
    guideUrl: 'https://binwhere.sg/items/fridge-washing-machine',
  },
  {
    slug: 'mattress',
    name: 'Mattress',
    aliases: [],
    result: {
      item: 'Mattress',
      channel: 'bulky_waste',
      status: 'special_handling',
      confidence: 0.95,
      reason: 'Arrange HDB Town Council bulky waste disposal.',
      preparation: ['Contact Town Council to schedule removal.'],
    },
    singaporeNote: 'Do not leave mattresses at blue bins.',
    guideUrl: 'https://binwhere.sg/items/mattress',
  },
  {
    slug: 't-shirt',
    name: 'T-Shirt',
    aliases: ['Old clothes', 'Used clothing'],
    result: {
      item: 'T-Shirt',
      channel: 'textile',
      status: 'recyclable',
      confidence: 0.95,
      reason: 'Clean dry textiles can be dropped into Cloop textile bins.',
      preparation: ['Ensure clean and dry.', 'Place in a sealed bag inside Cloop bin.'],
    },
    singaporeNote: 'Only clean and dry textiles.',
    guideUrl: 'https://binwhere.sg/items/t-shirt',
  },
  {
    slug: 'disposable-coffee-cup',
    name: 'Disposable Coffee Cup',
    aliases: ['Starbucks paper cup', 'Takeaway kopi cup'],
    result: {
      item: 'Disposable Coffee Cup',
      channel: 'general_waste',
      status: 'not_recyclable',
      confidence: 0.95,
      reason: 'Plastic-lined paper cups are not recyclable in Singapore blue bins.',
      preparation: ['Dispose in general waste.'],
    },
    singaporeNote: 'Plastic lining makes paper cups non-recyclable.',
    guideUrl: 'https://binwhere.sg/items/disposable-coffee-cup',
  },
  {
    slug: 'old-books-and-textbooks',
    name: 'Old Books & Textbooks',
    aliases: ['School textbooks', 'Novels'],
    result: {
      item: 'Old Books & Textbooks',
      channel: 'donation',
      status: 'recyclable',
      confidence: 0.95,
      reason: 'Usable books can be donated via reuse channels.',
      preparation: ['Ensure pages are clean and dry.'],
    },
    singaporeNote: 'Donate usable books before blue-bin recycling.',
    guideUrl: 'https://binwhere.sg/items/old-books-and-textbooks',
  },
];

const FIXTURE_POINTS: McpPointRecord[] = [
  {
    channel: 'blue_bin',
    name: 'Blk 123 Ang Mo Kio Ave 6',
    address: 'Ang Mo Kio',
    postalCode: '560123',
    lat: 1.371,
    lng: 103.845,
  },
  {
    channel: 'return_point',
    name: 'AMK Hub FairPrice RVM',
    address: '53 Ang Mo Kio Ave 3',
    postalCode: '569933',
    lat: 1.3693,
    lng: 103.8485,
    openingHours: 'Daily 08:00–22:00',
  },
  {
    channel: 'ewaste',
    name: 'Battery-Only Box Near AMK',
    address: '10 Ang Mo Kio St 12',
    postalCode: '560010',
    lat: 1.3712,
    lng: 103.8452,
    accepts: 'Batteries',
    ewasteAccepts: ['battery'],
  },
  {
    channel: 'ewaste',
    name: 'ALBA ICT Bin Bishan',
    address: '9 Bishan Place',
    postalCode: '579837',
    lat: 1.3508,
    lng: 103.8485,
    accepts: 'ICT equipment, Batteries, Lamps',
    ewasteAccepts: ['ict', 'battery', 'lamp'],
  },
  {
    channel: 'donation',
    name: 'Books Reuse Corner',
    address: '20 Tampines Central 1',
    postalCode: '529538',
    lat: 1.3542,
    lng: 103.9448,
    accepts: 'Books, Toys',
    donationCategories: ['Books', 'Toys'],
  },
  {
    channel: 'donation',
    name: 'Clothing Only Donation',
    address: '22 Tampines Central 1',
    postalCode: '529539',
    lat: 1.354,
    lng: 103.945,
    accepts: 'Clothing',
    donationCategories: ['Clothing'],
  },
];

const handler = createMcpHandler({
  guides: FIXTURE_GUIDES,
  points: FIXTURE_POINTS,
  dataDate: '2026-12-15',
  serverVersion: '0.1.0',
});

function callTool<T>(name: string, args: Record<string, unknown>, id = 1) {
  const outcome = handler.handleMessage({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  });
  assert.ok(outcome.response, 'tools/call must return a JSON-RPC response');
  assert.equal(outcome.response.error, undefined, `unexpected JSON-RPC error: ${JSON.stringify(outcome.response.error)}`);
  const result = outcome.response.result as { isError?: boolean; content: Array<{ text: string }>; structuredContent?: T };
  return result;
}

// 1. Protocol & schema checks
{
  const init = handler.handleMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', clientInfo: { name: 'test', version: '1.0' } },
  });
  assert.equal(init.ok, true);
  assert.equal((init.response?.result as { protocolVersion: string }).protocolVersion, '2025-06-18');

  const notif = handler.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif.response, null);
  assert.equal(notif.ok, true);

  const ping = handler.handleMessage({ jsonrpc: '2.0', id: 'p1', method: 'ping' });
  assert.deepEqual(ping.response?.result, {});

  const batch = handler.handleMessage([{ jsonrpc: '2.0', id: 1, method: 'ping' }]);
  assert.equal(batch.invalidRequest, true);
  assert.equal(batch.response?.error?.code, -32600);

  const listed = handler.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const tools = (listed.response?.result as { tools: typeof MCP_TOOLS }).tools;
  assert.equal(tools.length, 2);
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.annotations.openWorldHint, false);
    const schema = tool.inputSchema as Record<string, unknown>;
    assert.equal(schema.oneOf, undefined, `${tool.name} must not use top-level oneOf`);
    assert.equal(schema.anyOf, undefined, `${tool.name} must not use top-level anyOf`);
  }
}

// 2. Guidance tool tests
{
  const milo = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'Milo packet drink' });
  assert.equal(milo.isError, undefined);
  assert.equal(milo.structuredContent?.channel, 'blue_bin');
  assert.equal(milo.structuredContent?.bcrs_eligible, 'no');
  assert.equal(milo.structuredContent?.next_lookup_channel, 'blue_bin');

  const kopi = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'Kopi plastic bag' });
  assert.equal(kopi.structuredContent?.channel, 'general_waste');
  assert.equal(kopi.structuredContent?.next_lookup_channel, null);

  const canUnknownMark = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: '100PLUS 325ml can',
    container_material: 'metal',
    volume_ml: 325,
    condition: 'clean',
    deposit_mark: 'unknown',
  });
  assert.equal(canUnknownMark.structuredContent?.channel, 'return_point');
  assert.equal(canUnknownMark.structuredContent?.bcrs_eligible, 'unknown');
  assert.equal(canUnknownMark.structuredContent?.next_lookup_channel, 'return_point');

  const canWithMark = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: '100PLUS 325ml can',
    container_material: 'metal',
    volume_ml: 325,
    condition: 'clean',
    deposit_mark: 'yes',
  });
  assert.equal(canWithMark.structuredContent?.channel, 'return_point');
  assert.equal(canWithMark.structuredContent?.bcrs_eligible, 'yes');

  const canNoMark = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: '100PLUS 325ml can',
    container_material: 'metal',
    volume_ml: 325,
    deposit_mark: 'no',
  });
  assert.equal(canNoMark.structuredContent?.channel, 'blue_bin');
  assert.equal(canNoMark.structuredContent?.bcrs_eligible, 'no');

  const crushedCan = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: '100PLUS 325ml can',
    container_material: 'metal',
    volume_ml: 325,
    condition: 'crushed_or_damaged',
  });
  assert.equal(crushedCan.structuredContent?.channel, 'blue_bin');
  assert.equal(crushedCan.structuredContent?.bcrs_eligible, 'no');

  const yakult = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: 'Yakult bottle',
    container_material: 'plastic',
    volume_ml: 100,
    condition: 'clean',
  });
  assert.equal(yakult.structuredContent?.channel, 'blue_bin');
  assert.equal(yakult.structuredContent?.bcrs_eligible, 'no');

  const fiveLitre = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: '5L water jug',
    container_material: 'plastic',
    volume_ml: 5000,
  });
  assert.equal(fiveLitre.structuredContent?.channel, 'blue_bin');
  assert.equal(fiveLitre.structuredContent?.bcrs_eligible, 'no');

  const dirtyBottle = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: 'PET drink bottle',
    condition: 'dirty',
  });
  assert.equal(dirtyBottle.structuredContent?.channel, 'general_waste');
  assert.equal(dirtyBottle.structuredContent?.bcrs_eligible, 'no');

  const powerBank = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'power bank' });
  assert.equal(powerBank.structuredContent?.channel, 'ewaste');
  assert.equal(powerBank.structuredContent?.item_kind, 'ict_equipment');
  assert.equal(powerBank.structuredContent?.next_lookup_channel, 'ewaste');

  const aircon = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'broken aircon' });
  assert.equal(aircon.structuredContent?.channel, 'ewaste');
  assert.equal(aircon.structuredContent?.item_kind, 'large_household_appliance');
  assert.equal(aircon.structuredContent?.next_lookup_channel, null);
  assert.match(aircon.structuredContent?.note ?? '', /alba-ewaste\.sg/);

  const pmd = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'old PMD e-scooter' });
  assert.equal(pmd.structuredContent?.channel, 'ewaste');
  assert.equal(pmd.structuredContent?.item_kind, 'electric_mobility_device');
  assert.equal(pmd.structuredContent?.next_lookup_channel, null);

  const mattress = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'broken mattress' });
  assert.equal(mattress.structuredContent?.channel, 'bulky_waste');
  assert.equal(mattress.structuredContent?.next_lookup_channel, null);

  const dirtyShirt = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'T-shirt', condition: 'dirty' });
  assert.equal(dirtyShirt.structuredContent?.channel, 'general_waste');

  const unknown = callTool<GuidanceOutput>('get_sg_recycling_guidance', { item: 'Nespresso coffee capsule' });
  assert.equal(unknown.structuredContent?.resolution_status, 'no_match');
  assert.equal(unknown.structuredContent?.channel, null);

  const needsInfo = callTool<GuidanceOutput>('get_sg_recycling_guidance', {
    item: 'unlabelled drink container',
    volume_ml: 330,
  });
  assert.equal(needsInfo.structuredContent?.resolution_status, 'needs_info');
  assert.equal(needsInfo.structuredContent?.channel, null);
}

// 3. Find points tool tests
{
  // Exact 6-digit postal code within 1 km
  const byPostal = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'return_point',
    location: '560123',
  });
  assert.equal(byPostal.isError, undefined);
  assert.equal(byPostal.structuredContent?.location_precision, 'postal');
  assert.equal(byPostal.structuredContent?.search_radius_km, 1);
  assert.equal(byPostal.structuredContent?.points[0]?.name, 'AMK Hub FairPrice RVM');
  assert.doesNotMatch(byPostal.structuredContent?.points[0]?.map_url ?? '', /560123|1\.37|103\.84/);

  // 2-digit postal sector fallback
  const bySector = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'blue_bin',
    location: '569999',
  });
  assert.equal(bySector.structuredContent?.location_precision, 'sector');
  assert.match(bySector.structuredContent?.note ?? '', /sector 56/);

  // ICT filtering excludes closer battery-only box and expands 1 km -> 5 km
  const ict = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'ewaste',
    item_kind: 'ict_equipment',
    location: '560123',
  });
  assert.equal(ict.structuredContent?.search_radius_km, 5);
  assert.equal(ict.structuredContent?.points.length, 1);
  assert.equal(ict.structuredContent?.points[0]?.name, 'ALBA ICT Bin Bishan');

  // Nearest-point fallback beyond 5 km
  const fallback = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'donation',
    item_kind: 'books',
    location: 'Ang Mo Kio',
  });
  assert.equal(fallback.structuredContent?.location_precision, 'area');
  assert.ok((fallback.structuredContent?.search_radius_km ?? 0) > 5);
  assert.equal(fallback.structuredContent?.points[0]?.name, 'Books Reuse Corner');
  assert.match(fallback.structuredContent?.note ?? '', /within 5 km/);

  // Chinese planning area name & abbreviation alias
  const zhArea = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'donation',
    location: '淡滨尼',
  });
  assert.equal(zhArea.isError, undefined);
  assert.equal(zhArea.structuredContent?.resolved_location, 'Tampines');
  assert.equal(zhArea.structuredContent?.search_radius_km, 1);

  // Ambiguous area returns actionable candidates
  const jurong = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'blue_bin',
    location: 'Jurong',
  });
  assert.equal(jurong.isError, true);
  assert.match(jurong.content[0].text, /Jurong East/);
  assert.match(jurong.content[0].text, /Jurong West/);

  // Out-of-bounds coordinates rejected
  const outOfSg = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'blue_bin',
    lat: 22.3193,
    lng: 114.1694,
  });
  assert.equal(outOfSg.isError, true);
  assert.match(outOfSg.content[0].text, /outside Singapore/);

  // Both location and lat/lng rejected
  const both = callTool<FindPointsOutput>('find_recycling_points', {
    channel: 'blue_bin',
    location: 'Tampines',
    lat: 1.3538,
    lng: 103.9467,
  });
  assert.equal(both.isError, true);
}

// Sparse channels still use the public MCP ladder, even when the apps start at 2 km.
{
  const origin = { lat: 1.3, lng: 103.8 };
  const furniture = { ...origin, channel: 'donation', item_kind: 'furniture' } as const;
  const site = (name: string, lat: number): McpPointRecord => ({
    name, lat, lng: origin.lng, channel: 'donation', donationCategories: ['Furniture'], address: 'Test Road', postalCode: '',
  });
  function lookup(input: FindPointsInput, points: McpPointRecord[]) {
    const result = findSingaporeRecyclingPoints(input, points, buildPostalIndex(points), '2026-12-15');
    assert.ok(result.ok);
    return result.data;
  }
  const close = site('Close', 1.303);
  const middle = site('Middle', 1.312);
  const outer = site('Outer', 1.325);
  const books = { ...site('Books', 1.301), donationCategories: ['Books'] };
  const first = lookup(furniture, [outer, books, middle, close]);
  assert.deepEqual(first, {
    channel: 'donation', resolved_location: '1.3000, 103.8000', location_precision: 'exact',
    search_radius_km: 1, data_date: '2026-12-15', count: 1,
    points: [{ name: 'Close', address: 'Test Road', straight_line_km: 0.33, map_url: 'https://binwhere.sg/map?layer=donation' }],
  });
  const expanded = lookup(furniture, [outer, books, middle]);
  assert.equal(expanded.search_radius_km, 5);
  assert.deepEqual(expanded.points.map(p => p.name), ['Middle', 'Outer']);
  assert.equal(expanded.note, undefined);

  const small = lookup({ ...origin, channel: 'ewaste', item_kind: 'other_electrical' }, [
    { ...close, channel: 'ewaste', ewasteAccepts: ['all_regulated'] },
    { ...middle, channel: 'ewaste', ewasteAccepts: ['non_regulated'] },
  ]);
  assert.equal(small.search_radius_km, 5);
  assert.deepEqual(small.points.map(p => p.name), ['Middle']);
  assert.equal(small.points[0].map_url, 'https://binwhere.sg/map?layer=ewaste&ewaste=non_regulated');

  const many = Array.from({ length: 11 }, (_, i) => site(String(i), 1.301 + i * 0.0005));
  const far = [site('D', 1.38), site('B', 1.36), books, site('C', 1.37), site('A', 1.35)];
  for (const limit of [undefined, 1, 2, 5, 10]) {
    const input = { ...furniture, limit };
    const validated = validateFindPointsInput(input);
    assert.ok(validated.ok);
    assert.equal(validated.data.limit, limit ?? 5);
    assert.equal(lookup(input, many).count, limit ?? 5);
    const nearest = lookup(input, far);
    const names = ['A', 'B', 'C'].slice(0, limit ?? 5);
    assert.deepEqual(nearest.points.map(p => p.name), names);
    assert.equal(nearest.count, names.length);
    assert.equal(nearest.search_radius_km, [6, 7, 8][names.length - 1]);
    assert.equal(nearest.note, 'No matching points found within 5 km; showing the nearest available point(s) in Singapore.');
  }
  for (const limit of [0, 11, 1.5, '5', null]) assert.equal(validateFindPointsInput({ ...furniture, limit }).ok, false);
  const empty = lookup(furniture, [books]);
  assert.equal(empty.search_radius_km, 5);
  assert.deepEqual(empty.points, []);
  assert.equal(empty.note, undefined);
  console.log('PASS MCP sparse eligibility, 1/5 km cutoff, custom limits, capped nearest fallback and empty results');
}

{
  const point = { type: 'Point', coordinates: [103.82, 1.33] };
  const readLayer = (layer: string) => layer === 'ewaste' ? [
    { geometry: point, properties: { OBJECTID: 12, DESCRIPTION: 'unknown' } },
    { geometry: point, properties: { DESCRIPTION: 'E-waste collection drive; E-waste accepted: All regulated consumer products under First Schedule at https://go.gov.sg/prod-def-sl' } },
    { geometry: point, properties: { Description: '<th>DESCRIPTION</th><td> Bin collection; E-waste accepted: Batteries only </td>' } },
    { geometry: { type: 'Polygon', coordinates: [] }, properties: {} },
  ] : [];
  assert.throws(() => readMcpSnapshot({}, readLayer, 'verified'), /OBJECTID 12: unknown DESCRIPTION/);
  const external = readMcpSnapshot({}, readLayer, 'external');
  assert.equal(external.dataDate, 'unknown');
  const site = { channel: 'ewaste', name: 'E-Waste Point', address: '', postalCode: '', lat: 1.33, lng: 103.82 };
  assert.deepEqual(external.points, [site, site, { ...site, accepts: 'Batteries', ewasteAccepts: ['battery'] }]);
  console.log('PASS verified snapshots reject unknown descriptions, external snapshots retain untagged sites');
}

console.log('All @binwhere/mcp unit tests passed');
