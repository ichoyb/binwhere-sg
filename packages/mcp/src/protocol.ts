import {
  getSingaporeRecyclingGuidance,
  validateGuidanceInput,
} from './guidance';
import {
  buildPostalIndex,
  findSingaporeRecyclingPoints,
  validateFindPointsInput,
  type PostalIndex,
} from './points';
import type {
  JsonRpcResponse,
  McpServerDeps,
  McpToolCallResult,
} from './types';

export const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

const SERVER_INSTRUCTIONS = [
  'BinWhere provides official Singapore recycling guidance (NEA rules and the S$0.10 BCRS Beverage Container Return Scheme) and lookup across 15,000+ Singapore drop-off points.',
  'Recommended workflow: call get_sg_recycling_guidance first to determine the right Singapore channel and item_kind, then call find_recycling_points using next_lookup_channel if a physical drop-off point is needed.',
  'Never invent user coordinates. Ask for a 6-digit Singapore postal code or Singapore planning area name if location is unknown.',
].join(' ');

export const MCP_TOOLS = [
  {
    name: 'get_sg_recycling_guidance',
    title: 'Singapore Recycling & BCRS Guidance',
    description:
      'Get official Singapore recycling rules, preparation steps, and S$0.10 BCRS beverage deposit eligibility for a household item. Returns next_lookup_channel to pass into find_recycling_points when drop-off is needed.',
    annotations: {
      title: 'Singapore Recycling & BCRS Guidance',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        item: {
          type: 'string',
          description:
            'Household item name or short description (e.g. "Milo packet drink", "100PLUS 325ml can", "power bank", "kopi plastic bag", "broken mattress").',
        },
        container_material: {
          type: 'string',
          enum: ['plastic', 'metal', 'glass', 'carton', 'other'],
          description:
            'Optional container material for drinks or packaging (plastic, metal, glass, carton, other).',
        },
        volume_ml: {
          type: 'number',
          description:
            'Optional container volume in millilitres (e.g. 100, 325, 500, 1500, 5000). Used for Singapore BCRS 150 ml–3 L eligibility.',
        },
        condition: {
          type: 'string',
          enum: ['clean', 'dirty', 'crushed_or_damaged'],
          description:
            'Optional item condition. Use "dirty" for food-stained/greasy items, "crushed_or_damaged" for crushed cans/bottles or broken barcodes.',
        },
        deposit_mark: {
          type: 'string',
          enum: ['yes', 'no', 'unknown'],
          description:
            'Optional: whether the Singapore Deposit Mark ("10¢ SG RETURN") is present. Defaults to "unknown" when not verified.',
        },
      },
      required: ['item'],
      additionalProperties: false,
    },
  },
  {
    name: 'find_recycling_points',
    title: 'Find Singapore Recycling Points',
    description:
      'Find nearby Singapore recycling drop-off points (blue bins, BCRS Return Right machines, ALBA e-waste bins, Cloop textile bins, and donation channels). Searches within 1 km first, expands to 5 km, and falls back to the nearest points in Singapore if none exist within 5 km. Provide either "location" (6-digit Singapore postal code or planning area name) OR user-provided "lat" and "lng".',
    annotations: {
      title: 'Find Singapore Recycling Points',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        channel: {
          type: 'string',
          enum: [
            'blue_bin',
            'return_point',
            'ewaste',
            'ewaste_battery',
            'lighting',
            'textile',
            'donation',
          ],
          description:
            'Recycling channel to search. Use next_lookup_channel from get_sg_recycling_guidance when available.',
        },
        location: {
          type: 'string',
          description:
            '6-digit Singapore postal code (e.g. "560123") or Singapore planning area name (e.g. "Tampines", "Ang Mo Kio", "Bishan", "大巴窑"). Do not combine with lat/lng.',
        },
        lat: {
          type: 'number',
          description:
            'Optional latitude within Singapore (1.15 to 1.48). Only pass when directly provided by the user; do not combine with location.',
        },
        lng: {
          type: 'number',
          description:
            'Optional longitude within Singapore (103.58 to 104.10). Only pass when directly provided by the user; do not combine with location.',
        },
        item_kind: {
          type: 'string',
          enum: [
            'ict_equipment',
            'other_electrical',
            'large_household_appliance',
            'electric_mobility_device',
            'clothing',
            'books',
            'furniture',
            'toys',
            'appliances',
          ],
          description:
            'Optional filter for channel="ewaste" (ict_equipment, other_electrical, large_household_appliance, electric_mobility_device) or channel="donation" (clothing, books, furniture, toys, appliances).',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          description: 'Maximum number of points to return (1–10, default 5).',
        },
      },
      required: ['channel'],
      additionalProperties: false,
    },
  },
] as const;

export interface HandledRpcOutcome {
  /** null for JSON-RPC notifications (HTTP 202 / stdio silent). */
  response: JsonRpcResponse | null;
  method: string | null;
  toolName: string | null;
  ok: boolean;
  /** True when the envelope itself was malformed (HTTP 400). */
  invalidRequest?: boolean;
}

