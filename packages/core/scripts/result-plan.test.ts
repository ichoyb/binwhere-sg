import assert from 'node:assert/strict';
import {
  buildResultPlan, CHANNEL_STATUS, ChannelTypeSchema, ClassifyResultSchema, DONATION_CATEGORIES,
  EWASTE_ITEM_KINDS, ItemKindSchema, NextActionSchema, type ClassifyResult, type ResultPlan,
} from '../src';

const base = { item: 'Fixture', confidence: 0.8, reason: 'Fixture' };

function check(input: ClassifyResult, plan: ResultPlan) {
  const result = Object.freeze(ClassifyResultSchema.parse(input));
  assert.deepEqual(buildResultPlan(result), plan);
}

for (const channel of ChannelTypeSchema.options) {
  const result = { ...base, channel, status: CHANNEL_STATUS[channel] };
  if (channel === 'general_waste' || channel === 'hazardous') {
    check(result, { kind: 'disposal_only', query: null });
  } else if (channel === 'bulky_waste') {
    check(result, {
      kind: 'drop_off', role: 'donation_alternative', query: { channel: 'donation', itemKind: 'furniture' },
    });
  } else {
    check(result, { kind: 'drop_off', role: 'primary', query: { channel } });
  }
}

for (const itemKind of ItemKindSchema.options) {
  if (itemKind in DONATION_CATEGORIES) {
    check({ ...base, channel: 'donation', status: 'consider_donating', item_kind: itemKind },
      { kind: 'drop_off', role: 'primary', query: { channel: 'donation', itemKind } });
  }
  if (itemKind in EWASTE_ITEM_KINDS) {
    check({ ...base, channel: 'ewaste', status: 'special_handling', item_kind: itemKind },
      itemKind === 'large_household_appliance' || itemKind === 'electric_mobility_device'
        ? { kind: 'doorstep_collection', query: null }
        : { kind: 'drop_off', role: 'primary', query: { channel: 'ewaste', itemKind } });
  }
}
console.log('PASS all channels, donation alternatives, item kinds and doorstep collection plans');

const uncertain = { ...base, status: 'not_sure', channel: null } as const;
check(uncertain, { kind: 'uncertain', query: null });
const query = { channel: 'return_point' } as const;
for (const type of NextActionSchema.shape.type.options) {
  const next_action = { type, ...query, title: 'Check', instruction: 'Look', qualification: 'Scan' };
  if (type === 'return_container') {
    check({ ...base, ...query, status: 'recyclable', next_action }, { kind: 'drop_off', role: 'primary', query });
  } else {
    check({ ...uncertain, next_action }, { kind: 'verify_container', query, action: type });
  }
}
console.log('PASS unconfirmed results, legacy actions and confirmed returns remain distinct');
