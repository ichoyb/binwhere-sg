import guides from '../data/guides.json';
import type { McpItemGuide } from './types';

export const MCP_GUIDES = guides as readonly McpItemGuide[];
export { readMcpSnapshot } from './snapshot';

export type {
  ContainerMaterial,
  DepositMarkState,
  FindPointsInput,
  FindPointsOutput,
  FoundPoint,
  GuidanceInput,
  GuidanceOutput,
  ItemCondition,
  JsonRpcRequest,
  JsonRpcResponse,
  LocationPrecision,
  McpItemGuide,
  McpPointRecord,
  McpServerDeps,
  McpToolCallResult,
} from './types';

export {
  getSingaporeRecyclingGuidance,
  validateGuidanceInput,
} from './guidance';

export {
  buildPostalIndex,
  findSingaporeRecyclingPoints,
  validateFindPointsInput,
  type PostalIndex,
} from './points';

export {
  createMcpHandler,
  LATEST_PROTOCOL_VERSION,
  MCP_TOOLS,
  SUPPORTED_PROTOCOL_VERSIONS,
  type HandledRpcOutcome,
} from './protocol';
