import {
  ALBA_COLLECTION_URL,
  applyBeverageActionPolicy,
  applyItemKindPolicy,
  getResultDestinationQuery,
  requiresEwasteCollection,
  type BeverageEvidence,
  type ChannelType,
  type ClassifyResult,
  type ItemKind,
} from '@binwhere/core';
import type {
  ContainerMaterial,
  DepositMarkState,
  GuidanceInput,
  GuidanceOutput,
  ItemCondition,
  McpItemGuide,
} from './types';

const VALID_MATERIALS = new Set<ContainerMaterial>(['plastic', 'metal', 'glass', 'carton', 'other']);
const VALID_CONDITIONS = new Set<ItemCondition>(['clean', 'dirty', 'crushed_or_damaged']);
const VALID_DEPOSIT_MARKS = new Set<DepositMarkState>(['yes', 'no', 'unknown']);

const BEVERAGE_GUIDE_SLUGS = new Set([
  'pet-drink-bottle',
  'aluminium-drink-can',
  'milk-carton-tetra-pak',
  'milo-packet-drink',
  'glass-bottle',
  'glass-beer-bottle',
  'wine-bottle',
  'bubble-tea-cup',
  'disposable-coffee-cup',
  'kopi-plastic-bag',
]);

const DONATION_SLUG_KIND: Readonly<Record<string, ItemKind>> = {
  'old-books-and-textbooks': 'books',
  'toys-and-plushies': 'toys',
};

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'my', 'our', 'this', 'that', 'in', 'of', 'for', 'to', 'with', 'without', 'and', 'or',
  'sg', 'singapore', 'old', 'used', 'empty', 'clean', 'dirty', 'soiled', 'greasy', 'oily', 'broken',
  'crushed', 'squashed', 'dented', 'damaged', 'flattened', 'small', 'large', 'big', 'new', 'unwanted',
  'item', 'items', 'recycle', 'recycling', 'throw', 'dispose', 'disposal', 'where',
]);

const GENERIC_SINGLE_TOKENS = new Set([
  'plastic', 'glass', 'metal', 'paper', 'wood', 'wooden', 'bottle', 'can', 'box', 'bag', 'cup',
  'container', 'pack', 'packet', 'coffee', 'tea', 'drink', 'food', 'water', 'oil', 'electric',
  'electronic', 'waste', 'bin', 'clean', 'dirty', 'broken', 'light', 'bulb', 'tube',
]);

function singularize(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('sses')) return token.slice(0, -2);
  if (token.endsWith('xes') || token.endsWith('ches') || token.endsWith('shes')) return token.slice(0, -2);
  if (token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us') && !token.endsWith('is')) {
    return token.slice(0, -1);
  }
  return token;
}

