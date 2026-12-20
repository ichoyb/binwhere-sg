import {
  CHANNEL_STATUS,
  CHANNEL_TO_NEARBY,
  ITEM_CATEGORIES,
  t,
  type ChannelType,
  type ClassifyResult,
  type EwasteAccept,
  type PointsLayer,
} from '@binwhere/core';

export interface SeoItemFaq {
  question: string;
  answer: string;
}

export interface SeoItemEntry {
  slug: string;
  name: string;
  categoryId: string;
  categoryLabel: string;
  categoryIcon: string;
  result: ClassifyResult;
  /** Real Singapore search query aliases shown on the page & meta keywords */
  alsoKnownAs: string[];
  /** Specific Singapore rule trap / common confusion */
  singaporeNote: string;
  /** Pre-filtered /map query string (null if general_waste / hazardous / bulky with no public bin map) */
  mapQuery: { layer: PointsLayer; ewaste?: EwasteAccept } | null;
  faqs: SeoItemFaq[];
}

export function slugifyItemName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const CHANNEL_DISPLAY: Readonly<Record<ChannelType, { label: string; shortLabel: string; mapLayer: PointsLayer | null }>> = {
  blue_bin: { label: 'Blue Recycling Bin', shortLabel: 'Blue Bin', mapLayer: 'blue_bin' },
  return_point: { label: 'BCRS Return Point (S$0.10 Refund)', shortLabel: 'BCRS Return Point', mapLayer: 'return_point' },
  ewaste: { label: 'E-Waste Collection Point', shortLabel: 'E-Waste Point', mapLayer: 'ewaste' },
  ewaste_battery: { label: 'Battery E-Waste Bin', shortLabel: 'Battery Bin', mapLayer: 'ewaste' },
  lighting: { label: 'Bulb & Lamp E-Waste Bin', shortLabel: 'Lighting E-Waste', mapLayer: 'ewaste' },
  textile: { label: 'Textile Recycling Bin (Cloop)', shortLabel: 'Textile Bin', mapLayer: 'textile' },
  donation: { label: 'Donation / Reuse Channel', shortLabel: 'Donation Point', mapLayer: 'donation' },
  bulky_waste: { label: 'Town Council / HDB Bulky Waste', shortLabel: 'Bulky Waste', mapLayer: null },
  hazardous: { label: 'Product-Specific / Hazardous Disposal', shortLabel: 'Hazardous Waste', mapLayer: null },
  general_waste: { label: 'General Waste Bin', shortLabel: 'General Waste', mapLayer: null },
};

export function getChannelDisplay(channel: ChannelType | null) {
  if (!channel) {
    return { label: 'Check Item Rules', shortLabel: 'Check Rules', mapLayer: null };
  }
  return CHANNEL_DISPLAY[channel];
}

function deriveMapQuery(result: ClassifyResult): { layer: PointsLayer; ewaste?: EwasteAccept } | null {
  if (!result.channel) return null;
  if (result.channel === 'ewaste') {
    if (result.item_kind === 'large_household_appliance' || result.item_kind === 'electric_mobility_device') {
      return { layer: 'ewaste', ewaste: 'all_regulated' };
    }
    if (result.item_kind === 'ict_equipment') {
      return { layer: 'ewaste', ewaste: 'ict' };
    }
    return { layer: 'ewaste' };
  }
  if (result.channel === 'ewaste_battery') {
    return { layer: 'ewaste', ewaste: 'battery' };
  }
  if (result.channel === 'lighting') {
    return { layer: 'ewaste', ewaste: 'lamp' };
  }
  const nearby = CHANNEL_TO_NEARBY[result.channel];
  if (!nearby) return null;
  if (nearby === 'blue_bin' || nearby === 'return_point' || nearby === 'textile' || nearby === 'donation') {
    return { layer: nearby };
  }
  return null;
}

