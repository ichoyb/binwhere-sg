import {
  ClassifyResultSchema,
  ClassifyResultShapeSchema,
  type ClassifyProvider,
  type ClassifyRequest,
  type ClassifyResult,
} from '../types';
import { getClassifySystemPrompt } from '../prompts/classify-system';
import { LOCALE_LANGUAGE_NAME, t } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n/types';
import { logEvent } from '@/lib/telemetry';
import { z } from 'zod';
import {
  ItemKindSchema,
  isEwasteItemKind,
  applyItemKindPolicy,
  BeverageEvidenceSchema,
  BEVERAGE_EVIDENCE_JSON_SCHEMA,
  CHANNEL_STATUS,
  applyBeverageActionPolicy,
  toUnconfirmed,
  type ChannelType,
} from '@binwhere/core';

import {
  TOKENHUB_TEXT_MODEL,
  TOKENHUB_TEXT_REQUEST,
  TOKENHUB_THINKING_DISABLED,
} from './tokenhub-text-config';
import {
  TOKENHUB_IMAGE_USER_INSTRUCTION,
  TOKENHUB_VISION_MODEL,
  TOKENHUB_VISION_REQUEST,
} from './tokenhub-vision-config';

export {
  TOKENHUB_TEXT_MODEL,
  TOKENHUB_TEXT_REQUEST,
  TOKENHUB_THINKING_DISABLED,
  TOKENHUB_IMAGE_USER_INSTRUCTION,
  TOKENHUB_VISION_MODEL,
  TOKENHUB_VISION_REQUEST,
};

const API_URL = 'https://tokenhub-intl.tencentcloudmaas.com/v1/chat/completions';

export interface TokenHubProviderOptions {
  getSystemPrompt?: typeof getClassifySystemPrompt;
  imageUserInstruction?: string;
  textTemperature?: number;
  ensureBcrsRefund?: boolean;
  textModel?: string;
  visionModel?: string;
  strictResponseSchema?: boolean;
  enforceNotSurePolicy?: boolean;
  validateResultSemantics?: boolean;
  nextActions?: boolean;
}

export const STRICT_CLASSIFY_RESPONSE_FORMAT = {
  type: 'json_schema',
  json_schema: {
    name: 'binwhere_classification',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        item: { type: 'string', minLength: 1 },
        item_kind: { type: 'string', enum: ItemKindSchema.options },
        confidence: { type: 'number', minimum: 0, maximum: 1 },
        channel: {
          type: ['string', 'null'],
          enum: [
            'blue_bin',
            'return_point',
            'ewaste',
            'ewaste_battery',
            'lighting',
            'textile',
            'hazardous',
            'bulky_waste',
            'donation',
            'general_waste',
            null,
          ],
        },
        reason: { type: 'string', minLength: 1 },
        preparation: { type: 'array', items: { type: 'string' } },
        tip: { type: 'string' },
      },
      required: ['item', 'item_kind', 'confidence', 'channel', 'reason', 'preparation', 'tip'],
    },
  },
} as const;

export const ACTION_CLASSIFY_RESPONSE_FORMAT = {
  type: 'json_schema',
  json_schema: {
    ...STRICT_CLASSIFY_RESPONSE_FORMAT.json_schema,
    schema: {
      ...STRICT_CLASSIFY_RESPONSE_FORMAT.json_schema.schema,
      properties: {
        ...STRICT_CLASSIFY_RESPONSE_FORMAT.json_schema.schema.properties,
        beverage_evidence: BEVERAGE_EVIDENCE_JSON_SCHEMA,
      },
      required: [...STRICT_CLASSIFY_RESPONSE_FORMAT.json_schema.schema.required, 'beverage_evidence'],
    },
  },
} as const;

interface TokenHubUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
}

interface TokenHubErrorBody {
  error?: {
    message?: unknown;
    code?: unknown;
    request_id?: unknown;
  };
}

interface TokenHubResponseBody {
  choices?: Array<{
    message?: { content?: unknown };
    finish_reason?: string;
  }>;
  usage?: TokenHubUsage;
  error?: unknown;
}