function normalizePhrase(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function tokenize(value: string): string[] {
  const norm = normalizePhrase(value);
  if (!norm) return [];
  return norm.split(' ').map(singularize).filter(Boolean);
}

function meaningfulTokens(tokens: readonly string[]): string[] {
  return tokens.filter((token) => !STOP_WORDS.has(token) && !/^\d+(?:ml|l|g|kg)?$/.test(token));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholePhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const pattern = new RegExp(`(?:^| )${escapeRegExp(needle)}(?: |$)`);
  return pattern.test(haystack);
}

function scorePhrase(queryNorm: string, querySingNorm: string, queryMeaningful: readonly string[], candidate: string): number {
  const candNorm = normalizePhrase(candidate);
  if (!candNorm) return 0;
  const candTokens = tokenize(candidate);
  const candSingNorm = candTokens.join(' ');
  const candMeaningful = meaningfulTokens(candTokens);

  if (queryNorm === candNorm || querySingNorm === candSingNorm) return 100;

  // Full candidate phrase found inside query (e.g. "crushed 100plus can" contains "100plus can").
  if (candMeaningful.length >= 2 && (containsWholePhrase(queryNorm, candNorm) || containsWholePhrase(querySingNorm, candSingNorm))) {
    return 84 + Math.min(10, candMeaningful.length * 2);
  }
  if (candMeaningful.length === 1 && !GENERIC_SINGLE_TOKENS.has(candMeaningful[0])
    && (containsWholePhrase(queryNorm, candNorm) || containsWholePhrase(querySingNorm, candSingNorm))) {
    return 82;
  }

  // Full query found inside candidate phrase (e.g. "milo packet" inside "milo packet drink").
  if (queryMeaningful.length >= 2 && (containsWholePhrase(candNorm, queryNorm) || containsWholePhrase(candSingNorm, querySingNorm))) {
    return 78 + Math.min(8, queryMeaningful.length * 2);
  }
  if (queryMeaningful.length === 1 && !GENERIC_SINGLE_TOKENS.has(queryMeaningful[0]) && candMeaningful.includes(queryMeaningful[0])) {
    return 72;
  }

  if (queryMeaningful.length === 0 || candMeaningful.length === 0) return 0;

  const querySet = new Set(queryMeaningful);
  const candSet = new Set(candMeaningful);
  let overlap = 0;
  let nonGenericOverlap = 0;
  for (const token of candSet) {
    if (querySet.has(token)) {
      overlap += 1;
      if (!GENERIC_SINGLE_TOKENS.has(token)) nonGenericOverlap += 1;
    }
  }
  if (overlap === 0) return 0;

  const candCoverage = overlap / candSet.size;
  const queryCoverage = overlap / querySet.size;

  // Avoid false positives like "coffee capsule" matching "disposable coffee cup" on "coffee" alone.
  if (overlap === 1 && nonGenericOverlap === 0) return 0;
  if (candSet.size >= 2 && overlap < 2 && nonGenericOverlap === 0) return 0;

  if (candCoverage >= 0.75 && queryCoverage >= 0.5) {
    return 65 + Math.round((candCoverage + queryCoverage) * 10);
  }
  if (overlap >= 2 && candCoverage >= 0.65) {
    return 62 + Math.min(10, overlap * 3);
  }
  return 0;
}

function matchGuide(item: string, guides: readonly McpItemGuide[]): McpItemGuide | null {
  const queryNorm = normalizePhrase(item);
  const queryTokens = tokenize(item);
  const querySingNorm = queryTokens.join(' ');
  const queryMeaningful = meaningfulTokens(queryTokens);

  let best: McpItemGuide | null = null;
  let bestScore = 0;

  for (const guide of guides) {
    const candidates = [guide.name, guide.slug.replace(/-/g, ' '), ...guide.aliases];
    let guideScore = 0;
    for (const candidate of candidates) {
      const score = scorePhrase(queryNorm, querySingNorm, queryMeaningful, candidate);
      if (score > guideScore) guideScore = score;
    }
    if (guideScore > bestScore) {
      bestScore = guideScore;
      best = guide;
    }
  }

  return bestScore >= 62 ? best : null;
}

function parseInlineVolumeMl(item: string): number | undefined {
  const mlMatch = item.match(/\b(\d+(?:\.\d+)?)\s*ml\b/i);
  if (mlMatch) {
    const parsed = Number.parseFloat(mlMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const litreMatch = item.match(/\b(\d+(?:\.\d+)?)\s*(?:l|litre|litres|liter|liters)\b/i);
  if (litreMatch) {
    const parsed = Number.parseFloat(litreMatch[1]) * 1000;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function inferVolumeRange(volumeMl: number | undefined): BeverageEvidence['volume_range'] {
  if (volumeMl === undefined) return 'unknown';
  if (volumeMl < 150) return 'below_150ml';
  if (volumeMl <= 3000) return '150ml_to_3l';
  return 'above_3l';
}

function isPmdOrEbike(itemNorm: string): boolean {
  return /\b(?:pmd|e scooter|escooter|electric scooter|e bike|ebike|power assisted bicycle|pab|mobility scooter|hoverboard)\b/.test(itemNorm);
}

function isLargeApplianceText(itemNorm: string): boolean {
  return /\b(?:aircon|air con|air conditioner|washing machine|washer|fridge|refrigerator|clothes dryer|dryer|chest freezer|dishwasher)\b/.test(itemNorm);
}

function hasBeverageCue(itemNorm: string): boolean {
  return /\b(?:drink|beverage|soda|coke|cola|pepsi|sprite|100plus|100 plus|yakult|beer|tea|juice|water|milk|milo|kopi|teh|soya|soy|isotonic|sparkling|mineral|pokka|yeo|bottle|can|jug|carton|tetra pak)\b/.test(itemNorm);
}

function hasNonBeverageBottleCue(itemNorm: string): boolean {
  return /\b(?:shampoo|detergent|bleach|soap|lotion|sauce|oil|vinegar|ketchup|medicine|pill|cleaning|pesticide|paint|motor oil|cosmetic|perfume|jam|jar)\b/.test(itemNorm);
}

function inferBeverageFormAndMaterial(
  itemNorm: string,
  guide: McpItemGuide | null,
  explicitMaterial: ContainerMaterial | undefined,
): { form: BeverageEvidence['form']; material: BeverageEvidence['material'] } {
  let form: BeverageEvidence['form'] = 'unknown';
  let material: BeverageEvidence['material'] = 'unknown';

  if (guide) {
    switch (guide.slug) {
      case 'pet-drink-bottle':
        form = 'bottle';
        material = 'plastic';
        break;
      case 'aluminium-drink-can':
        form = 'can';
        material = 'metal';
        break;
      case 'milk-carton-tetra-pak':
      case 'milo-packet-drink':
        form = 'carton';
        material = 'composite';
        break;
      case 'glass-bottle':
      case 'glass-beer-bottle':
      case 'wine-bottle':
        form = 'bottle';
        material = 'glass';
        break;
      case 'bubble-tea-cup':
        form = 'cup';
        material = 'plastic';
        break;
      case 'disposable-coffee-cup':
        form = 'cup';
        material = 'composite';
        break;
      case 'kopi-plastic-bag':
        form = 'pouch';
        material = 'plastic';
        break;
      default:
        break;
    }
  }

  if (form === 'unknown') {
    if (/\b(?:carton|tetra pak|packet drink|juice box|drink box)\b/.test(itemNorm)) form = 'carton';
    else if (/\b(?:can|tin)\b/.test(itemNorm)) form = 'can';
    else if (/\b(?:bottle|jug|flask)\b/.test(itemNorm)) form = 'bottle';
    else if (/\b(?:pouch|sachet|bag)\b/.test(itemNorm)) form = 'pouch';
    else if (/\bcup\b/.test(itemNorm)) form = 'cup';
  }

  if (material === 'unknown') {
    if (/\b(?:carton|tetra pak)\b/.test(itemNorm)) material = 'composite';
    else if (/\b(?:aluminium|aluminum|metal|steel|tin)\b/.test(itemNorm)) material = 'metal';
    else if (/\b(?:pet|plastic|hdpe)\b/.test(itemNorm)) material = 'plastic';
    else if (/\bglass\b/.test(itemNorm)) material = 'glass';
    else if (form === 'can') material = 'metal';
  }

  if (explicitMaterial) {
    if (explicitMaterial === 'carton') {
      form = 'carton';
      material = 'composite';
    } else {
      material = explicitMaterial;
    }
  }

  return { form, material };
}

function inferTextCondition(itemNorm: string): ItemCondition | undefined {
  if (/\b(?:dirty|oily|greasy|soiled|stained|food waste|food residue|mouldy|moldy|rotten)\b/.test(itemNorm)) {
    return 'dirty';
  }
  if (/\b(?:crushed|squashed|flattened|dented|damaged barcode|torn barcode|no barcode|smashed|shattered)\b/.test(itemNorm)) {
    return 'crushed_or_damaged';
  }
  return undefined;
}

function inferTextNoDepositMark(itemNorm: string): boolean {
  return /\b(?:no deposit mark|without deposit mark|no sg mark|no singapore mark|unmarked|no 10c|no 10 cent)\b/.test(itemNorm);
}

function inferPurchasedOutsideSg(itemNorm: string): boolean {
  return /\b(?:bought in malaysia|bought in jb|from malaysia|from jb|bought overseas|overseas drink|imported without)\b/.test(itemNorm);
}

function inferBaseChannelForBeverage(
  guide: McpItemGuide | null,
  form: BeverageEvidence['form'],
  material: BeverageEvidence['material'],
  contaminated: boolean,
): ClassifyResult {
  if (guide) {
    return { ...guide.result };
  }
  if (contaminated) {
    return {
      item: 'Beverage container',
      channel: 'general_waste',
      status: 'not_recyclable',
      confidence: 0.9,
      reason: 'Contaminated containers cannot be recycled and should go into general waste.',
      preparation: ['Dispose of the soiled container in general waste.'],
    };
  }
  if (form === 'carton' || material === 'glass' || material === 'plastic' || material === 'metal') {
    return {
      item: 'Beverage container',
      channel: 'blue_bin',
      status: 'recyclable',
      confidence: 0.9,
      reason: 'Empty, rinsed beverage containers can be recycled in Singapore blue bins when outside BCRS.',
      preparation: ['Empty all liquid.', 'Give a quick rinse and let dry.', 'Place in the blue recycling bin.'],
    };
  }
  return {
    item: 'Beverage container',
    channel: null,
    status: 'not_sure',
    confidence: 0.4,
    reason: 'Specify the container material (plastic, metal, glass, or carton) to determine Singapore recycling rules.',
    preparation: ['Check whether it is a plastic bottle, metal can, glass bottle, or carton.'],
  };
}

export function validateGuidanceInput(raw: unknown): { ok: true; data: GuidanceInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Arguments must be a JSON object with at least "item".' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.item !== 'string' || obj.item.trim().length === 0) {
    return { ok: false, error: '"item" must be a non-empty string (e.g. "Milo packet drink", "100PLUS 325ml can", "power bank").' };
  }
  const item = obj.item.trim();
  if (item.length > 200) {
    return { ok: false, error: '"item" must be 200 characters or fewer.' };
  }

  let container_material: ContainerMaterial | undefined;
  if (obj.container_material !== undefined) {
    if (typeof obj.container_material !== 'string' || !VALID_MATERIALS.has(obj.container_material as ContainerMaterial)) {
      return { ok: false, error: '"container_material" must be one of: plastic, metal, glass, carton, other.' };
    }
    container_material = obj.container_material as ContainerMaterial;
  }

  let volume_ml: number | undefined;
  if (obj.volume_ml !== undefined) {
    if (typeof obj.volume_ml !== 'number' || !Number.isFinite(obj.volume_ml) || obj.volume_ml <= 0 || obj.volume_ml > 100_000) {
      return { ok: false, error: '"volume_ml" must be a positive number in millilitres (up to 100000).' };
    }
    volume_ml = obj.volume_ml;
  }

  let condition: ItemCondition | undefined;
  if (obj.condition !== undefined) {
    if (typeof obj.condition !== 'string' || !VALID_CONDITIONS.has(obj.condition as ItemCondition)) {
      return { ok: false, error: '"condition" must be one of: clean, dirty, crushed_or_damaged.' };
    }
    condition = obj.condition as ItemCondition;
  }

  let deposit_mark: DepositMarkState | undefined;
  if (obj.deposit_mark !== undefined) {
    if (typeof obj.deposit_mark !== 'string' || !VALID_DEPOSIT_MARKS.has(obj.deposit_mark as DepositMarkState)) {
      return { ok: false, error: '"deposit_mark" must be one of: yes, no, unknown.' };
    }
    deposit_mark = obj.deposit_mark as DepositMarkState;
  }

  return {
    ok: true,
    data: { item, container_material, volume_ml, condition, deposit_mark },
  };
}

function buildBulkyWasteOutput(item: string, guide: McpItemGuide | null, condition: ItemCondition | undefined): GuidanceOutput {
  const usableHint = condition === 'dirty' || condition === 'crushed_or_damaged'
    ? 'Damaged or soiled bulky items are not accepted by donation channels; book Town Council or condo bulky waste removal.'
    : 'If the furniture is still clean and in reusable condition, you may optionally call find_recycling_points with channel="donation" and item_kind="furniture". Otherwise arrange Town Council (HDB) or condo management bulky waste disposal.';

  return {
    item: guide?.name ?? item,
    resolution_status: 'resolved',
    channel: 'bulky_waste',
    status: 'special_handling',
    bcrs_eligible: 'no',
    summary: guide?.result.reason ?? 'Bulky items cannot go into blue recycling bins or chute rooms; arrange HDB Town Council or estate bulky waste removal.',
    preparation: guide?.result.preparation?.length
      ? [...guide.result.preparation]
      : ['Contact your HDB Town Council (often free for eligible HDB flats, up to 3 items/month) or condo management to schedule bulky waste removal.'],
    next_lookup_channel: null,
    note: usableHint,
    ...(guide?.guideUrl ? { guide_url: guide.guideUrl } : {}),
  };
}

export function getSingaporeRecyclingGuidance(
  input: GuidanceInput,
  guides: readonly McpItemGuide[],
): GuidanceOutput {
  const itemNorm = normalizePhrase(input.item);
  const guide = matchGuide(input.item, guides);
  const effectiveCondition = input.condition ?? inferTextCondition(itemNorm);

  // 1. Regulated doorstep e-waste (PMDs / large household appliances) always follows ALBA collection policy.
  if (isPmdOrEbike(itemNorm)) {
    const base: ClassifyResult = {
      item: input.item,
      channel: 'ewaste',
      status: 'special_handling',
      confidence: 0.95,
      reason: 'Electric mobility devices (PMDs/PABs) are regulated e-waste in Singapore.',
      preparation: [],
    };
    const ruled = applyItemKindPolicy(base, 'electric_mobility_device', 'en');
    return {
      item: input.item,
      resolution_status: 'resolved',
      channel: ruled.channel,
      status: ruled.status,
      bcrs_eligible: 'no',
      summary: ruled.reason,
      preparation: [...(ruled.preparation ?? [])],
      next_lookup_channel: null,
      item_kind: ruled.item_kind,
      note: `Regulated electric mobility devices require ALBA doorstep collection or an all-regulated drop-off point. Book collection at ${ALBA_COLLECTION_URL}.`,
    };
  }

  if (isLargeApplianceText(itemNorm) || (guide?.result.channel === 'ewaste' && guide.result.item_kind === 'large_household_appliance')) {
    const base: ClassifyResult = guide
      ? { ...guide.result }
      : {
          item: input.item,
          channel: 'ewaste',
          status: 'special_handling',
          confidence: 0.95,
          reason: 'Large household appliances are regulated e-waste in Singapore.',
          preparation: [],
        };
    const ruled = applyItemKindPolicy(base, 'large_household_appliance', 'en');
    return {
      item: guide?.name ?? input.item,
      resolution_status: 'resolved',
      channel: ruled.channel,
      status: ruled.status,
      bcrs_eligible: 'no',
      summary: ruled.reason,
      preparation: [...(ruled.preparation ?? [])],
      next_lookup_channel: null,
      item_kind: ruled.item_kind,
      note: `Too large for public e-waste bins. Book ALBA doorstep collection (${ALBA_COLLECTION_URL}) or request 1-for-1 retailer take-back when replacing.`,
      ...(guide?.guideUrl ? { guide_url: guide.guideUrl } : {}),
    };
  }

  // 2. Beverage container & BCRS policy path (handled by @binwhere/core's applyBeverageActionPolicy).
  const hasExplicitBeverageParams =
    input.container_material !== undefined ||
    input.volume_ml !== undefined ||
    input.deposit_mark !== undefined;
  const isBeverageGuide = guide !== null && BEVERAGE_GUIDE_SLUGS.has(guide.slug);
  const looksLikeBeverage =
    !hasNonBeverageBottleCue(itemNorm) &&
    (isBeverageGuide || hasExplicitBeverageParams || (guide === null && hasBeverageCue(itemNorm)));

  // Do not send clearly non-beverage matched guides (like power bank or shampoo bottle) into BCRS
  // unless explicit beverage container parameters were supplied.
  if (looksLikeBeverage && (isBeverageGuide || guide === null || hasExplicitBeverageParams)) {
    const volumeMl = input.volume_ml ?? parseInlineVolumeMl(input.item);
    const { form, material } = inferBeverageFormAndMaterial(itemNorm, guide, input.container_material);
    const contaminated = effectiveCondition === 'dirty';
    const damaged = effectiveCondition === 'crushed_or_damaged';
    const explicitNoMark = input.deposit_mark === 'no' || (input.deposit_mark === undefined && inferTextNoDepositMark(itemNorm));
    const purchasedOutside = input.deposit_mark !== 'yes' && inferPurchasedOutsideSg(itemNorm);

    // Takeaway cups and kopi bags are not pre-packaged BCRS containers even if clean.
    const isNonPrepackagedDrink = guide?.slug === 'bubble-tea-cup'
      || guide?.slug === 'disposable-coffee-cup'
      || guide?.slug === 'kopi-plastic-bag';

    if (!isNonPrepackagedDrink) {
      const evidence: BeverageEvidence = {
        beverage_product: 'prepackaged_beverage',
        visible_container_count: 'one',
        subject: 'single_prepackaged_beverage_container',
        form,
        material,
        volume_range: inferVolumeRange(volumeMl),
        damaged,
        contaminated,
        singapore_mark: input.deposit_mark === 'yes' ? 'readable' : 'unknown',
        explicitly_no_singapore_mark: explicitNoMark,
        purchased_outside_singapore: purchasedOutside,
      };

      const base = inferBaseChannelForBeverage(guide, form, material, contaminated);
      const ruled = applyBeverageActionPolicy(base, evidence, 'en', 'text');
      const destination = getResultDestinationQuery(ruled);

      if (ruled.channel === null || ruled.status === 'not_sure') {
        return {
          item: guide?.name ?? input.item,
          resolution_status: 'needs_info',
          channel: null,
          status: 'not_sure',
          bcrs_eligible: 'unknown',
          summary: ruled.reason,
          preparation: [...(ruled.preparation ?? [])],
          next_lookup_channel: null,
          note: 'Provide container_material (plastic, metal, glass, or carton) and volume_ml so Singapore BCRS vs blue-bin rules can be applied accurately.',
        };
      }

      const bcrsEligible: GuidanceOutput['bcrs_eligible'] =
        ruled.channel === 'return_point'
          ? (input.deposit_mark === 'yes' ? 'yes' : 'unknown')
          : 'no';

      const noteParts: string[] = [];
      if (ruled.channel === 'return_point') {
        if (input.deposit_mark === 'yes') {
          noteParts.push('Eligible for the S$0.10 BCRS refund at Return Right reverse vending machines. Keep uncrushed with barcode intact.');
        } else {
          noteParts.push('Eligible for S$0.10 BCRS refund only if printed with the Singapore Deposit Mark ("10¢ SG RETURN") and barcode intact. If unmarked, rinse and place in a blue recycling bin.');
        }
      } else if (guide?.singaporeNote) {
        noteParts.push(guide.singaporeNote);
      } else if (volumeMl !== undefined && (volumeMl < 150 || volumeMl > 3000)) {
        noteParts.push(`Volume (${volumeMl} ml) is outside Singapore's 150 ml–3 L BCRS range, so it carries no S$0.10 deposit.`);
      } else if (damaged) {
        noteParts.push('Crushed or barcode-damaged containers are rejected by BCRS reverse vending machines; place in a blue bin if clean.');
      }

      return {
        item: guide?.name ?? input.item,
        resolution_status: 'resolved',
        channel: ruled.channel,
        status: ruled.status,
        bcrs_eligible: bcrsEligible,
        summary: ruled.next_action ? `${ruled.next_action.title}: ${ruled.next_action.instruction}` : ruled.reason,
        preparation: [...(ruled.preparation ?? [])],
        next_lookup_channel: destination?.channel ?? null,
        ...(noteParts.length ? { note: noteParts.join(' ') } : {}),
        ...(guide?.guideUrl ? { guide_url: guide.guideUrl } : {}),
      };
    }
  }

  // 3. Curated Singapore production guide match (75 guides).
  if (guide) {
    // Bulky waste overrides donation routing to avoid misdirecting damaged furniture.
    if (guide.result.channel === 'bulky_waste') {
      return buildBulkyWasteOutput(input.item, guide, effectiveCondition);
    }

    // Dirty/food-soiled recyclables or textiles must go to general waste in Singapore.
    const cleanOnlyChannels: ChannelType[] = ['blue_bin', 'textile', 'donation'];
    if (effectiveCondition === 'dirty' && guide.result.channel && cleanOnlyChannels.includes(guide.result.channel)) {
      return {
        item: guide.name,
        resolution_status: 'resolved',
        channel: 'general_waste',
        status: 'not_recyclable',
        bcrs_eligible: 'no',
        summary: 'Food-stained, greasy, or soiled items contaminate recycling streams in Singapore and must go into general waste.',
        preparation: ['Dispose of the soiled item in general waste. If it can be rinsed clean and dried, recycle it instead.'],
        next_lookup_channel: null,
        note: guide.singaporeNote,
        guide_url: guide.guideUrl,
      };
    }

    let result: ClassifyResult = { ...guide.result };
    const inferredItemKind = result.item_kind ?? DONATION_SLUG_KIND[guide.slug];
    if (inferredItemKind) {
      result = applyItemKindPolicy(result, inferredItemKind, 'en');
    }

    const destination = getResultDestinationQuery(result);
    return {
      item: guide.name,
      resolution_status: 'resolved',
      channel: result.channel,
      status: result.status,
      bcrs_eligible: 'no',
      summary: result.reason,
      preparation: [...(result.preparation ?? [])],
      next_lookup_channel: destination?.channel ?? null,
      ...(destination?.itemKind ? { item_kind: destination.itemKind } : inferredItemKind ? { item_kind: inferredItemKind } : {}),
      note: guide.singaporeNote,
      guide_url: guide.guideUrl,
    };
  }

  // 4. Honest no-match: never invent a disposal channel.
  return {
    item: input.item,
    resolution_status: 'no_match',
    channel: null,
    status: 'not_sure',
    bcrs_eligible: 'unknown',
    summary: `No exact Singapore recycling rule matched "${input.item}" in the offline guide database.`,
    preparation: [
      'If this is a drink container, retry with container_material (plastic, metal, glass, or carton) and volume_ml.',
      'For unusual or mixed-material items, check https://binwhere.sg with a photo or description.',
    ],
    next_lookup_channel: null,
    note: 'BinWhere MCP never guesses a disposal channel when rules are uncertain.',
  };
}