const ITEM_SG_NOTES: Readonly<Record<string, { note: string; aliases?: string[] }>> = {
  'pet-drink-bottle': {
    note: 'Since 1 April 2026, pre-packaged plastic drink bottles (150 ml–3 L) with the Singapore BCRS Deposit Mark carry a refundable S$0.10 deposit. Keep the bottle uncrushed with its barcode intact for Return Right reverse vending machines.',
    aliases: ['Mineral water bottle', '500ml soft drink bottle', '1.5L plastic bottle'],
  },
  'aluminium-drink-can': {
    note: 'Marked aluminium and metal drink cans (150 ml–3 L) qualify for Singapore’s S$0.10 BCRS deposit refund at Return Right machines. Do not crush the can — the RVM needs to scan the barcode.',
    aliases: ['Coke can', 'Beer can', '100PLUS can', 'Soda can'],
  },
  'power-bank': {
    note: 'Common Singapore mistake: NEA classifies power banks as regulated ICT equipment, NOT portable batteries. Only drop them at e-waste bins that accept ICT equipment — never put them in battery-only boxes or blue bins.',
    aliases: ['Portable charger', 'External battery pack', 'Swollen power bank'],
  },
  'milk-carton-tetra-pak': {
    note: 'Tetra Pak cartons are NOT part of Singapore’s BCRS deposit scheme (which only covers plastic and metal containers). Rinse, flatten, and place them in the blue recycling bin.',
    aliases: ['UHT milk carton', 'Soy milk packet', 'Juice carton'],
  },
  'glass-bottle': {
    note: 'Glass beverage bottles are NOT included in Singapore’s BCRS S$0.10 deposit scheme. Rinse them out and recycle them in the blue bin instead.',
    aliases: ['Soy sauce bottle', 'Glass juice bottle', 'Jam bottle'],
  },
  'styrofoam': {
    note: 'Expanded polystyrene (styrofoam) takeaway boxes and packaging are not accepted in Singapore’s blue recycling bins because they break into lightweight beads that contaminate other materials.',
    aliases: ['Polystyrene takeaway box', 'Foam packaging', 'Styrofoam cup'],
  },
  'mirror': {
    note: 'Mirrors use a metallic reflective backing and a different glass composition from jars and bottles. Putting them in a blue bin can ruin an entire batch of container glass.',
    aliases: ['Broken mirror', 'Wall mirror', 'Hand mirror'],
  },
  'pyrex-ceramic': {
    note: 'Heat-resistant borosilicate glass (Pyrex) and ceramic mugs have higher melting points than bottle glass and must never go into the blue bin.',
    aliases: ['Ceramic mug', 'Porcelain plate', 'CorningWare', 'Glass baking dish'],
  },
  'expired-medicine': {
    note: 'NEA advises placing leftover household medicine in general waste (sealed so it cannot spill) rather than flushing it down sinks or toilets, which enters waterways.',
    aliases: ['Old pills', 'Unused antibiotics', 'Cough syrup'],
  },
  't-shirt': {
    note: 'Never put clothes in Singapore’s blue recycling bins — textiles tangle sorting machinery and get ruined if damp. Use Cloop textile bins or donate wearable pieces directly.',
    aliases: ['Old clothes', 'Used clothing', 'Cotton shirt'],
  },
  'tv': {
    note: 'Televisions are NEA-regulated large household appliances. They do not fit in mall e-waste bins — use retailer 1-for-1 take-back when buying a replacement, or arrange ALBA doorstep collection / designated drop-off.',
    aliases: ['Old television', 'Broken smart TV', 'LCD TV'],
  },
};

function buildDefaultSingaporeNote(item: string, result: ClassifyResult): string {
  switch (result.channel) {
    case 'blue_bin':
      return `In Singapore’s National Recycling Programme, ${item.toLowerCase()} goes into the HDB/condo blue recycling bin only when clean, empty, and dry. Food or liquid residue can contaminate the entire bin.`;
    case 'return_point':
      return `Check for the Singapore BCRS Deposit Mark on the container. Keep it empty, uncrushed, and with a readable barcode to reclaim your S$0.10 refund at any Return Right machine.`;
    case 'ewaste':
      return `Regulated e-waste in Singapore is collected under NEA’s Extended Producer Responsibility (EPR) scheme operated by ALBA. Always check that the specific e-waste bin accepts this item type before travelling.`;
    case 'ewaste_battery':
      return `All household batteries are regulated waste in Singapore. Tape over terminals to prevent fire risk and drop them at designated battery collection bins in malls, supermarkets, or CCs.`;
    case 'lighting':
      return `Bulbs and fluorescent tubes require designated lighting e-waste collection points. Keep them unbroken during transport — fluorescent tubes contain mercury.`;
    case 'textile':
      return `Clean, dry textiles belong in dedicated textile recycling bins (such as Cloop) or direct donation channels — never in the blue recycling bin.`;
    case 'donation':
      return `If the item is still clean and usable, donating through NEA-listed reuse channels keeps it in circulation longer than recycling.`;
    case 'bulky_waste':
      return `HDB residents can typically book free monthly bulky item removal (up to 3 items) through their Town Council; condo residents should check with their MCST.`;
    case 'hazardous':
      return `Singapore has no general public drop-off bin for household hazardous chemicals or lead-acid batteries. Follow product labels, check retailer take-back, or contact NEA for safe disposal.`;
    case 'general_waste':
      return `Do not “wish-cycle” ${item.toLowerCase()} into the blue bin — non-recyclables increase sorting costs and contaminate clean recyclables.`;
    default:
      return `Disposal of ${item.toLowerCase()} in Singapore depends on its material and condition. Use BinWhere AI to confirm the exact channel.`;
  }
}