/**
 * A failure worth trying again, as opposed to one that will fail identically.
 *
 * The case this exists for: a model that has been idle answers the first request
 * with `504 504001 upstream response timed out` after ~3.2s, then serves the retry
 * normally. Since this is now the only provider, an un-retried cold start is a 500
 * for whichever user happens to arrive first after a quiet period.
 *
 * Billing and permission failures (400/401/402/403) are deliberately *not* retried:
 * a second identical call cannot fix an exhausted balance or a key without access,
 * and hiding that behind another few seconds of latency only delays the diagnosis.
 */
export class RetryableProviderError extends Error {
  constructor(
    message: string,
    /** Provider-requested delay before the next attempt. */
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'RetryableProviderError';
  }
}

async function requestTokenHubText(
  apiKey: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new RetryableProviderError(`TokenHub request failed: ${(err as Error).message}`);
  }

  if (!res.ok) {
    const message = await formatApiError(res);
    if (res.status >= 500 || res.status === 429) {
      const retryAfterMs = res.status === 429
        ? parseRetryAfterMs(res.headers.get('Retry-After'))
        : res.status === 504 ? 0 : undefined;
      throw new RetryableProviderError(message, retryAfterMs);
    }
    throw new Error(message);
  }

  let data: TokenHubResponseBody;
  try {
    data = await res.json() as TokenHubResponseBody;
  } catch (err) {
    throw new RetryableProviderError(
      `TokenHub returned an invalid response body: ${(err as Error).message}`,
    );
  }
  const choice = data?.choices?.[0];
  if (!choice) {
    throw new RetryableProviderError(
      `TokenHub returned no choices: ${JSON.stringify(data?.error ?? data).slice(0, 200)}`,
    );
  }

  const model = String(body.model ?? 'unknown');
  const thinkingDisabled =
    (body.thinking as { type?: unknown } | undefined)?.type === TOKENHUB_THINKING_DISABLED.type;
  logUsage(model, data?.usage, choice.finish_reason, thinkingDisabled);
  if (choice.finish_reason !== 'stop') {
    // Only an answer the model ended itself is complete. A cut-off one is how the
    // S$0.10 once vanished: the JSON was truncated, not wrong, and nothing said so.
    logEvent('provider_contract', {
      provider: 'tokenhub',
      model,
      issue: 'unfinished_completion',
      finish: choice.finish_reason ?? null,
      out: data?.usage?.completion_tokens,
      reasoning: data?.usage?.completion_tokens_details?.reasoning_tokens,
    });
    throw new RetryableProviderError(
      `TokenHub did not finish the answer (finish_reason=${choice.finish_reason})`,
    );
  }
  const text = choice.message?.content;
  if (typeof text !== 'string') {
    throw new RetryableProviderError('TokenHub returned no text content');
  }
  return text;
}

export class TokenHubProvider implements ClassifyProvider {
  name = 'tokenhub';
  private apiKey: string;
  private options: Required<TokenHubProviderOptions>;

  constructor(apiKey?: string, options: TokenHubProviderOptions = {}) {
    const key = apiKey ?? process.env.TOKENHUB_API_KEY;
    if (!key) throw new Error('TOKENHUB_API_KEY is required');
    this.apiKey = key;
    this.options = {
      getSystemPrompt: options.getSystemPrompt ?? getClassifySystemPrompt,
      imageUserInstruction: options.imageUserInstruction ?? TOKENHUB_IMAGE_USER_INSTRUCTION,
      textTemperature: options.textTemperature ?? 0,
      ensureBcrsRefund: options.ensureBcrsRefund ?? true,
      textModel: options.textModel ?? TOKENHUB_TEXT_MODEL,
      visionModel: options.visionModel ?? TOKENHUB_VISION_MODEL,
      strictResponseSchema: options.strictResponseSchema ?? true,
      enforceNotSurePolicy: options.enforceNotSurePolicy ?? true,
      validateResultSemantics: options.validateResultSemantics ?? true,
      nextActions: options.nextActions ?? true,
    };
  }

