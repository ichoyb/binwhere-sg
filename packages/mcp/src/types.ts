import type {
  ChannelType,
  ClassifyResult,
  ClassifyStatus,
  EwasteAccept,
  ItemKind,
  NearbyChannel,
} from '../../core/src';

export interface McpItemGuide {
  readonly slug: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly result: ClassifyResult;
  readonly singaporeNote: string;
  readonly guideUrl: string;
}

export interface McpPointRecord {
  readonly channel: 'blue_bin' | 'return_point' | 'ewaste' | 'textile' | 'donation';
  readonly name: string;
  readonly address: string;
  readonly postalCode: string;
  readonly lat: number;
  readonly lng: number;
  readonly accepts?: string;
  readonly ewasteAccepts?: readonly EwasteAccept[];
  readonly donationCategories?: readonly string[];
  readonly openingHours?: string;
}

export interface McpServerDeps {
  readonly guides: readonly McpItemGuide[];
  readonly points: readonly McpPointRecord[];
  /** ISO date string (YYYY-MM-DD) of the recycling point snapshot. */
  readonly dataDate: string;
  readonly serverVersion?: string;
}

export type ContainerMaterial = 'plastic' | 'metal' | 'glass' | 'carton' | 'other';
export type ItemCondition = 'clean' | 'dirty' | 'crushed_or_damaged';
export type DepositMarkState = 'yes' | 'no' | 'unknown';

export interface GuidanceInput {
  item: string;
  container_material?: ContainerMaterial;
  volume_ml?: number;
  condition?: ItemCondition;
  deposit_mark?: DepositMarkState;
}

export interface GuidanceOutput {
  item: string;
  resolution_status: 'resolved' | 'needs_info' | 'no_match';
  channel: ChannelType | null;
  status: ClassifyStatus;
  bcrs_eligible: 'yes' | 'no' | 'unknown';
  summary: string;
  preparation: string[];
  next_lookup_channel: NearbyChannel | null;
  item_kind?: ItemKind;
  note?: string;
  guide_url?: string;
}

export interface FindPointsInput {
  channel: NearbyChannel;
  location?: string;
  lat?: number;
  lng?: number;
  item_kind?: ItemKind;
  limit?: number;
}

export type LocationPrecision = 'exact' | 'postal' | 'sector' | 'area';

export interface FoundPoint {
  name: string;
  address: string;
  postal_code?: string;
  straight_line_km: number;
  accepts?: string;
  opening_hours?: string;
  map_url: string;
}

export interface FindPointsOutput {
  channel: NearbyChannel;
  resolved_location: string;
  location_precision: LocationPrecision;
  search_radius_km: number;
  data_date: string;
  count: number;
  note?: string;
  points: FoundPoint[];
}

export interface McpToolCallResult {
  content: Array<{ type: 'text'; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}
