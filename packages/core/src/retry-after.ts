import type { TranslationKey } from './i18n';

// BinWhere sends seconds. Web callers also supply a clock for HTTP dates from an edge proxy.
export function parseRetryAfter(value: string | null, nowMs?: number): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds * 1000) ? seconds : null;
  }
  if (nowMs === undefined || !value.endsWith(' GMT')) return null;
  const date = new Date(value);
  if (date.toUTCString() !== value) return null;
  return Math.max(0, Math.ceil((date.getTime() - nowMs) / 1000));
}

export function rateLimitMessage(seconds: number | null): { key: TranslationKey; n?: number } {
  if (seconds === null || seconds === 0) return { key: 'error.rateLimited' };
  if (seconds < 60) return { key: 'error.rateLimitedSeconds', n: seconds };
  if (seconds < 3600) return { key: 'error.rateLimitedMinutes', n: Math.ceil(seconds / 60) };
  return { key: 'error.rateLimitedHours', n: Math.ceil(seconds / 3600) };
}
