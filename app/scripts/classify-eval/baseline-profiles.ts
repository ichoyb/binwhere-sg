import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CHANNEL_STATUS, IMAGE_MAX_SIZE, type Locale } from '@binwhere/core';

import { getClassifySystemPrompt } from '../../src/lib/ai/prompts/classify-system';
import {
  STRICT_CLASSIFY_RESPONSE_FORMAT,
  ACTION_CLASSIFY_RESPONSE_FORMAT,
  TOKENHUB_IMAGE_USER_INSTRUCTION,
  TOKENHUB_TEXT_MODEL,
  TOKENHUB_TEXT_REQUEST,
  TOKENHUB_VISION_MODEL,
  TOKENHUB_VISION_REQUEST,
  type TokenHubProviderOptions,
} from '../../src/lib/ai/providers/tokenhub';
import {
  DEFAULT_EXECUTION_POLICY,
  type ClassificationExecutionPolicy,
} from '../../src/lib/ai/provider';
import { t } from '../../src/lib/i18n';

/** Actual deployment from 2026-11-19; execution uses its own installed dependencies. */
export const PRODUCTION_REVISION = 'f52c26d3513da4465090a43a90e15b81ebbe1b46';
const PRODUCTION_SHORT_REVISION = PRODUCTION_REVISION.slice(0, 7);
const LOCALES: readonly Locale[] = ['en', 'zh', 'ms', 'ta'];