function buildItemFaqs(item: string, result: ClassifyResult, sgNote: string): SeoItemFaq[] {
  const channelInfo = getChannelDisplay(result.channel);
  const canBlueBin = result.channel === 'blue_bin';
  const prepSteps = result.preparation ?? [];
  const prepSentence = prepSteps.length > 0
    ? prepSteps.join('. ') + '.'
    : 'Ensure it is handled safely before disposal.';

  const faqs: SeoItemFaq[] = [
    {
      question: `Can I put ${item.toLowerCase()} in the blue recycling bin in Singapore?`,
      answer: canBlueBin
        ? `Yes — ${item.toLowerCase()} is accepted in Singapore’s blue recycling bin as long as it is clean and dry. ${result.reason}`
        : `No. ${result.reason} Instead, use: ${channelInfo.label}.`,
    },
    {
      question: `How should I prepare ${item.toLowerCase()} before disposal?`,
      answer: prepSentence,
    },
    {
      question: `What is the main Singapore rule to remember for ${item.toLowerCase()}?`,
      answer: sgNote,
    },
  ];

  if (result.channel === 'return_point') {
    faqs.push({
      question: `How do I get the S$0.10 BCRS deposit refund for ${item.toLowerCase()}?`,
      answer: 'Return the empty, uncrushed container with the official Singapore BCRS Deposit Mark and readable barcode to any Return Right reverse vending machine. Refunds are issued via SimplyGo EZ-Link or DBS PayLah!.',
    });
  } else if (result.channel === 'ewaste' && result.item_kind === 'ict_equipment') {
    faqs.push({
      question: `Can I drop ${item.toLowerCase()} into a battery-only e-waste box?`,
      answer: `No. NEA classifies ${item.toLowerCase()} as ICT equipment, so you must use an e-waste bin or drop-off point that specifically accepts ICT equipment or all regulated e-waste.`,
    });
  }

  return faqs;
}

