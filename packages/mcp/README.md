# BinWhere MCP Server (`@binwhere/mcp`)

Give AI agents official **Singapore recycling rules** (NEA + S$0.10 BCRS Beverage Container Return Scheme) and **15,000+ Singapore drop-off locations** (blue bins, Return Right RVMs, ALBA e-waste bins, Cloop textile bins, and donation channels) via the Model Context Protocol (MCP).

## Two Tools

1. **`get_sg_recycling_guidance`** — Deterministic Singapore recycling rules, preparation steps, and BCRS deposit eligibility for an item (`item`, plus optional `container_material`, `volume_ml`, `condition`, `deposit_mark`). Returns `next_lookup_channel` when a physical drop-off point is needed.
2. **`find_recycling_points`** — Searches 15,000+ Singapore drop-off points by `channel` and either a **6-digit Singapore postal code**, one of **32 URA planning areas** (English/Chinese/Malay/Tamil), or user-provided `lat`/`lng`. Follows the BinWhere app's `1 km → 5 km` radius ladder with nearest-point fallback.

## Quick Start

### Option 1: Hosted Read-Only MCP Endpoint (Zero Install)

Connect any Streamable HTTP MCP client directly to:

```text
https://binwhere.sg/api/mcp
```

Example MCP client config:

```json
{
  "mcpServers": {
    "binwhere": {
      "url": "https://binwhere.sg/api/mcp"
    }
  }
}
```

### Option 2: Local Offline `stdio` Mode (From This Repository)

Install the locked dependencies from the repository root with Node 24. The Web app is optional.

```sh
npm ci --prefix packages/core
npm ci --prefix packages/mcp
npm run test:unit --prefix packages/mcp
```

Run `npm start --silent` in `packages/mcp` or configure the client as shown below. Only JSON-RPC frames go to stdout.

```json
{
  "mcpServers": {
    "binwhere": {
      "command": "npm",
      "args": ["--prefix", "/path/to/binwhere/packages/mcp", "--silent", "start"]
    }
  }
}
```

The server reads local points from `BINWHERE_DATA_DIR`, the prepared Web data, or the bundled compressed snapshot in `app/data/geo-snapshot`. No request goes to BinWhere. The standalone server falls back to Core categories if the curated `data/guides.json` file is missing.

After editing the Web item guides, run `npm run mcp:guides:update` in `app` and include the regenerated JSON with the source change. Web unit tests check the projection and compare both MCP transports.

## Privacy

- **Local `stdio` mode**: BinWhere receives no requests and no location data (your AI client/model provider still processes your conversation under its own privacy policy).
- **Hosted `https://binwhere.sg/api/mcp`**: Stateless, read-only, no authentication. Your IP address is used in memory for rate limiting; BinWhere logs only anonymous request metadata (hashed client ID, RPC method/tool name, HTTP status, latency) and **never logs coordinates, postal codes, or item queries**. See [binwhere.sg/privacy](https://binwhere.sg/privacy).

## Data Attribution

- Recycling bins, e-waste collection points, and reuse channels: National Environment Agency (NEA) via `data.gov.sg` under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence).
- BCRS return points: Beverage Container Return Scheme (`recycle.gov.sg` / Return Right).
- Textile bins: Cloop (`recycle.gov.sg`).
- Full licence details: [binwhere.sg/data-license](https://binwhere.sg/data-license).