function fileDigest(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function sourceRevision(paths: Record<string, string>): string {
  const digests = Object.fromEntries(Object.entries(paths).map(([name, file]) => [name, fileDigest(file)]));
  return `source-${createHash('sha256').update(JSON.stringify(digests)).digest('hex')}`;
}

const CANDIDATE_SHARED_SOURCE_PATHS = {
  retryController: join(__dirname, '../../src/lib/ai/provider.ts'),
  tokenHubProvider: join(__dirname, '../../src/lib/ai/providers/tokenhub.ts'),
  classifyRoute: join(__dirname, '../../src/app/api/v1/classify/route.ts'),
  resultContract: join(__dirname, '../../../packages/core/src/types/classify.ts'),
  actionPolicy: join(__dirname, '../../../packages/core/src/next-action.ts'),
  itemKinds: join(__dirname, '../../../packages/core/src/item-kind.ts'),
  donationCategories: join(__dirname, '../../../packages/core/src/donation-mapping.ts'),
  resultRouting: join(__dirname, '../../../packages/core/src/result-routing.ts'),
} as const;

const CANDIDATE_TEXT_SOURCE_PATHS = {
  ...CANDIDATE_SHARED_SOURCE_PATHS,
  tokenHubTextConfig: join(__dirname, '../../src/lib/ai/providers/tokenhub-text-config.ts'),
} as const;

const CANDIDATE_IMAGE_SOURCE_PATHS = {
  ...CANDIDATE_SHARED_SOURCE_PATHS,
  tokenHubVisionConfig: join(__dirname, '../../src/lib/ai/providers/tokenhub-vision-config.ts'),
  imageSanitizer: join(__dirname, '../../src/lib/image-security.ts'),
} as const;

export const CANDIDATE_TEXT_SOURCE_REVISION = sourceRevision(CANDIDATE_TEXT_SOURCE_PATHS);
export const CANDIDATE_IMAGE_SOURCE_REVISION = sourceRevision(CANDIDATE_IMAGE_SOURCE_PATHS);
const CANDIDATE_SOURCE_REVISION = sourceRevision({
  ...CANDIDATE_TEXT_SOURCE_PATHS,
  ...CANDIDATE_IMAGE_SOURCE_PATHS,
});

export interface ClassificationProfile {
  id: string;
  revision: string;
  imageMaxSize: number;
  providerOptions: TokenHubProviderOptions;
  executionPolicy: ClassificationExecutionPolicy;
}

export type ModalityScope = 'text' | 'image' | 'all';

/** Identity only. Production classification must execute the deployed revision itself. */
export const PRODUCTION_PROFILE = {
  id: `production-${PRODUCTION_SHORT_REVISION}`,
  revision: PRODUCTION_REVISION,
} as const;

export const CANDIDATE_PROFILE: ClassificationProfile = {
  id: 'candidate-source-bound',
  revision: CANDIDATE_SOURCE_REVISION,
  imageMaxSize: IMAGE_MAX_SIZE,
  providerOptions: {
    getSystemPrompt: getClassifySystemPrompt,
    imageUserInstruction: TOKENHUB_IMAGE_USER_INSTRUCTION,
    textTemperature: 0,
    ensureBcrsRefund: true,
    textModel: TOKENHUB_TEXT_MODEL,
    visionModel: TOKENHUB_VISION_MODEL,
    strictResponseSchema: true,
    enforceNotSurePolicy: true,
    validateResultSemantics: true,
    nextActions: true,
  },
  executionPolicy: DEFAULT_EXECUTION_POLICY,
};

export function selectProfile(value = 'candidate'): ClassificationProfile {
  if (value === 'candidate') return CANDIDATE_PROFILE;
  if (value === 'production') {
    throw new Error(`Production cannot run in candidate code. Execute ${PRODUCTION_SHORT_REVISION} in a separate git worktree using npm run baseline:production -- --worktree=<absolute-path>; see docs/classify-eval.md.`);
  }
  throw new Error(`Invalid --profile=${value}; expected production or candidate`);
}

function sharedContract(profile: ClassificationProfile) {
  return {
    ensureBcrsRefund: profile.providerOptions.ensureBcrsRefund,
    strictResponseSchema: profile.providerOptions.strictResponseSchema,
    enforceNotSurePolicy: profile.providerOptions.enforceNotSurePolicy,
    validateResultSemantics: profile.providerOptions.validateResultSemantics,
    responseFormat: profile.providerOptions.strictResponseSchema
      ? (profile.providerOptions.nextActions ? ACTION_CLASSIFY_RESPONSE_FORMAT : STRICT_CLASSIFY_RESPONSE_FORMAT)
      : { type: 'json_object' },
    deterministicPostProcessing: {
      statusChannelPolicy: profile.providerOptions.validateResultSemantics
        ? { channelStatus: CHANNEL_STATUS, nullChannelStatus: 'not_sure' }
        : false,
      notSure: profile.providerOptions.enforceNotSurePolicy
        ? Object.fromEntries(LOCALES.map((locale) => [locale, {
            reason: t(locale, 'classify.notSureReason'),
            preparation: t(locale, 'classify.notSurePreparation'),
            channel: null,
            maxConfidence: 0.49,
          }]))
        : false,
      bcrsRefund: profile.providerOptions.ensureBcrsRefund
        ? Object.fromEntries(LOCALES.map((locale) => [locale, {
            reason: t(locale, 'bcrs.classifyReason'),
            preparation: [
              t(locale, 'bcrs.step1'),
              t(locale, 'bcrs.step2'),
              t(locale, 'bcrs.step3'),
              t(locale, 'bcrs.step4'),
            ],
            tip: t(locale, 'bcrs.refundAmount'),
          }]))
        : false,
    },
    executionPolicy: { validateResultSemantics: profile.executionPolicy.validateResultSemantics },
    copy: profile.providerOptions.nextActions
      ? Object.fromEntries(LOCALES.map((locale) => [locale, [
          'ewaste.collection.title', 'ewaste.collection.reason',
          'ewaste.collection.step1', 'ewaste.collection.step2', 'ewaste.collection.step3', 'ewaste.collection.book',
          'action.return.title', 'action.return.instruction', 'action.return.qualification',
          'action.try.title', 'action.try.instruction', 'action.try.qualification',
          'action.check.title', 'action.check.instruction', 'action.check.qualification',
          'classify.cleanGlassReason', 'classify.cleanGlassPreparation',
          'classify.excludedBeverageReason', 'classify.excludedBeveragePreparation',
          'classify.contaminatedBeverageReason', 'classify.contaminatedBeveragePreparation',
        ].map((key) => t(locale, key as Parameters<typeof t>[1]))]))
      : undefined,
  };
}

export function textProfileDigest(profile: ClassificationProfile): string {
  const getPrompt = profile.providerOptions.getSystemPrompt;
  if (!getPrompt) throw new Error(`Profile ${profile.id} has no system prompt`);
  const payload = {
    mode: 'text',
    prompts: Object.fromEntries(LOCALES.map((locale) => [locale, getPrompt(locale, 'text')])),
    textTemperature: profile.providerOptions.textTemperature,
    textModel: profile.providerOptions.textModel,
    requestContract: TOKENHUB_TEXT_REQUEST,
    shared: sharedContract(profile),
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function imageProfileDigest(profile: ClassificationProfile): string {
  const getPrompt = profile.providerOptions.getSystemPrompt;
  if (!getPrompt) throw new Error(`Profile ${profile.id} has no system prompt`);
  const payload = {
    mode: 'image',
    prompts: Object.fromEntries(LOCALES.map((locale) => [locale, getPrompt(locale, 'image')])),
    imageUserInstruction: profile.providerOptions.imageUserInstruction,
    imageMaxSize: profile.imageMaxSize,
    visionModel: profile.providerOptions.visionModel,
    requestContract: TOKENHUB_VISION_REQUEST,
    shared: sharedContract(profile),
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function profileDigest(profile: ClassificationProfile): string {
  return createHash('sha256')
    .update(JSON.stringify({ text: textProfileDigest(profile), image: imageProfileDigest(profile) }))
    .digest('hex');
}

export function profileIdentity(profile: ClassificationProfile, scope: ModalityScope = 'all') {
  if (scope === 'text') {
    if (profile !== CANDIDATE_PROFILE) {
      throw new Error(`Text-scoped profile identity only supports CANDIDATE_PROFILE, got ${profile.id}`);
    }
    return {
      id: 'candidate-text-bound',
      revision: CANDIDATE_TEXT_SOURCE_REVISION,
      digest: textProfileDigest(profile),
    };
  }
  if (scope === 'image') {
    if (profile !== CANDIDATE_PROFILE) {
      throw new Error(`Image-scoped profile identity only supports CANDIDATE_PROFILE, got ${profile.id}`);
    }
    return {
      id: 'candidate-image-bound',
      revision: CANDIDATE_IMAGE_SOURCE_REVISION,
      digest: imageProfileDigest(profile),
    };
  }
  return {
    id: profile.id,
    revision: profile.revision,
    digest: profileDigest(profile),
  };
}