/** Additional high-search Singapore items complementing the 57 curated dropdown items. */
const EXTRA_SG_ITEMS: readonly {
  name: string;
  categoryId: string;
  categoryLabel: string;
  categoryIcon: string;
  result: ClassifyResult;
  alsoKnownAs: string[];
  singaporeNote: string;
}[] = [
  {
    name: 'Bubble Tea Cup',
    categoryId: 'plastic',
    categoryLabel: 'Plastic',
    categoryIcon: '♻️',
    result: {
      item: 'Bubble Tea Cup',
      status: CHANNEL_STATUS.blue_bin,
      confidence: 0.9,
      channel: 'blue_bin',
      reason: 'Rigid plastic bubble tea cups (usually PP #5) are recyclable in Singapore’s blue bin once rinsed clean, but the plastic sealing film and straw must go to general waste.',
      preparation: [
        'Pour out leftover drink and pearls completely',
        'Peel off the plastic sealing film and throw film and straw into general waste',
        'Rinse the plastic cup and let it dry before placing in the blue bin',
      ],
      tip: 'Paper bubble tea cups with a waterproof plastic lining are NOT recyclable and go to general waste.',
    },
    alsoKnownAs: ['BBT cup', 'Koi cup', 'LiHO cup', 'Plastic boba cup'],
    singaporeNote: 'Only clean rigid plastic bubble tea cups go into the blue bin. The heat-sealed top film, straw, and any paper-lined cups must go into general waste.',
  },
  {
    name: 'Greasy Pizza Box',
    categoryId: 'paper',
    categoryLabel: 'Paper & Cardboard',
    categoryIcon: '📄',
    result: {
      item: 'Greasy Pizza Box',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.95,
      channel: 'general_waste',
      reason: 'Oil and cheese soak into cardboard fibres and cannot be separated during paper pulping, so greasy pizza boxes must go to general waste.',
      preparation: [
        'Tear off the clean, unstained top lid — that half can go into the blue bin',
        'Place the oil-stained bottom half and wax paper liner into general waste',
      ],
      tip: 'Always do the "tear test": recycle only the completely clean, dry part of the box.',
    },
    alsoKnownAs: ['Pizza carton', 'Oily cardboard box', 'Soiled takeaway box'],
    singaporeNote: 'Food oil is one of the top contaminants in Singapore’s blue bins. Recycle only the unstained lid and bin the greasy base.',
  },
  {
    name: 'Milo Packet Drink',
    categoryId: 'paper',
    categoryLabel: 'Paper & Cardboard',
    categoryIcon: '📄',
    result: {
      item: 'Milo Packet Drink',
      status: CHANNEL_STATUS.blue_bin,
      confidence: 0.9,
      channel: 'blue_bin',
      reason: 'Beverage packet cartons (Tetra Pak) are accepted in Singapore’s blue recycling bin after emptying and rinsing, while the attached plastic straw goes to general waste.',
      preparation: [
        'Empty the packet completely and rinse briefly with water',
        'Remove the plastic straw and sleeve and place them in general waste',
        'Flatten the carton and drop it into the blue bin',
      ],
      tip: 'Packet drinks are NOT eligible for the S$0.10 BCRS deposit refund — BCRS applies only to marked plastic and metal containers.',
    },
    alsoKnownAs: ['Packet drink carton', 'Chrysanthemum tea packet', 'Juice box'],
    singaporeNote: 'Frequent BCRS confusion: paper/Tetra Pak packet drinks do NOT carry a S$0.10 deposit and will be rejected by Return Right machines. Recycle them in the blue bin instead.',
  },
  {
    name: 'Glass Beer Bottle',
    categoryId: 'glass',
    categoryLabel: 'Glass',
    categoryIcon: '🫙',
    result: {
      item: 'Glass Beer Bottle',
      status: CHANNEL_STATUS.blue_bin,
      confidence: 0.95,
      channel: 'blue_bin',
      reason: 'Glass beer and beverage bottles are recyclable in Singapore’s blue bin. Glass is excluded from the BCRS reverse vending machine network.',
      preparation: [
        'Empty and rinse the bottle',
        'Remove crown cap (place metal cap inside a tin can or directly in the blue bin)',
        'Place the bottle carefully in the blue bin — no need to peel labels',
      ],
      tip: 'Unlike plastic bottles and aluminium cans, glass bottles do not carry a S$0.10 BCRS deposit in Singapore.',
    },
    alsoKnownAs: ['Tiger beer bottle', 'Soju bottle', 'Glass soda bottle'],
    singaporeNote: 'Singapore’s BCRS covers only marked plastic and metal beverage containers (150 ml–3 L). Glass beer, wine, and soju bottles go to the blue bin.',
  },
  {
    name: 'Disposable Coffee Cup',
    categoryId: 'paper',
    categoryLabel: 'Paper & Cardboard',
    categoryIcon: '📄',
    result: {
      item: 'Disposable Coffee Cup',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.95,
      channel: 'general_waste',
      reason: 'Paper takeaway coffee cups are lined with a thin polyethylene film to hold hot liquid, which cannot be separated in standard paper recycling.',
      preparation: [
        'Remove the cardboard heat sleeve (clean sleeves can go in the blue bin)',
        'Rinse rigid plastic lids (#5 PP) if clearly marked, or place mixed lids in general waste',
        'Dispose of the paper coffee cup in general waste',
      ],
      tip: 'Bringing a reusable tumbler to cafes in Singapore often earns a S$0.20–S$0.50 discount.',
    },
    alsoKnownAs: ['Starbucks paper cup', 'Takeaway kopi cup', 'Hot drink paper cup'],
    singaporeNote: 'Even though it looks like paper, a takeaway coffee cup’s waterproof plastic lining makes it non-recyclable in Singapore’s blue bins.',
  },
  {
    name: 'Tissue Paper & Napkins',
    categoryId: 'paper',
    categoryLabel: 'Paper & Cardboard',
    categoryIcon: '📄',
    result: {
      item: 'Tissue Paper & Napkins',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.95,
      channel: 'general_waste',
      reason: 'Tissue paper, kitchen towels, and paper napkins have short fibres and are usually soiled with food or bodily fluids, so they are not recyclable.',
      preparation: [
        'Dispose of used tissue paper, serviettes, and kitchen roll in general waste',
        'Empty cardboard tissue boxes (with plastic film removed) can still go into the blue bin',
      ],
      tip: 'Never drop used tissues into the blue bin — they contaminate clean recyclable paper.',
    },
    alsoKnownAs: ['Paper towel', 'Serviette', 'Wet wipes', 'Kitchen roll'],
    singaporeNote: 'Only the empty cardboard tissue box is recyclable (tear out the plastic opening film first). The tissue paper itself always goes to general waste.',
  },
  {
    name: 'Thermal Receipt Paper',
    categoryId: 'paper',
    categoryLabel: 'Paper & Cardboard',
    categoryIcon: '📄',
    result: {
      item: 'Thermal Receipt Paper',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.9,
      channel: 'general_waste',
      reason: 'Glossy thermal receipts from supermarkets, ATMs, and POS terminals contain chemical coatings (such as BPA/BPS) that contaminate recycled paper pulp.',
      preparation: ['Dispose of thermal receipts in general waste', 'Opt for digital receipts where available'],
      tip: 'Quick check: scratch the paper with a fingernail — if it leaves a dark mark, it is thermal paper and belongs in general waste.',
    },
    alsoKnownAs: ['Supermarket receipt', 'ATM slip', 'Credit card receipt'],
    singaporeNote: 'NEA lists thermal receipt paper as non-recyclable in blue bins. Request e-receipts at FairPrice, Cold Storage, and clinics when offered.',
  },
  {
    name: 'Mooncake Tin',
    categoryId: 'metal',
    categoryLabel: 'Metal',
    categoryIcon: '🔧',
    result: {
      item: 'Mooncake Tin',
      status: CHANNEL_STATUS.blue_bin,
      confidence: 0.95,
      channel: 'blue_bin',
      reason: 'Clean metal mooncake tins (steel or tinplate) are recyclable in Singapore’s blue recycling bin once all plastic trays and wrappers are removed.',
      preparation: [
        'Remove inner plastic blister trays, desiccants, and individual wrappers',
        'Wipe off any pastry crumbs or oil',
        'Place the clean metal tin and lid in the blue bin',
      ],
      tip: 'Reuse sturdy tins for household storage, or check seasonal Mid-Autumn box recycling drives at malls and CCs.',
    },
    alsoKnownAs: ['Biscuit tin', 'Cookie tin', 'Metal gift box'],
    singaporeNote: 'Metal tins go straight into the blue bin; decorative paper mooncake boxes with magnets, ribbons, or foam inserts must have non-paper attachments removed first.',
  },
  {
    name: 'Bubble Wrap & Poly Mailer',
    categoryId: 'plastic',
    categoryLabel: 'Plastic',
    categoryIcon: '♻️',
    result: {
      item: 'Bubble Wrap & Poly Mailer',
      status: CHANNEL_STATUS.blue_bin,
      confidence: 0.85,
      channel: 'blue_bin',
      reason: 'Clean, dry plastic bubble wrap and poly mailers (Shopee/Lazada parcels) can go in the blue bin in Singapore, provided paper shipping labels and heavy adhesive strips are removed.',
      preparation: [
        'Cut off sticky paper address labels and shipping tape',
        'Ensure the plastic wrap or mailer is completely clean and dry',
        'Place loose or bundled cleanly into the blue bin',
      ],
      tip: 'Composite kraft-paper envelopes lined with glued bubble wrap cannot be separated easily and should go to general waste.',
    },
    alsoKnownAs: ['Shopee parcel bag', 'Lazada poly mailer', 'Plastic courier bag'],
    singaporeNote: 'Singapore’s MRF accepts clean, dry single-material plastic film/mailers in blue bins, but composite paper-plus-bubble padded envelopes go to general waste.',
  },
  {
    name: 'Toothpaste Tube',
    categoryId: 'plastic',
    categoryLabel: 'Plastic',
    categoryIcon: '♻️',
    result: {
      item: 'Toothpaste Tube',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.9,
      channel: 'general_waste',
      reason: 'Most toothpaste tubes are made of bonded layers of plastic and aluminium with residue trapped inside, making them non-recyclable in Singapore’s blue bin.',
      preparation: [
        'Recycle the outer cardboard toothpaste box in the blue bin',
        'Dispose of the empty toothpaste tube in general waste',
      ],
      tip: 'Only rigid, fully empty, mono-material containers (like shampoo bottles) belong in the blue bin.',
    },
    alsoKnownAs: ['Facial cleanser tube', 'Cosmetic squeeze tube', 'Toothbrush'],
    singaporeNote: 'Both standard toothpaste tubes and manual toothbrushes are mixed materials and belong in general waste in Singapore.',
  },
  {
    name: 'Used Cooking Oil',
    categoryId: 'hazardous',
    categoryLabel: 'Hazardous Waste',
    categoryIcon: '⚠️',
    result: {
      item: 'Used Cooking Oil',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.9,
      channel: 'general_waste',
      reason: 'Small amounts of household cooking oil should never be poured down kitchen sinks (it clogs pipes and sewers) or put in blue bins. Let it cool, seal it, and place in general waste.',
      preparation: [
        'Allow the oil to cool completely',
        'Pour into a sealed disposable container or absorb with used newspaper/kitchen towel',
        'Place the sealed container in general waste — never pour down drains',
      ],
      tip: 'Large volumes from events or F&B can be collected by licensed used cooking oil (UCO) biodiesel collectors.',
    },
    alsoKnownAs: ['Frying oil', 'Waste vegetable oil', 'Kitchen grease'],
    singaporeNote: 'PUB reminds households never to pour oil or grease down kitchen sinks — cooled oil should be sealed and binned with general waste.',
  },
  {
    name: 'Medicine Blister Pack',
    categoryId: 'plastic',
    categoryLabel: 'Plastic',
    categoryIcon: '♻️',
    result: {
      item: 'Medicine Blister Pack',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.9,
      channel: 'general_waste',
      reason: 'Pill blister packs fuse PVC plastic and aluminium foil together so tightly that Singapore’s blue-bin sorting facilities cannot separate them.',
      preparation: [
        'Recycle the outer paper medicine box and paper leaflet in the blue bin',
        'Place empty plastic-and-foil blister strips into general waste',
      ],
      tip: 'Remove personal clinic labels from paper boxes before recycling them.',
    },
    alsoKnownAs: ['Panadol strip', 'Tablet foil pack', 'Pill packaging'],
    singaporeNote: 'Unless dropped at a dedicated specialty blister-pack recycling drive, empty pill blister packs go into general waste in Singapore.',
  },
  {
    name: 'Broken Drinking Glass',
    categoryId: 'glass',
    categoryLabel: 'Glass',
    categoryIcon: '🫙',
    result: {
      item: 'Broken Drinking Glass',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.9,
      channel: 'general_waste',
      reason: 'Drinking glasses, tumblers, and tempered glassware use different additives from container glass bottles and contaminate glass recycling.',
      preparation: [
        'Wrap shards thickly in old newspaper or place inside a taped cardboard box',
        'Label the parcel "Sharp / Broken Glass" to protect waste collectors',
        'Place safely in general waste',
      ],
      tip: 'Only container glass (beverage bottles and food jars) is accepted in Singapore’s blue recycling bins.',
    },
    alsoKnownAs: ['Shattered glass cup', 'Wine glass', 'Tempered glass lid'],
    singaporeNote: 'Even unbroken drinking glasses and wine glasses should not go into the blue bin — donate intact sets or wrap broken pieces for general waste.',
  },
  {
    name: 'Electric Kettle / Toaster',
    categoryId: 'electronics',
    categoryLabel: 'Electronics',
    categoryIcon: '💻',
    result: {
      item: 'Electric Kettle / Toaster',
      status: CHANNEL_STATUS.ewaste,
      confidence: 0.9,
      channel: 'ewaste',
      item_kind: 'other_electrical',
      reason: 'Small kitchen electrical appliances (kettles, toasters, irons, hairdryers) are non-regulated e-waste in Singapore and can be recycled at designated non-regulated e-waste bins or ALBA collection drives.',
      preparation: [
        'Ensure the appliance is unplugged, cool, and completely dry',
        'Empty any water or crumbs',
        'Check for a collection point that accepts small / non-regulated appliances',
      ],
      tip: 'If the appliance still works, donate it via reuse channels or list it on Carousell Free / Olio.',
    },
    alsoKnownAs: ['Hairdryer', 'Electric iron', 'Rice cooker', 'Blender', 'Standing fan'],
    singaporeNote: 'Small household appliances are NOT covered by NEA’s mandatory regulated e-waste bins — look specifically for ALBA non-regulated e-waste points or Repair Kopitiam if it can be fixed.',
  },
  {
    name: 'Fridge / Washing Machine',
    categoryId: 'electronics',
    categoryLabel: 'Electronics',
    categoryIcon: '💻',
    result: {
      item: 'Fridge / Washing Machine',
      status: CHANNEL_STATUS.ewaste,
      confidence: 0.95,
      channel: 'ewaste',
      item_kind: 'large_household_appliance',
      reason: t('en', 'ewaste.collection.reason'),
      preparation: [
        t('en', 'ewaste.collection.step1'),
        t('en', 'ewaste.collection.step2'),
        t('en', 'ewaste.collection.step3'),
      ],
      tip: 'Under NEA’s EPR scheme, retailers delivering a new fridge, washer, dryer, or air-con must offer free 1-for-1 take-back of your old appliance.',
    },
    alsoKnownAs: ['Refrigerator', 'Dryer', 'Air conditioner', 'Large household appliance'],
    singaporeNote: 'Do not leave fridges or washing machines at standard e-waste bins. Use mandatory retailer 1-for-1 take-back or ALBA’s regulated large appliance collection.',
  },
  {
    name: 'Old Books & Textbooks',
    categoryId: 'paper',
    categoryLabel: 'Paper & Cardboard',
    categoryIcon: '📄',
    result: {
      item: 'Old Books & Textbooks',
      status: CHANNEL_STATUS.donation,
      confidence: 0.9,
      channel: 'donation',
      reason: 'Books in readable condition are best donated to libraries, community book swaps, or NEA-listed reuse channels. Torn or water-damaged paperbacks can go into the blue bin.',
      preparation: [
        'Sort usable books for donation (clean, intact pages, no mould)',
        'For recycling damaged hardcover books, remove thick fabric/plastic covers first',
        'Keep paper pages dry before placing in the blue bin',
      ],
      tip: 'Singapore’s National Library Board (NLB) Book Exchange Corners and Salvation Army accept clean pre-loved books.',
    },
    alsoKnownAs: ['School textbooks', 'Novels', 'Children books', 'Assessment books'],
    singaporeNote: 'Donate intact novels and reference books first; completed assessment books and yellowed paperbacks can go straight into the blue bin.',
  },
  {
    name: 'Toys & Plushies',
    categoryId: 'furniture',
    categoryLabel: 'Donation & Reuse',
    categoryIcon: '🧸',
    result: {
      item: 'Toys & Plushies',
      status: CHANNEL_STATUS.donation,
      confidence: 0.9,
      channel: 'donation',
      reason: 'Toys and stuffed plushies are NOT recyclable in Singapore’s blue bin because they combine mixed plastics, fabric, metal screws, or electronics. Donate clean, complete toys instead.',
      preparation: [
        'Wash plushies and wipe down hard plastic toys',
        'Remove all batteries before donating or disposing (recycle batteries at battery e-waste bins)',
        'If broken beyond repair, dispose of non-electronic toys in general waste',
      ],
      tip: 'Charities like Blessings in a Bag and Salvation Army welcome clean, complete toys in good condition.',
    },
    alsoKnownAs: ['Soft toys', 'Lego', 'Plastic children toys', 'Stuffed animals'],
    singaporeNote: 'Blue bins in Singapore accept only packaging and paper/metal/glass/rigid plastic containers — never throw plastic toys or plushies into a blue bin.',
  },
  {
    name: 'Kopi Plastic Bag',
    categoryId: 'plastic',
    categoryLabel: 'Plastic',
    categoryIcon: '♻️',
    result: {
      item: 'Kopi Plastic Bag',
      status: CHANNEL_STATUS.general_waste,
      confidence: 0.9,
      channel: 'general_waste',
      reason: 'Takeaway kopi/teh plastic bags coated with drink residue and tied with raffia string are contaminated film and should go to general waste.',
      preparation: [
        'Drain leftover liquid before bagging',
        'Place soiled drink bag and raffia string in general waste',
      ],
      tip: 'Bring a reusable thermal mug to hawker centres and coffee shops to skip single-use kopi bags.',
    },
    alsoKnownAs: ['Teh peng bag', 'Hawker drink bag', 'Dabao plastic bag'],
    singaporeNote: 'While clean, dry grocery bags can go in Singapore’s blue bin, liquid-stained hawker drink bags contaminate recyclables and belong in general waste.',
  },
];

