import { isBuiltin } from 'node:module';

export interface Dependency {
  from: string;
  specifier: string;
  target: string;
  typeOnly: boolean;
}

// Each exception applies to one edge. Removing it from the graph also requires removing it here.
export const exceptions = [
  'A04 app/src/lib/rate-limit.ts value next/server',
  'A05 mobile/src/lib/destination.ts type ../hooks/useGeolocation',
  'A05 mobile/src/lib/straight-line-distance.ts type ../hooks/useGeolocation',
  'A07 packages/mcp/src/guidance.ts value ../../core/src',
  'A07 packages/mcp/src/points.ts value ../../core/src',
  'A07 packages/mcp/src/stdio.ts value ../../core/src',
  'A07 packages/mcp/src/types.ts type ../../core/src',
  "A06 packages/mcp/src/stdio.ts value import(seoItemsPath) via path.resolve(here, '..', '..', '..', 'app', 'src', 'data', 'seo-items.ts')",
];

const core = 'packages/core/';
const mcp = 'packages/mcp/';
const webLogic = /^app\/src\/(lib|types|data|domain|application)\//;
const mobileLogic = /^mobile\/src\/(lib|api|map|domain|application)\//;

function owner(file: string) {
  return file.match(/^(app|mobile|packages\/[^/]+)(?:\/|$)/)?.[1];
}

export function forbiddenEdge(edge: Dependency, client: boolean): string | undefined {
  const { from, target, specifier, typeOnly } = edge;
  if (!target) return from.startsWith(mcp) ? 'A06' : 'A07';

  if (from.startsWith(core)) {
    if (owner(target) && !target.startsWith(core)) return 'A01';
    if (!target.startsWith(core) && specifier !== 'zod') return 'A02';
  }
  if (client && !typeOnly && isServerModule(target)) return 'A03';
  if (webLogic.test(from) && (
    /^app\/src\/(app|components|hooks)\//.test(target)
    || /^next\/(server|headers)$/.test(specifier)
  )) return 'A04';
  if (mobileLogic.test(from) && /^mobile\/src\/(screens|components|hooks|state)\//.test(target)) return 'A05';
  if (from.startsWith(mcp) && /^(app|mobile)(\/|$)/.test(target)) return 'A06';

  if (owner(target) && owner(from) !== owner(target)) {
    if (specifier === '@binwhere/core' || (from.startsWith('app/') && specifier === '@binwhere/mcp')) return;
    return 'A07';
  }
}

function isServerModule(target: string): boolean {
  return isBuiltin(target) || /^(server-only|sharp|next\/(headers|server))$/.test(target)
    || /^packages\/mcp\//.test(target)
    || /^app\/src\/(app\/api|server|data\/generated)(\/|\.|$)/.test(target)
    || /^app\/src\/lib\/(ai|data-gov|geo|routing|server|mcp-server|nearby|points|telemetry|reporting|image-security|rate-limit|http-utils)(\/|\.|$)/.test(target);
}