  async classify(request: ClassifyRequest, signal?: AbortSignal): Promise<ClassifyResult> {
    const locale = request.locale ?? 'en';
    const langName = LOCALE_LANGUAGE_NAME[locale];
    const model = request.image ? this.options.visionModel : this.options.textModel;

    const textPrompt = request.text
      ? `Classify this item: ${request.text}\n\nRespond in ${langName}.`
      : [
          'What is this item? Classify it for recycling in Singapore.',
          this.options.imageUserInstruction,
          `Respond in ${langName}.`,
        ].filter(Boolean).join(' ');

    // Text-only requests send a plain string rather than a single-element content
    // array. Both shapes are valid OpenAI-compatible input, but only the plain one
    // has been exercised against hy3.
    const userContent = request.image
      ? [
          {
            type: 'image_url' as const,
            image_url: { url: `data:image/jpeg;base64,${request.image}` },
          },
          { type: 'text' as const, text: textPrompt },
        ]
      : textPrompt;

    // Classification follows the prompt's channel rules; it does not sample around
    // them, because a false return_point sends someone to claim a refund that does
    // not exist. The vendor fixes the vision model's temperature, so classifyItem
    // votes over independent image samples instead.
    const sampling = request.image
      ? TOKENHUB_VISION_REQUEST
      : { ...TOKENHUB_TEXT_REQUEST, temperature: this.options.textTemperature };
    const text = await requestTokenHubText(this.apiKey, {
      model,
      messages: [
        { role: 'system', content: this.options.getSystemPrompt(locale, request.image ? 'image' : 'text') },
        { role: 'user', content: userContent },
      ],
      response_format: this.options.strictResponseSchema
        ? (this.options.nextActions ? ACTION_CLASSIFY_RESPONSE_FORMAT : STRICT_CLASSIFY_RESPONSE_FORMAT)
        : { type: 'json_object' },
      ...sampling,
    }, signal);
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new RetryableProviderError(
        `TokenHub returned non-JSON response: ${text.slice(0, 200)}`,
      );
    }

    let result: ClassifyResult;
    let itemKind: z.infer<typeof ItemKindSchema>;
    let evidence: z.infer<typeof BeverageEvidenceSchema>;
    try {
      const resultSchema = this.options.validateResultSemantics
        ? ClassifyResultSchema
        : ClassifyResultShapeSchema;
      const raw: unknown = JSON.parse(jsonMatch[0]);
      const { item_kind, ...classification } = withDerivedStatus(raw) as Record<string, unknown>;
      itemKind = ItemKindSchema.parse(item_kind);
      const parsed = resultSchema.parse(classification);
      if (parsed.channel === 'ewaste' && !isEwasteItemKind(itemKind)) {
        throw new Error('ewaste requires an electronic waste item_kind');
      }
      const policySafe = this.options.enforceNotSurePolicy
        ? enforceNotSurePolicy(parsed, locale)
        : parsed;
      if (!this.options.nextActions) {
        return applyItemKindPolicy(this.options.ensureBcrsRefund
          ? ensureBcrsRefundText(policySafe, locale)
          : policySafe, itemKind, locale);
      }
      evidence = BeverageEvidenceSchema.parse((raw as { beverage_evidence: unknown }).beverage_evidence);
      result = policySafe;
    } catch (err) {
      throw new RetryableProviderError(
        `TokenHub returned an invalid classification: ${(err as Error).message}`,
      );
    }

    // Channel safety, actions and their copy are application-owned, never accepted
    // from provider prose.
    const decided = applyBeverageActionPolicy(
      result,
      evidence,
      locale,
      request.image ? 'image' : 'text',
    );
    return ClassifyResultSchema.parse(applyItemKindPolicy(this.options.ensureBcrsRefund
      ? ensureBcrsRefundText(decided, locale)
      : decided, itemKind, locale));
  }
}

/**
 * Status is a function of the channel, so the model is never asked for it.
 *
 * When the model also wrote it, the two could disagree, and every disagreement cost a
 * full retry: one in 73 image cases on 2026-11-06 took 42s that way. A status in the
 * answer now means the provider ignored the response schema, so it is rejected rather
 * than overwritten.
 */
function withDerivedStatus(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  if ('status' in raw) throw new Error('status is derived from the channel; the response schema has none');
  const { channel } = raw as { channel?: unknown };
  const status = channel === null ? 'not_sure'
    : typeof channel === 'string' && Object.hasOwn(CHANNEL_STATUS, channel)
      ? CHANNEL_STATUS[channel as ChannelType]
      : undefined;
  return { ...raw, status };
}

