import { createMcpHandler, MCP_GUIDES, readMcpSnapshot } from '@binwhere/mcp';
import { readPointLayer, readPointManifest } from './data-gov/snapshot';

let cachedHandler: ReturnType<typeof createMcpHandler> | undefined;

export function getMcpHandler() {
  if (!cachedHandler) {
    const manifest = JSON.parse(readPointManifest().toString('utf8'));
    cachedHandler = createMcpHandler({
      ...readMcpSnapshot(manifest, readPointLayer, 'verified'),
      guides: MCP_GUIDES,
      serverVersion: '0.1.0',
    });
  }
  return cachedHandler;
}