function buildSeoItems(): SeoItemEntry[] {
  const entries: SeoItemEntry[] = [];
  const seen = new Set<string>();

  for (const cat of ITEM_CATEGORIES) {
    for (const item of cat.items) {
      const slug = slugifyItemName(item.name);
      if (seen.has(slug)) continue;
      seen.add(slug);
      const override = ITEM_SG_NOTES[slug];
      const sgNote = override?.note ?? buildDefaultSingaporeNote(item.name, item.result);
      entries.push({
        slug,
        name: item.name,
        categoryId: cat.id,
        categoryLabel: cat.label,
        categoryIcon: cat.icon,
        result: item.result,
        alsoKnownAs: override?.aliases ?? [],
        singaporeNote: sgNote,
        mapQuery: deriveMapQuery(item.result),
        faqs: buildItemFaqs(item.name, item.result, sgNote),
      });
    }
  }

  for (const extra of EXTRA_SG_ITEMS) {
    const slug = slugifyItemName(extra.name);
    if (seen.has(slug)) continue;
    seen.add(slug);
    entries.push({
      slug,
      name: extra.name,
      categoryId: extra.categoryId,
      categoryLabel: extra.categoryLabel,
      categoryIcon: extra.categoryIcon,
      result: extra.result,
      alsoKnownAs: extra.alsoKnownAs,
      singaporeNote: extra.singaporeNote,
      mapQuery: deriveMapQuery(extra.result),
      faqs: buildItemFaqs(extra.name, extra.result, extra.singaporeNote),
    });
  }

  return entries;
}