function rpcError(id: string | number | null, code: number, message: string): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: { code, message },
  };
}

function toolError(message: string): McpToolCallResult {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  };
}

function toolSuccess(payload: Record<string, unknown>): McpToolCallResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function negotiateProtocolVersion(requested: unknown): string {
  if (typeof requested === 'string' && (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)) {
    return requested;
  }
  return LATEST_PROTOCOL_VERSION;
}

export function createMcpHandler(deps: McpServerDeps) {
  let cachedPostalIndex: PostalIndex | undefined;
  const getPostalIndex = () => {
    if (!cachedPostalIndex) {
      cachedPostalIndex = buildPostalIndex(deps.points);
    }
    return cachedPostalIndex;
  };

  function handleMessage(raw: unknown): HandledRpcOutcome {
    // Reject JSON-RPC batch arrays and non-object envelopes.
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {
        response: rpcError(null, -32600, 'Invalid Request: expected a single JSON-RPC 2.0 object (batch arrays are not supported).'),
        method: null,
        toolName: null,
        ok: false,
        invalidRequest: true,
      };
    }

    const msg = raw as Record<string, unknown>;
    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
    const rawId = hasId ? msg.id : null;
    const validId = rawId === null || typeof rawId === 'string' || typeof rawId === 'number';

    if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string' || !msg.method || !validId) {
      return {
        response: rpcError(validId ? (rawId as string | number | null) : null, -32600, 'Invalid Request: malformed JSON-RPC 2.0 envelope.'),
        method: typeof msg.method === 'string' ? msg.method : null,
        toolName: null,
        ok: false,
        invalidRequest: true,
      };
    }

    const id = rawId as string | number | null;
    const method = msg.method;
    const params = msg.params && typeof msg.params === 'object' && !Array.isArray(msg.params)
      ? (msg.params as Record<string, unknown>)
      : {};

    // Notifications (no id) require no response body.
    if (!hasId) {
      return { response: null, method, toolName: null, ok: true };
    }

    switch (method) {
      case 'initialize': {
        const protocolVersion = negotiateProtocolVersion(params.protocolVersion);
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion,
              capabilities: {
                tools: { listChanged: false },
              },
              serverInfo: {
                name: 'binwhere-singapore',
                version: deps.serverVersion ?? '0.1.0',
              },
              instructions: SERVER_INSTRUCTIONS,
            },
          },
          method,
          toolName: null,
          ok: true,
        };
      }

      case 'ping': {
        return {
          response: { jsonrpc: '2.0', id, result: {} },
          method,
          toolName: null,
          ok: true,
        };
      }

      case 'tools/list': {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: { tools: MCP_TOOLS },
          },
          method,
          toolName: null,
          ok: true,
        };
      }

      case 'tools/call': {
        const toolName = typeof params.name === 'string' ? params.name : null;
        if (!toolName) {
          return {
            response: rpcError(id, -32602, 'Invalid params: "name" is required for tools/call.'),
            method,
            toolName: null,
            ok: false,
          };
        }

        const args = params.arguments ?? {};

        if (toolName === 'get_sg_recycling_guidance') {
          const validated = validateGuidanceInput(args);
          if (!validated.ok) {
            return {
              response: { jsonrpc: '2.0', id, result: toolError(validated.error) },
              method,
              toolName,
              ok: false,
            };
          }
          const guidance = getSingaporeRecyclingGuidance(validated.data, deps.guides);
          return {
            response: {
              jsonrpc: '2.0',
              id,
              result: toolSuccess(guidance as unknown as Record<string, unknown>),
            },
            method,
            toolName,
            ok: true,
          };
        }

        if (toolName === 'find_recycling_points') {
          const validated = validateFindPointsInput(args);
          if (!validated.ok) {
            return {
              response: { jsonrpc: '2.0', id, result: toolError(validated.error) },
              method,
              toolName,
              ok: false,
            };
          }
          const found = findSingaporeRecyclingPoints(
            validated.data,
            deps.points,
            getPostalIndex(),
            deps.dataDate,
          );
          if (!found.ok) {
            return {
              response: { jsonrpc: '2.0', id, result: toolError(found.error) },
              method,
              toolName,
              ok: false,
            };
          }
          return {
            response: {
              jsonrpc: '2.0',
              id,
              result: toolSuccess(found.data as unknown as Record<string, unknown>),
            },
            method,
            toolName,
            ok: true,
          };
        }

        return {
          response: rpcError(id, -32602, `Unknown tool "${toolName}". Available tools: get_sg_recycling_guidance, find_recycling_points.`),
          method,
          toolName,
          ok: false,
        };
      }

      default: {
        return {
          response: rpcError(id, -32601, `Method not found: ${method}`),
          method,
          toolName: null,
          ok: false,
        };
      }
    }
  }

  return { handleMessage };
}
