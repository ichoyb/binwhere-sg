import type { Metadata } from 'next';
import Link from 'next/link';
import McpConnectTabs, { CopyEndpointButton } from '@/components/mcp/McpConnectTabs';
import { ArrowUpRightIcon } from '@/components/site/TrackedLinks';
import { PLANNING_AREA_STATS } from '@/lib/planning-area-stats';

const MCP_PAGE_URL = 'https://binwhere.sg/mcp';
const MCP_ENDPOINT_URL = 'https://binwhere.sg/api/mcp';
const PUBLIC_REPO_URL = 'https://github.com/ichoyb/binwhere-sg';

export const metadata: Metadata = {
  title: 'MCP Server — Singapore Recycling Tools',
  description:
    'Connect Claude, Cursor, and AI agents to Singapore NEA rules, S$0.10 BCRS checks, and 15,237 drop-off points via free hosted HTTP or stdio MCP.',
  openGraph: {
    title: 'BinWhere MCP Server — Singapore Recycling Tools for AI Agents',
    description:
      '2 read-only MCP tools for Singapore NEA rules, S$0.10 BCRS return points, ALBA e-waste ICT bins, and 15,237 locations. Free, no API key, Apache-2.0.',
    url: MCP_PAGE_URL,
    siteName: 'BinWhere',
    type: 'website',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'BinWhere MCP Server — Singapore Recycling for AI Agents',
    description:
      'Free read-only MCP endpoint + Apache-2.0 stdio package covering Singapore NEA rules, BCRS S$0.10 deposit checks, and 15,237 recycling points.',
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: MCP_PAGE_URL,
  },
};

const OPERATIONAL_PILLARS = [
  {
    index: '01',
    title: 'Rate Limits & Safety',
    body: '60 tool calls/min per IP (120/min handshake), 16 KB body cap, JSON-RPC batch arrays rejected, GET/DELETE return 405.',
  },
  {
    index: '02',
    title: 'Privacy by Default',
    body: 'Hosted /api/mcp never logs coordinates, postal codes, or item queries. Local stdio sends zero network requests to BinWhere.',
  },
  {
    index: '03',
    title: 'Deterministic & Zero-AI',
    body: 'Runs in-memory on 75 Singapore item guides, @binwhere/core BCRS/NEA policy rules, and 15,237 points — zero server LLM cost.',
  },
  {
    index: '04',
    title: 'Open Data Attribution',
    body: 'Recycling bins, e-waste, and reuse channels from NEA (data.gov.sg, Singapore Open Data Licence); BCRS from Return Right; textile from Cloop.',
  },
] as const;