export const SEO_ITEMS: readonly SeoItemEntry[] = buildSeoItems();

export function getSeoItem(slug: string): SeoItemEntry | undefined {
  return SEO_ITEMS.find((item) => item.slug === slug);
}

export function getGuideLinkForChannel(channel: ChannelType | null): { href: string; label: string } {
  if (channel === 'return_point') {
    return {
      href: '/blog/bcrs-beverage-container-return-scheme-singapore-2026',
      label: 'Read the full Singapore BCRS S$0.10 Guide →',
    };
  }
  if (channel === 'textile' || channel === 'donation') {
    return {
      href: '/blog/where-to-donate-and-recycle-clothes-singapore-2026',
      label: 'Read the Singapore Clothes Donation & Textile Guide →',
    };
  }
  if (channel === 'ewaste' || channel === 'ewaste_battery' || channel === 'lighting') {
    return {
      href: '/blog/e-waste-battery-power-bank-recycling-singapore-2026',
      label: 'Read the Singapore E-Waste, Battery & Power Bank Guide →',
    };
  }
  return {
    href: '/blog/recycling-guide-singapore-2026',
    label: 'Read the Complete Singapore Recycling Guide →',
  };
}

export function getRelatedSeoItems(target: SeoItemEntry, limit = 6): SeoItemEntry[] {
  const catItems = SEO_ITEMS.filter((i) => i.categoryId === target.categoryId);
  const catPos = catItems.findIndex((i) => i.slug === target.slug);
  // Rotate around target's position so every item in a category receives balanced incoming links.
  const rotatedCategory =
    catPos >= 0
      ? [...catItems.slice(catPos + 1), ...catItems.slice(0, catPos)]
      : catItems.filter((i) => i.slug !== target.slug);

  const sameChannel = SEO_ITEMS.filter(
    (i) => i.slug !== target.slug && i.categoryId !== target.categoryId && i.result.channel === target.result.channel,
  );
  const globalIdx = SEO_ITEMS.findIndex((i) => i.slug === target.slug);
  const chanShift = sameChannel.length > 0 && globalIdx >= 0 ? globalIdx % sameChannel.length : 0;
  const rotatedChannel = [...sameChannel.slice(chanShift), ...sameChannel.slice(0, chanShift)];

  // Reserve up to 2 cross-category same-channel links when available to reinforce small categories.
  const catQuota = rotatedChannel.length > 0 ? Math.max(limit - 2, 1) : limit;
  const picked = [...rotatedCategory.slice(0, catQuota), ...rotatedChannel];
  if (picked.length < limit) {
    picked.push(...rotatedCategory.slice(catQuota));
  }
  // For tiny channels (e.g. ewaste_battery, lighting), fill remaining slots deterministically from the full ring.
  if (picked.length < limit) {
    const pickedSlugs = new Set([target.slug, ...picked.map((i) => i.slug)]);
    const rotatedAll =
      globalIdx >= 0
        ? [...SEO_ITEMS.slice(globalIdx + 1), ...SEO_ITEMS.slice(0, globalIdx)]
        : [...SEO_ITEMS];
    for (const candidate of rotatedAll) {
      if (picked.length >= limit) break;
      if (!pickedSlugs.has(candidate.slug)) {
        pickedSlugs.add(candidate.slug);
        picked.push(candidate);
      }
    }
  }
  return picked.slice(0, limit);
}
