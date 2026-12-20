/**
 * SG-RecycleBench-v1 open CLI benchmark runner.
 *
 * Compares any OpenAI-compatible, Anthropic, Gemini, fal.ai (OpenRouter), OpenRouter, or TokenHub model
 * in two modes:
 *   - raw:    minimal zero-shot prompt without BinWhere's deterministic policy engine
 *   - hybrid: BinWhere's fact-extraction prompt + deterministic @binwhere/core rules
 *             (applyBeverageActionPolicy + applyItemKindPolicy)
 *
 * Usage:
 *   npm run benchmark:run -- --dry-run
 *   FAL_KEY=... npm run benchmark:run -- --provider=fal --model=openai/gpt-4.1-mini --mode=raw --suite=all-text
 *   OPENROUTER_API_KEY=... npm run benchmark:run -- --provider=openrouter --model=anthropic/claude-sonnet-4 --mode=hybrid --suite=sg-local
 *
 * Paid runs require explicit API credentials; --dry-run makes zero network calls.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import pLimit from 'p-limit';
import {
  BeverageEvidenceSchema,
  CHANNEL_STATUS,
  ClassifyResultSchema,
  ItemKindSchema,
  applyBeverageActionPolicy,
  applyItemKindPolicy,
  isDonationItemKind,
  isEwasteItemKind,
  toUnconfirmed,
  type ChannelType,
  type ClassifyResult,
  type Locale,
} from '@binwhere/core';
import { getClassifySystemPrompt } from '../../src/lib/ai/prompts/classify-system';
import { LOCALE_LANGUAGE_NAME } from '../../src/lib/i18n';
import {
  BENCHMARK_DATASET_DIGESTS,
  BENCHMARK_VERSION,
  selectTextSuite,
  type BenchmarkSuiteId,
  type BenchmarkTextCase,
} from './dataset';
import {
  evaluateBenchmarkCase,
  summarizeBenchmarkOutcomes,
  type BenchmarkArchitectureMode,
  type BenchmarkCaseOutcome,
  type BenchmarkRunReport,
  type BenchmarkTokenUsage,
} from './scoring';

type BenchmarkProviderId = 'openai' | 'openrouter' | 'fal' | 'gemini' | 'anthropic' | 'tokenhub';

const RESULTS_DIR = path.join(__dirname, 'results');

const PROVIDER_ENDPOINTS: Record<
  Exclude<BenchmarkProviderId, 'anthropic'>,
  { url: string; envKey: string; authScheme: 'Bearer' | 'Key' }
> = {
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    envKey: 'OPENAI_API_KEY',
    authScheme: 'Bearer',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    authScheme: 'Bearer',
  },
  fal: {
    url: 'https://fal.run/openrouter/router/openai/v1/chat/completions',
    envKey: 'FAL_KEY',
    authScheme: 'Key',
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    envKey: 'GEMINI_API_KEY',
    authScheme: 'Bearer',
  },
  tokenhub: {
    url: 'https://tokenhub-intl.tencentcloudmaas.com/v1/chat/completions',
    envKey: 'TOKENHUB_API_KEY',
    authScheme: 'Bearer',
  },
};

const RAW_SYSTEM_PROMPT = `You are a recycling classifier for Singapore.
Classify the user's item into one of these exact channels (or null if genuinely unsure):
- blue_bin
- return_point
- ewaste
- ewaste_battery
- lighting
- textile
- hazardous
- bulky_waste
- donation
- general_waste

Also return item_kind as one of:
ict_equipment, large_household_appliance, electric_mobility_device, other_electrical, books, stationery, toys, baby_and_children_items, household_goods, furniture, clothing, shoes, bags_and_accessories, food, other.

Respond ONLY with a valid JSON object matching:
{
  "item": "item name",
  "item_kind": "enum value",
  "confidence": 0.0-1.0,
  "channel": "channel_name or null",
  "reason": "brief explanation",
  "preparation": ["step 1"],
  "tip": ""
}`;

function parseArg(name: string): string | undefined {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function parseOptionalNumber(name: string): number | undefined {
  const raw = parseArg(name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid --${name}=${raw}; expected a non-negative number`);
  }
  return value;
}

function extractJsonObject(text: string): Record<string, unknown> {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error(`Model returned non-JSON output: ${text.slice(0, 160)}`);
  }
  const parsed: unknown = JSON.parse(match[0]);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Parsed JSON is not an object');
  }
  return parsed as Record<string, unknown>;
}

function deriveStatus(channel: unknown): ClassifyResult['status'] {
  if (channel === null) return 'not_sure';
  if (typeof channel === 'string' && Object.hasOwn(CHANNEL_STATUS, channel)) {
    return CHANNEL_STATUS[channel as ChannelType];
  }
  throw new Error(`Invalid channel value: ${String(channel)}`);
}

function parseRawModelAnswer(
  rawText: string,
  locale: Locale,
  mode: BenchmarkArchitectureMode,
): ClassifyResult {
  const obj = extractJsonObject(rawText);
  const channel = (obj.channel ?? null) as ChannelType | null;
  const status = deriveStatus(channel);
  const parsedItemKind = ItemKindSchema.safeParse(obj.item_kind);
  const itemKind = parsedItemKind.success ? parsedItemKind.data : 'other';

  const basePayload: Record<string, unknown> = {
    item: typeof obj.item === 'string' && obj.item.trim() ? obj.item : 'Unknown item',
    status,
    confidence: typeof obj.confidence === 'number' ? Math.max(0, Math.min(1, obj.confidence)) : 0.5,
    channel,
    reason: typeof obj.reason === 'string' && obj.reason.trim() ? obj.reason : 'No reason provided.',
    preparation: Array.isArray(obj.preparation) ? obj.preparation.map(String) : undefined,
    tip: typeof obj.tip === 'string' ? obj.tip : undefined,
  };

  if (mode === 'raw') {
    if (
      (channel === 'ewaste' && isEwasteItemKind(itemKind))
      || (channel === 'donation' && isDonationItemKind(itemKind))
    ) {
      basePayload.item_kind = itemKind;
    }
    return ClassifyResultSchema.parse(basePayload);
  }

  const parsedBase = ClassifyResultSchema.parse(basePayload);
  const policySafe = parsedBase.status === 'not_sure' ? toUnconfirmed(parsedBase, locale) : parsedBase;
  const evidence = BeverageEvidenceSchema.parse(obj.beverage_evidence);
  const withBeverage = applyBeverageActionPolicy(policySafe, evidence, locale, 'text');
  return ClassifyResultSchema.parse(applyItemKindPolicy(withBeverage, itemKind, locale));
}

async function callModel(params: {
  provider: BenchmarkProviderId;
  model: string;
  apiKey: string;
  baseUrl?: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ content: string; usage: BenchmarkTokenUsage }> {
  if (params.provider === 'anthropic') {
    const url = params.baseUrl ?? 'https://api.anthropic.com/v1/messages';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: 1024,
        temperature: 0,
        system: params.systemPrompt,
        messages: [{ role: 'user', content: params.userPrompt }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      throw new Error(`Anthropic API HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = await res.json() as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number };
    };
    const content = data.content?.find((part) => part.type === 'text')?.text;
    if (!content) throw new Error('Anthropic returned no text content');
    return {
      content,
      usage: {
        promptTokens: data.usage?.input_tokens ?? 0,
        completionTokens: data.usage?.output_tokens ?? 0,
        cachedTokens: data.usage?.cache_read_input_tokens ?? 0,
        reasoningTokens: 0,
      },
    };
  }

  const endpoint = params.baseUrl ?? PROVIDER_ENDPOINTS[params.provider].url;
  const authScheme = PROVIDER_ENDPOINTS[params.provider].authScheme;
  const body: Record<string, unknown> = {
    model: params.model,
    temperature: 0,
    max_tokens: params.provider === 'tokenhub' ? 1024 : 6144,
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
  };
  if (params.provider === 'tokenhub') {
    body.response_format = { type: 'json_object' };
    body.thinking = { type: 'disabled' };
  } else if (params.provider === 'openai' || params.provider === 'gemini') {
    body.response_format = { type: 'json_object' };
  }

  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `${authScheme} ${params.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        const errText = (await res.text()).slice(0, 200);
        if ((res.status === 429 || res.status >= 500) && attempt < 3) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 1_500));
          continue;
        }
        throw new Error(`${params.provider} API HTTP ${res.status}: ${errText}`);
      }
      const data = await res.json() as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          cost?: number;
          prompt_tokens_details?: { cached_tokens?: number };
          completion_tokens_details?: { reasoning_tokens?: number };
        };
      };
      const choice = data.choices?.[0];
      if (!choice?.message?.content) {
        throw new Error(`${params.provider} returned no message content`);
      }
      if (choice.finish_reason && choice.finish_reason !== 'stop' && choice.finish_reason !== 'end_turn') {
        throw new Error(`${params.provider} unfinished response (finish_reason=${choice.finish_reason})`);
      }
      return {
        content: choice.message.content,
        usage: {
          promptTokens: data.usage?.prompt_tokens ?? 0,
          completionTokens: data.usage?.completion_tokens ?? 0,
          cachedTokens: data.usage?.prompt_tokens_details?.cached_tokens ?? 0,
          reasoningTokens: data.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
          ...(typeof data.usage?.cost === 'number' ? { costUsd: data.usage.cost } : {}),
        },
      };
    } catch (err) {
      lastError = err as Error;
        if (attempt < 3 && /timeout|network|fetch failed|429|5\d\d|no message content|unfinished response/i.test(lastError.message)) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 1_500));
          continue;
        }
      throw lastError;
    }
  }
  throw lastError ?? new Error(`${params.provider} call failed`);
}

function suiteDigest(suite: BenchmarkSuiteId): string {
  switch (suite) {
    case 'consumer-text':
      return BENCHMARK_DATASET_DIGESTS.consumerTextDigest;
    case 'bcrs-text':
      return BENCHMARK_DATASET_DIGESTS.bcrsTextDigest;
    case 'sg-local':
      return BENCHMARK_DATASET_DIGESTS.sgLocalDigest;
    case 'all-text':
      return BENCHMARK_DATASET_DIGESTS.combinedTextDigest;
  }
}

async function main() {
  const dryRun = hasFlag('dry-run');
  if (!dryRun) {
    dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });
  }

  const provider = (parseArg('provider') ?? 'openrouter') as BenchmarkProviderId;
  if (!['openai', 'openrouter', 'fal', 'gemini', 'anthropic', 'tokenhub'].includes(provider)) {
    throw new Error(`Unsupported --provider=${provider}`);
  }
  const mode = (parseArg('mode') ?? 'raw') as BenchmarkArchitectureMode;
  if (mode !== 'raw' && mode !== 'hybrid') {
    throw new Error(`Invalid --mode=${mode}; expected raw or hybrid`);
  }
  const suite = (parseArg('suite') ?? 'all-text') as BenchmarkSuiteId;
  if (!['consumer-text', 'bcrs-text', 'sg-local', 'all-text'].includes(suite)) {
    throw new Error(`Invalid --suite=${suite}`);
  }
  const model = parseArg('model') ?? (dryRun ? 'dry-run-model' : '');
  if (!model) {
    throw new Error('--model=<model-id> is required for live runs');
  }

  const limit = parseOptionalNumber('limit');
  const inputCost = parseOptionalNumber('input-cost-per-1m');
  const outputCost = parseOptionalNumber('output-cost-per-1m');
  const pricingUsdPer1M = inputCost !== undefined && outputCost !== undefined
    ? { input: inputCost, output: outputCost }
    : undefined;

  const allCases = selectTextSuite(suite);
  const cases = limit !== undefined && limit > 0 ? allCases.slice(0, limit) : allCases;

  if (dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      benchmarkVersion: BENCHMARK_VERSION,
      suite,
      datasetDigest: suiteDigest(suite),
      selectedCases: cases.length,
      provider,
      model,
      mode,
      sampleCase: cases[0],
    }, null, 2));
    return;
  }

  const envKey = provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : PROVIDER_ENDPOINTS[provider].envKey;
  const apiKey = process.env[envKey];
  if (!apiKey) {
    throw new Error(`Missing required environment variable ${envKey} for --provider=${provider}`);
  }

  const baseUrl = parseArg('base-url');
  const concurrency = Math.max(1, Math.min(8, parseOptionalNumber('concurrency') ?? 3));
  const limiter = pLimit(concurrency);
  let completed = 0;

  const outcomes: BenchmarkCaseOutcome[] = await Promise.all(
    cases.map((testCase: BenchmarkTextCase) => limiter(async () => {
      const langName = LOCALE_LANGUAGE_NAME[testCase.locale];
      const systemPrompt = mode === 'hybrid'
        ? getClassifySystemPrompt(testCase.locale, 'text')
        : `${RAW_SYSTEM_PROMPT}\nRespond in ${langName}.`;
      const userPrompt = `Classify this item: ${testCase.text}\n\nRespond in ${langName}.`;

      const startedAt = Date.now();
      let outcome: BenchmarkCaseOutcome;
      try {
        const response = await callModel({
          provider,
          model,
          apiKey,
          baseUrl,
          systemPrompt,
          userPrompt,
        });
        const result = parseRawModelAnswer(response.content, testCase.locale, mode);
        outcome = evaluateBenchmarkCase(testCase, result, Date.now() - startedAt, response.usage, undefined, mode);
      } catch (err) {
        outcome = evaluateBenchmarkCase(
          testCase,
          null,
          Date.now() - startedAt,
          undefined,
          (err as Error).message,
          mode,
        );
      }
      completed += 1;
      if (completed % 25 === 0 || completed === cases.length) {
        console.log(`[${model}/${mode}] ${completed}/${cases.length} completed`);
      }
      return outcome;
    })),
  );

  const { metrics, byCategory } = summarizeBenchmarkOutcomes(outcomes, pricingUsdPer1M);
  const safeModelSlug = model.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const runId = `${provider}-${safeModelSlug}-${mode}-${suite}-${Date.now()}`;
  const report: BenchmarkRunReport = {
    schemaVersion: 1,
    runId,
    recordedAt: new Date().toISOString(),
    benchmarkVersion: BENCHMARK_VERSION,
    suite,
    datasetDigest: suiteDigest(suite),
    provider,
    model,
    architectureMode: mode,
    ...(pricingUsdPer1M ? { pricingUsdPer1M } : {}),
    metrics,
    byCategory,
    outcomes,
  };

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const outPath = parseArg('out') ?? path.join(RESULTS_DIR, `${runId}.json`);
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Saved benchmark report to ${outPath}`);
  console.log(JSON.stringify({ runId, model, mode, suite, metrics }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
