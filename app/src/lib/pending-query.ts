import { MAX_CLASSIFY_TEXT_LENGTH } from '@binwhere/core';

/**
 * Short-lived client handoff from blog quick-lookup cards to the home classifier.
 *
 * Kept in sessionStorage instead of a URL query parameter so user-entered item
 * descriptions never appear in web-server access logs or GA4 page_location URLs.
 */

export const PENDING_QUERY_KEY = 'binwhere:pending_query';
export const MAX_PENDING_QUERY_LENGTH = MAX_CLASSIFY_TEXT_LENGTH;
export const PENDING_QUERY_TTL_MS = 30_000;

interface PendingQueryPayload {
  text: string;
  createdAt: number;
}

/** Truncate to <= MAX_PENDING_QUERY_LENGTH UTF-16 code units without splitting surrogate pairs. */
function normalizeQueryText(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  if (trimmed.length <= MAX_PENDING_QUERY_LENGTH) return trimmed;
  let out = '';
  for (const ch of trimmed) {
    if (out.length + ch.length > MAX_PENDING_QUERY_LENGTH) break;
    out += ch;
  }
  return out;
}

export function setPendingQuery(rawText: string, now = Date.now()): boolean {
  const text = normalizeQueryText(rawText);
  if (!text || typeof window === 'undefined') return false;

  try {
    const payload: PendingQueryPayload = { text, createdAt: now };
    window.sessionStorage.setItem(PENDING_QUERY_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function consumePendingQuery(now = Date.now()): string | null {
  if (typeof window === 'undefined') return null;

  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(PENDING_QUERY_KEY);
    if (raw !== null) {
      window.sessionStorage.removeItem(PENDING_QUERY_KEY);
    }
  } catch {
    return null;
  }

  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof (parsed as PendingQueryPayload).text !== 'string' ||
      typeof (parsed as PendingQueryPayload).createdAt !== 'number'
    ) {
      return null;
    }

    const { text, createdAt } = parsed as PendingQueryPayload;
    if (!Number.isFinite(createdAt) || now < createdAt || now - createdAt > PENDING_QUERY_TTL_MS) {
      return null;
    }

    const normalized = normalizeQueryText(text);
    return normalized || null;
  } catch {
    return null;
  }
}