export default function McpPage() {
  const totalPoints = PLANNING_AREA_STATS.islandSummary.totalPoints;
  const snapshotDate = PLANNING_AREA_STATS.snapshotGeneratedAt.slice(0, 10);

  // WebAPI extends Service (not CreativeWork), so keep only Service/WebAPI-valid schema.org fields.
  const apiSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebAPI',
    name: 'BinWhere Singapore Recycling MCP Server',
    description: metadata.description,
    url: MCP_PAGE_URL,
    documentation: MCP_PAGE_URL,
    termsOfService: 'https://www.apache.org/licenses/LICENSE-2.0',
    areaServed: {
      '@type': 'Country',
      name: 'Singapore',
    },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'SGD',
    },
    provider: {
      '@type': 'Organization',
      name: 'BinWhere',
      url: 'https://binwhere.sg',
    },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://binwhere.sg' },
      { '@type': 'ListItem', position: 2, name: 'MCP Server', item: MCP_PAGE_URL },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(apiSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <article className="bg-white">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
          {/* Header */}
          <header className="mb-8">
            <p className="text-xs font-mono uppercase tracking-widest text-[#007A3D] font-semibold">
              Model Context Protocol &middot; v0.1.0 &middot; Apache-2.0
            </p>
            <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight">
              BinWhere MCP Server
            </h1>
            <p className="mt-2 text-base text-gray-500">
              Official Singapore NEA recycling rules, S$0.10 BCRS eligibility, and {totalPoints.toLocaleString()} drop-off points for AI agents.
            </p>
          </header>

          {/* Hero Endpoint Card */}
          <section
            aria-label="MCP endpoint summary"
            className="mb-12 rounded-lg bg-[#0F172A] text-white p-6 sm:p-7"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-mono uppercase tracking-widest text-[#4ADE80]">
                  Hosted Read-Only Endpoint
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-3 rounded-md bg-slate-900/90 border border-slate-700/80 px-3.5 py-2.5">
                  <code className="text-sm sm:text-base font-mono text-white truncate">
                    {MCP_ENDPOINT_URL}
                  </code>
                  <CopyEndpointButton />
                </div>
                <p className="mt-3 text-xs font-mono text-slate-400">
                  Streamable HTTP &middot; JSON-RPC 2.0 &middot; Stateless &middot; No Auth
                </p>
              </div>

              <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-700/80 pt-4 lg:pt-0 lg:pl-7 space-y-2.5 text-sm">
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400">Tools</span>
                  <span className="font-mono font-bold text-white tabular-nums">2 read-only</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400">Singapore Points</span>
                  <span className="font-mono font-bold text-[#4ADE80] tabular-nums">
                    {totalPoints.toLocaleString()} &middot; {snapshotDate}
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400">Cost / API Key</span>
                  <span className="font-mono font-semibold text-white">Free &middot; None</span>
                </div>
                <div className="pt-2 flex flex-wrap gap-5 text-xs font-semibold">
                  <a
                    href={`${PUBLIC_REPO_URL}/tree/master/packages/mcp`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-white hover:text-[#4ADE80] transition-colors"
                  >
                    GitHub (packages/mcp)
                    <ArrowUpRightIcon size={13} />
                  </a>
                  <Link
                    href="/benchmark"
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
                  >
                    AI Benchmark
                    <ArrowUpRightIcon size={13} />
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Connect Tabs & Tool Examples */}
          <McpConnectTabs />

          {/* 2 Tools Reference */}
          <section aria-labelledby="tools-heading" className="mt-14 pt-8 border-t border-gray-200">
            <h2 id="tools-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
              Exposed Tools
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Recommended workflow: call <code className="font-mono text-xs text-[#0F172A]">get_sg_recycling_guidance</code> first, then pass <code className="font-mono text-xs text-[#0F172A]">next_lookup_channel</code> (and <code className="font-mono text-xs text-[#0F172A]">item_kind</code> if present) to <code className="font-mono text-xs text-[#0F172A]">find_recycling_points</code>.
            </p>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-lg border border-gray-200 p-5">
                <p className="font-mono text-sm font-bold text-[#007A3D]">
                  get_sg_recycling_guidance
                </p>
                <p className="mt-1.5 text-sm text-gray-600">
                  Deterministic Singapore NEA recycling rules, preparation steps, and S$0.10 BCRS beverage deposit checks.
                </p>
                <dl className="mt-4 space-y-2 text-xs border-t border-gray-100 pt-3">
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">item <span className="text-gray-400 font-normal">(required)</span></dt>
                    <dd className="text-gray-600">Household item name or short description.</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">container_material <span className="text-gray-400 font-normal">(optional)</span></dt>
                    <dd className="text-gray-600">plastic | metal | glass | carton | other</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">volume_ml <span className="text-gray-400 font-normal">(optional)</span></dt>
                    <dd className="text-gray-600">Container volume in ml for BCRS 150 ml–3 L rules.</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">condition <span className="text-gray-400 font-normal">(optional)</span></dt>
                    <dd className="text-gray-600">clean | dirty | crushed_or_damaged</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">deposit_mark <span className="text-gray-400 font-normal">(optional)</span></dt>
                    <dd className="text-gray-600">yes | no | unknown (defaults to unknown).</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-lg border border-gray-200 p-5">
                <p className="font-mono text-sm font-bold text-[#007A3D]">
                  find_recycling_points
                </p>
                <p className="mt-1.5 text-sm text-gray-600">
                  Searches {totalPoints.toLocaleString()} Singapore drop-off locations using a 1 km &rarr; 5 km radius ladder with nearest-point fallback.
                </p>
                <dl className="mt-4 space-y-2 text-xs border-t border-gray-100 pt-3">
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">channel <span className="text-gray-400 font-normal">(required)</span></dt>
                    <dd className="text-gray-600">blue_bin | return_point | ewaste | ewaste_battery | lighting | textile | donation</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">location <span className="text-gray-400 font-normal">(or lat/lng)</span></dt>
                    <dd className="text-gray-600">6-digit Singapore postal code or one of 32 URA planning areas (EN/ZH/MS/TA).</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">item_kind <span className="text-gray-400 font-normal">(optional)</span></dt>
                    <dd className="text-gray-600">Filters e-waste (e.g. ict_equipment) or donation streams (e.g. books, furniture).</dd>
                  </div>
                  <div>
                    <dt className="font-mono font-semibold text-[#0F172A]">limit <span className="text-gray-400 font-normal">(optional, 1–10)</span></dt>
                    <dd className="text-gray-600">Max points returned (default 5), sorted by straight_line_km.</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          {/* Limits, Privacy & Attribution */}
          <section aria-labelledby="ops-heading" className="mt-14 pt-8 border-t border-gray-200">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="ops-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
                Boundaries, Privacy &amp; Data
              </h2>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <Link href="/privacy" className="text-[#007A3D] hover:underline">
                  Privacy Policy
                </Link>
                <Link href="/data-license" className="text-[#007A3D] hover:underline">
                  Data Licences
                </Link>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
              {OPERATIONAL_PILLARS.map((pillar) => (
                <div key={pillar.index} className="border-t border-gray-200 pt-3">
                  <p className="text-sm font-bold text-[#0F172A]">
                    <span className="font-mono text-xs text-[#007A3D] mr-2">{pillar.index}</span>
                    {pillar.title}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">{pillar.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Minimal Bottom CTA */}
          <div className="mt-12 pt-6 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm font-semibold text-[#0F172A]">
              Explore the benchmark behind BinWhere&apos;s recycling rules.
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/benchmark"
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-md bg-[#007A3D] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors"
              >
                AI Benchmark
              </Link>
              <Link
                href="/map"
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-md border border-gray-300 bg-white text-[#0F172A] text-sm font-semibold hover:border-gray-900 transition-colors"
              >
                3D Map
              </Link>
            </div>
          </div>
        </div>
      </article>
    </>
  );
}
