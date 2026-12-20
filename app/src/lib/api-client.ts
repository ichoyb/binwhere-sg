import {
  API_V1_PATHS,
  ApiErrorResponseSchema,
  ClassifyRequestSchema,
  ClassifyResultSchema,
  NearbyQuerySchema,
  NearbyResponseSchema,
  parseRetryAfter,
  type ApiErrorCode,
  type ClassifyRequest,
  type ClassifyResult,
  type NearbyQueryInput,
  type NearbyResponse,
} from '@binwhere/core';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function toApiError(
  response: Response,
): Promise<ApiError> {
  try {
    const parsed = ApiErrorResponseSchema.safeParse(await response.json());
    if (parsed.success) {
      return new ApiError(response.status, parsed.data.code, parsed.data.error);
    }
  } catch {
    // Handled below as a v1 contract violation.
  }
  return new ApiError(
    response.status,
    'INVALID_RESPONSE',
    'Invalid API error response',
  );
}

export async function classifyItem(
  params: ClassifyRequest,
): Promise<ClassifyResult> {
  const parsedRequest = ClassifyRequestSchema.safeParse(params);
  if (!parsedRequest.success) {
    throw new ApiError(400, 'INVALID_INPUT', 'Invalid classification request');
  }

  let response: Response;
  try {
    response = await fetch(API_V1_PATHS.classify, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsedRequest.data),
    });
  } catch (error) {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      error instanceof Error ? error.message : 'Network request failed',
    );
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  try {
    return ClassifyResultSchema.parse(await response.json());
  } catch {
    throw new ApiError(502, 'INVALID_RESPONSE', 'Invalid classification response');
  }
}

export async function fetchNearby(
  params: NearbyQueryInput,
  signal?: AbortSignal,
): Promise<NearbyResponse> {
  signal?.throwIfAborted();
  const parsedQuery = NearbyQuerySchema.safeParse(params);
  if (!parsedQuery.success) {
    throw new ApiError(400, 'INVALID_INPUT', 'Invalid nearby query');
  }
  const input = parsedQuery.data;
  const query = new URLSearchParams({
    lat: String(input.lat),
    lng: String(input.lng),
    channel: input.channel,
    limit: String(input.limit),
    radius: String(input.radius),
  });
  if (input.acceptedItem) query.set('acceptedItem', input.acceptedItem);
  if (input.itemKind) query.set('itemKind', input.itemKind);

  let response: Response;
  try {
    response = await fetch(`${API_V1_PATHS.nearby}?${query}`, { signal });
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      error instanceof Error ? error.message : 'Network request failed',
    );
  }

  signal?.throwIfAborted();
  // A rate-limiting proxy can return HTML instead of the API error envelope.
  if (response.status === 429) {
    const seconds = parseRetryAfter(response.headers.get('Retry-After'), Date.now());
    throw new ApiError(429, 'RATE_LIMITED', 'Usage limit reached', seconds);
  }
  if (!response.ok) {
    const error = await toApiError(response);
    signal?.throwIfAborted();
    throw error;
  }

  try {
    const body = await response.json();
    signal?.throwIfAborted();
    return NearbyResponseSchema.parse(body);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError(502, 'INVALID_RESPONSE', 'Invalid nearby response');
  }
}

export function isRetryable(error: unknown): boolean {
  return error instanceof ApiError
    && (error.status === 0 || error.status >= 500)
    && error.code !== 'INVALID_RESPONSE'
    // The classify provider has already exhausted its own bounded retries. Running
    // the whole request again here doubles both upstream attempts and user latency.
    && error.code !== 'CLASSIFICATION_FAILED';
}
