import { NextRequest, NextResponse } from 'next/server';
import { SUPPORTED_PROTOCOL_VERSIONS } from '@binwhere/mcp';
import { getClientIp, HttpError, readJsonBodyWithLimit } from '@/lib/http-utils';
import { getMcpHandler } from '@/lib/mcp-server';
import { clientId, logEvent } from '@/lib/telemetry';

const MAX_BODY_BYTES = 16 * 1024;
const MINUTE_MS = 60_000;
const CLEANUP_INTERVAL_MS = 5 * MINUTE_MS;
const MAX_BUCKETS = 10_000;

const ALLOWED_WEB_ORIGINS = new Set([
  'https://binwhere.sg',
  'https://www.binwhere.sg',
]);

const HANDSHAKE_METHODS = new Set([
  'initialize',
  'notifications/initialized',
  'ping',
  'tools/list',
]);

class McpRateLimiter {
  private buckets = new Map<string, number[]>();
  private lastCleanup = Date.now();

  check(bucketId: string, max: number): { ok: boolean; retryAfterS: number } {
    this.maybeCleanup();
    const now = Date.now();
    const cutoff = now - MINUTE_MS;
    const timestamps = this.buckets.get(bucketId) ?? [];
    const valid = timestamps.filter((t) => t > cutoff);

    if (valid.length >= max) {
      const retryAfterS = Math.max(1, Math.ceil((valid[0] - cutoff) / 1000));
      this.buckets.set(bucketId, valid);
      return { ok: false, retryAfterS };
    }

    valid.push(now);
    this.buckets.set(bucketId, valid);
    return { ok: true, retryAfterS: 0 };
  }

  reset() {
    this.buckets.clear();
  }

  private maybeCleanup() {
    const now = Date.now();
    if (now - this.lastCleanup < CLEANUP_INTERVAL_MS) return;
    this.lastCleanup = now;

    for (const [id, timestamps] of this.buckets) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] < now - MINUTE_MS) {
        this.buckets.delete(id);
      }
    }

    if (this.buckets.size > MAX_BUCKETS) {
      const sorted = Array.from(this.buckets.entries())
        .sort((a, b) => (a[1][a[1].length - 1] ?? 0) - (b[1][b[1].length - 1] ?? 0));
      const dropCount = Math.floor(sorted.length / 2);
      for (let i = 0; i < dropCount; i++) {
        this.buckets.delete(sorted[i][0]);
      }
    }
  }
}

// Isolated from /api/v1 and /api/v2 rate-limit buckets so MCP traffic never affects the app.
const mcpRateLimiter = new McpRateLimiter();

function isAllowedMcpOrigin(originHeader: string | null): boolean {
  // Native MCP clients, CLI tools, and server-side agents do not send an Origin header.
  if (!originHeader) return true;
  if (ALLOWED_WEB_ORIGINS.has(originHeader)) return true;

  // Allow local MCP Inspector / developer tools over localhost loopback.
  try {
    const parsed = new URL(originHeader);
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

function jsonRpcErrorResponse(
  code: number,
  message: string,
  status: number,
  headers?: HeadersInit,
) {
  return NextResponse.json(
    { jsonrpc: '2.0', id: null, error: { code, message } },
    { status, headers: { 'Cache-Control': 'no-store', ...headers } },
  );
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  const client = clientId(request);
  const elapsed = () => Date.now() - startedAt;

  if (!isAllowedMcpOrigin(request.headers.get('origin'))) {
    logEvent('mcp', { client, ok: false, http: 403, ms: elapsed() });
    return jsonRpcErrorResponse(-32000, 'Forbidden origin', 403);
  }

  const protocolHeader = request.headers.get('mcp-protocol-version')?.trim();
  if (
    protocolHeader &&
    !(SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(protocolHeader)
  ) {
    logEvent('mcp', { client, ok: false, http: 400, ms: elapsed() });
    return jsonRpcErrorResponse(
      -32600,
      `Unsupported MCP-Protocol-Version "${protocolHeader}". Supported: ${SUPPORTED_PROTOCOL_VERSIONS.join(', ')}.`,
      400,
    );
  }

  let body: unknown;
  try {
    body = await readJsonBodyWithLimit(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof HttpError && error.status === 413) {
      logEvent('mcp', { client, ok: false, http: 413, ms: elapsed() });
      return jsonRpcErrorResponse(-32600, 'Request body exceeds 16 KB limit', 413);
    }
    logEvent('mcp', { client, ok: false, http: 400, ms: elapsed() });
    return jsonRpcErrorResponse(-32700, 'Parse error: invalid JSON body', 400);
  }

  const rawMethod =
    body && typeof body === 'object' && !Array.isArray(body) && typeof (body as Record<string, unknown>).method === 'string'
      ? ((body as Record<string, unknown>).method as string)
      : null;

  const isHandshake = rawMethod !== null && HANDSHAKE_METHODS.has(rawMethod);
  const tier = isHandshake ? 'handshake' : 'call';
  const ipLimit = isHandshake ? 120 : 60;
  const globalLimit = isHandshake ? 2000 : 1000;
  const ip = getClientIp(request);

  const ipCheck = mcpRateLimiter.check(`mcp:${tier}:ip:${ip}`, ipLimit);
  if (!ipCheck.ok) {
    logEvent('mcp', { client, method: rawMethod, ok: false, http: 429, ms: elapsed() });
    return jsonRpcErrorResponse(
      -32000,
      'Rate limit exceeded. Please retry shortly.',
      429,
      { 'Retry-After': String(ipCheck.retryAfterS) },
    );
  }

  const globalCheck = mcpRateLimiter.check(`mcp:${tier}:global`, globalLimit);
  if (!globalCheck.ok) {
    logEvent('mcp', { client, method: rawMethod, ok: false, http: 429, ms: elapsed() });
    return jsonRpcErrorResponse(
      -32000,
      'Service temporarily busy. Please retry shortly.',
      429,
      { 'Retry-After': String(globalCheck.retryAfterS) },
    );
  }

  try {
    const handler = getMcpHandler();
    const outcome = handler.handleMessage(body);

    // Privacy invariant: log only anonymous metadata — never coordinates, postal codes, or item text.
    const status = outcome.invalidRequest ? 400 : outcome.response === null ? 202 : 200;
    logEvent('mcp', {
      client,
      method: outcome.method,
      tool: outcome.toolName,
      ok: outcome.ok,
      http: status,
      ms: elapsed(),
    });

    if (outcome.response === null) {
      return new NextResponse(null, {
        status: 202,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    return NextResponse.json(outcome.response, {
      status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[api/mcp] Unexpected error:', error);
    logEvent('mcp', { client, method: rawMethod, ok: false, http: 500, ms: elapsed() });
    return jsonRpcErrorResponse(-32603, 'Internal error', 500);
  }
}

export async function GET() {
  return NextResponse.json(
    { error: 'Method Not Allowed. Send MCP JSON-RPC requests via HTTP POST.' },
    { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } },
  );
}

export async function DELETE() {
  return NextResponse.json(
    { error: 'Method Not Allowed. This MCP endpoint is stateless.' },
    { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } },
  );
}