/** A model's own not_sure gets the same application-owned copy as a policy downgrade. */
function enforceNotSurePolicy(result: ClassifyResult, locale: Locale): ClassifyResult {
  return result.status === 'not_sure' ? toUnconfirmed(result, locale) : result;
}

/** BCRS instructions are statutory/product copy and must not be improvised by a model. */
function ensureBcrsRefundText(result: ClassifyResult, locale: Locale): ClassifyResult {
  if (result.channel !== 'return_point') return result;
  return {
    ...result,
    reason: t(locale, 'bcrs.classifyReason'),
    preparation: [
      t(locale, 'bcrs.step1'),
      t(locale, 'bcrs.step2'),
      t(locale, 'bcrs.step3'),
      t(locale, 'bcrs.step4'),
    ],
    tip: t(locale, 'bcrs.refundAmount'),
  };
}

/** TokenHub documents Retry-After as a number of seconds. */
function parseRetryAfterMs(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1_000 : undefined;
}

/** Keep the request id even when the provider's human-readable message is long. */
async function formatApiError(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '');
  let body: TokenHubErrorBody | undefined;
  try {
    body = JSON.parse(raw) as TokenHubErrorBody;
  } catch {
    // The bounded raw body below is still useful if the gateway did not return JSON.
  }

  const error = body?.error;
  const code = typeof error?.code === 'string' || typeof error?.code === 'number'
    ? String(error.code)
    : undefined;
  const detail = typeof error?.message === 'string'
    ? error.message.slice(0, 200)
    : raw.slice(0, 200);
  const requestId = typeof error?.request_id === 'string' ? error.request_id : undefined;

  return [
    `TokenHub API error: ${res.status}`,
    code && `code=${code}`,
    detail,
    requestId && `request_id=${requestId}`,
  ].filter(Boolean).join(' ');
}

/**
 * The only cost telemetry that exists.
 *
 * TokenHub bills post-paid and exposes no cost endpoint — /v1/pricing, /v1/usage
 * and /v1/dashboard/billing/* are all 404, and neither the response body nor its
 * headers carry a price. Unit rates live in the console, so the token counts logged
 * here are the only per-request record from which spend can be reconstructed.
 *
 * Two of the fields earn their place beyond accounting:
 *  - cached_tokens: on the text path the ~1.1k system prompt is identical on every
 *    call and the gateway caches it automatically — measured 896-1024 of 1109, so
 *    input is close to free after the first request. If that collapses to zero,
 *    input cost has quietly multiplied. On the image path only the prompt before
 *    the photo can be shared — 48% of input across 108 kimi-k3.1-pro calls on
 *    2026-11-02 — so image input cost must be read from every response.
 *  - reasoning_tokens: billed as output whether or not anything reads them, and the
 *    mechanism behind every truncated-JSON defect this classifier has had. A request
 *    that disables thinking asks for none, so any nonzero reading there is the
 *    provider overriding us. The vision model always reasons; low effort and the
 *    output cap bound it, and this count is the record of what it spent.
 */
function logUsage(
  model: string,
  usage: TokenHubUsage | undefined,
  finishReason: string | undefined,
  thinkingDisabled: boolean,
) {
  if (!usage) return;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  const reasoning = usage.completion_tokens_details?.reasoning_tokens ?? 0;
  console.info(
    `[ai] tokenhub ${model} in=${usage.prompt_tokens} (cached ${cached}) out=${usage.completion_tokens}` +
      ` reasoning=${reasoning} finish=${finishReason}`,
  );
  if (thinkingDisabled && reasoning > 0) {
    console.warn(`[ai] ${model} spent ${reasoning} reasoning tokens — it is billed as output and eats max_tokens`);
    // The request set TOKENHUB_THINKING_DISABLED, so a nonzero count is the provider
    // declining it: a silent vendor-side change to a model chosen *because* it did
    // not think. This same console.warn already existed on 2026-08-29 and recorded
    // the regression faithfully — nobody read it, and a user ate a 500 for a day.
    // So it also goes to the event stream every other API outcome lands in, where
    // one `grep '"evt":"provider_contract"'` answers "is this still true?".
    logEvent('provider_contract', {
      provider: 'tokenhub',
      model,
      issue: 'reasoning_not_disabled',
      reasoning,
      out: usage.completion_tokens,
      finish: finishReason ?? null,
      expectedReasoning: 0,
    });
  }
}
