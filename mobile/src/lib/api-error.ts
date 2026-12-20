import { getFriendlyApiError, getFriendlyError, rateLimitMessage, t, type Locale } from '@binwhere/core';
import { ApiError } from '../api/client';

export { rateLimitMessage };

export function getMobileError(error: unknown, locale: Locale): string {
  if (error instanceof ApiError) {
    if (error.code === 'RATE_LIMITED') {
      const message = rateLimitMessage(error.retryAfterSeconds);
      return t(locale, message.key).replace('{n}', String(message.n));
    }
    return getFriendlyApiError(error.code, locale);
  }
  return getFriendlyError(error instanceof Error ? error.message : String(error), locale);
}
