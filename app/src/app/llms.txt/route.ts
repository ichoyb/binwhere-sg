import { NextResponse } from 'next/server';
import { articles } from '@/data/media';
import { SEO_ITEMS } from '@/data/seo-items';
import { PLANNING_AREA_STATS } from '@/lib/planning-area-stats';

export const dynamic = 'force-static';

const BASE = 'https://binwhere.sg';

export function buildLlmsTxt(): string {
  const s = PLANNING_AREA_STATS.islandSummary;
  const articleLines = articles.map(
    (a) => `- [${a.title}](${BASE}/blog/${a.slug}): ${a.seoDescription ?? a.description}`,
  );
  const sampleItems = SEO_ITEMS.slice(0, 12).map(
    (i) => `- [${i.name}](${BASE}/items/${i.slug}): ${i.result.reason}`,
  );

  return [
    '# BinWhere',
    '',
    '> Singapore AI recycling guide, 3D recycling point map, open Singapore recycling benchmark, and MCP server.',
    '',
    `BinWhere maps ${s.totalPoints.toLocaleString('en-SG')} recycling and reuse drop-off points across Singapore (${s.blueBins.toLocaleString('en-SG')} Blue Bins, ${s.returnPoints.toLocaleString('en-SG')} BCRS S$0.10 Return Points, ${s.ewaste.toLocaleString('en-SG')} E-Waste points, ${s.textile.toLocaleString('en-SG')} Textile bins, and ${s.donation.toLocaleString('en-SG')} Donation points) across ${PLANNING_AREA_STATS.areas.length} URA planning areas. Independent, non-commercial, Apache-2.0 open-source web & iOS app.`,
    '',
    '## Core Pages',
    '',
    `- [BinWhere AI Web App](${BASE}/): Snap a photo or describe an item to get Singapore NEA & BCRS disposal guidance.`,
    `- [Singapore 3D Recycling Map](${BASE}/map): Interactive 3D map of ${s.totalPoints.toLocaleString('en-SG')} drop-off points with walking routes.`,
    `- [Items Recycling Directory](${BASE}/items): ${SEO_ITEMS.length} item-by-item Singapore recycling guides.`,
    `- [Planning Areas Directory](${BASE}/areas): Recycling & BCRS coverage across all ${PLANNING_AREA_STATS.areas.length} Singapore planning areas.`,
    `- [2026 Singapore Recycling Access Report](${BASE}/reports/singapore-recycling-access-2026): Walking-distance analysis of Blue Bins, BCRS RVMs, E-Waste, Textile, and Donation access across Singapore.`,
    `- [SG-RecycleBench-v1 Benchmark](${BASE}/benchmark): Open evaluation of multimodal LLMs on Singapore NEA and BCRS recycling rules.`,
    `- [BinWhere MCP Server](${BASE}/mcp): Hosted MCP endpoint (${BASE}/api/mcp) and @binwhere/mcp stdio package for AI agents.`,
    `- [iPhone App on App Store (Singapore)](https://apps.apple.com/sg/app/binwhere/id6816734145): Native iOS app with offline 3D basemap and walking routes.`,
    '',
    '## Guides & Blog',
    '',
    ...articleLines,
    '',
    '## Example Item Guides',
    '',
    ...sampleItems,
    '',
    '## APIs, Open Source & Legal',
    '',
    `- Hosted MCP endpoint: ${BASE}/api/mcp (Streamable HTTP JSON-RPC; read-only tools for Singapore recycling guidance, nearby points, and walking routes)`,
    `- Open-source repository: https://github.com/ichoyb/binwhere-sg (Apache-2.0)`,
    `- [Data Licences & Sources](${BASE}/data-license): NEA / data.gov.sg (Singapore Open Data Licence), Return Right, Cloop, and OpenStreetMap (ODbL).`,
    `- [Privacy Policy](${BASE}/privacy): No accounts, no ads, zero third-party analytics in the iOS app.`,
    `- [Sitemap](${BASE}/sitemap.xml)`,
    '',
  ].join('\n');
}

export function GET() {
  return new NextResponse(buildLlmsTxt(), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
