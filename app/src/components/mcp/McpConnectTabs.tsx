'use client';

import { useState } from 'react';

type ConnectTab = 'http' | 'claude' | 'stdio';
type ExampleId = 'bcrs' | 'ewaste' | 'postal';

const ENDPOINT_URL = 'https://binwhere.sg/api/mcp';

const CONNECT_SNIPPETS: Record<ConnectTab, { label: string; hint: string; code: string }> = {
  http: {
    label: 'Hosted HTTP',
    hint: 'Zero install. Paste into any Streamable HTTP MCP client (Cursor, Windsurf, custom agents).',
    code: `{
  "mcpServers": {
    "binwhere": {
      "url": "https://binwhere.sg/api/mcp"
    }
  }
}`,
  },
  claude: {
    label: 'Claude Code CLI',
    hint: 'Add BinWhere to Claude Code in one command.',
    code: `claude mcp add --transport http binwhere https://binwhere.sg/api/mcp`,
  },
  stdio: {
    label: 'Local Offline stdio',
    hint: 'Runs 100% offline from the Apache-2.0 repository against app/data/geo-snapshot.',
    code: `git clone https://github.com/ichoyb/binwhere-sg.git
cd binwhere-sg/packages/core && npm ci && cd ../../app && npm ci

# MCP client config:
{
  "mcpServers": {
    "binwhere": {
      "command": "/path/to/binwhere-sg/app/node_modules/.bin/tsx",
      "args": ["/path/to/binwhere-sg/packages/mcp/src/stdio.ts"]
    }
  }
}`,
  },
};

const EXAMPLES: Record<ExampleId, { label: string; tool: string; request: string; response: string }> = {
  bcrs: {
    label: 'Crushed 100PLUS Can',
    tool: 'get_sg_recycling_guidance',
    request: `{
  "item": "100PLUS 325ml aluminium can",
  "container_material": "metal",
  "volume_ml": 325,
  "condition": "crushed_or_damaged"
}`,
    response: `{
  "item": "Aluminium drink can",
  "resolution_status": "resolved",
  "channel": "blue_bin",
  "status": "recyclable",
  "bcrs_eligible": "no",
  "next_lookup_channel": "blue_bin",
  "note": "Crushed or barcode-damaged containers are rejected by BCRS reverse vending machines; place in a blue bin if clean.",
  "guide_url": "https://binwhere.sg/items/aluminium-drink-can"
}`,
  },
  ewaste: {
    label: 'Power Bank (ICT)',
    tool: 'get_sg_recycling_guidance',
    request: `{
  "item": "power bank"
}`,
    response: `{
  "item": "Power Bank",
  "resolution_status": "resolved",
  "channel": "ewaste",
  "status": "special_handling",
  "bcrs_eligible": "no",
  "next_lookup_channel": "ewaste",
  "item_kind": "ict_equipment",
  "note": "NEA classifies power banks as regulated ICT equipment, NOT portable batteries. Only drop them at ICT-capable e-waste bins.",
  "guide_url": "https://binwhere.sg/items/power-bank"
}`,
  },
  postal: {
    label: '6-Digit Postal Lookup',
    tool: 'find_recycling_points',
    request: `{
  "channel": "ewaste",
  "item_kind": "ict_equipment",
  "location": "560101",
  "limit": 2
}`,
    response: `{
  "channel": "ewaste",
  "resolved_location": "Singapore 560101",
  "location_precision": "postal",
  "search_radius_km": 1,
  "data_date": "2026-12-15",
  "count": 2,
  "points": [
    {
      "name": "ALBA E-waste Recycling Programme",
      "address": "ANG MO KIO AVE 4",
      "postal_code": "569897",
      "straight_line_km": 0.36,
      "accepts": "ICT equipment, Batteries, Lamps",
      "map_url": "https://binwhere.sg/map?layer=ewaste&ewaste=ict"
    }
  ]
}`,
  },
};

export function CopyEndpointButton() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ENDPOINT_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts; ignore silently.
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 border border-slate-700 transition-colors shrink-0"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export default function McpConnectTabs() {
  const [activeTab, setActiveTab] = useState<ConnectTab>('http');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [exampleId, setExampleId] = useState<ExampleId>('bcrs');

  const snippet = CONNECT_SNIPPETS[activeTab];
  const example = EXAMPLES[exampleId];

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div className="space-y-12">
      {/* Quick Connect */}
      <section aria-labelledby="connect-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="connect-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
            Quick Connect
          </h2>
          <div className="inline-flex rounded-md border border-gray-200 bg-gray-50 p-0.5 text-xs font-medium">
            {(Object.keys(CONNECT_SNIPPETS) as ConnectTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveTab(tab);
                  setCopiedSnippet(false);
                }}
                className={`px-3 py-1.5 rounded transition-colors ${
                  activeTab === tab
                    ? 'bg-white text-[#0F172A] font-semibold shadow-sm'
                    : 'text-gray-600 hover:text-[#0F172A]'
                }`}
              >
                {CONNECT_SNIPPETS[tab].label}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-2 text-sm text-gray-600">{snippet.hint}</p>

        <div className="mt-3 relative">
          <button
            type="button"
            onClick={copySnippet}
            className="absolute top-3 right-3 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 border border-slate-700 transition-colors"
          >
            {copiedSnippet ? 'Copied' : 'Copy'}
          </button>
          <pre className="rounded-lg bg-[#0F172A] text-slate-100 p-4 pr-20 text-xs overflow-x-auto leading-relaxed">
            <code>{snippet.code}</code>
          </pre>
        </div>
      </section>

      {/* Real Tool Examples */}
      <section aria-labelledby="examples-heading" className="pt-8 border-t border-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="examples-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
            Tool Call Examples
          </h2>
          <div className="inline-flex rounded-md border border-gray-200 bg-gray-50 p-0.5 text-xs font-medium">
            {(Object.keys(EXAMPLES) as ExampleId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setExampleId(id)}
                className={`px-3 py-1.5 rounded transition-colors ${
                  exampleId === id
                    ? 'bg-white text-[#0F172A] font-semibold shadow-sm'
                    : 'text-gray-600 hover:text-[#0F172A]'
                }`}
              >
                {EXAMPLES[id].label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-mono text-gray-500 mb-1.5">
              Input &middot; <span className="text-[#007A3D] font-semibold">{example.tool}</span>
            </p>
            <pre className="rounded-lg bg-[#0F172A] text-slate-100 p-4 text-xs overflow-x-auto leading-relaxed h-full">
              <code>{example.request}</code>
            </pre>
          </div>
          <div>
            <p className="text-xs font-mono text-gray-500 mb-1.5">Structured Output</p>
            <pre className="rounded-lg bg-[#0F172A] text-slate-100 p-4 text-xs overflow-x-auto leading-relaxed h-full">
              <code>{example.response}</code>
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
