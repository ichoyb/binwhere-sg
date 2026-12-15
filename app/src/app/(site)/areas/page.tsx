import type { Metadata } from 'next';
import Link from 'next/link';
import { PLANNING_AREA_STATS } from '@/lib/planning-area-stats';

const { islandSummary, areas } = PLANNING_AREA_STATS;

export const metadata: Metadata = {
  title: 'Singapore Recycling by Town — 32 Areas',
  description: `Compare ${islandSummary.totalPoints.toLocaleString('en-SG')} Blue Bins, S$0.10 BCRS Return Points, ICT E-Waste, Textile & Donation spots across all 32 URA planning areas in Singapore.`,
  openGraph: {
    title: 'Singapore Recycling Directory by Planning Area (32 Towns) — BinWhere',
    description: `Browse ${islandSummary.totalPoints.toLocaleString('en-SG')} recycling drop-off points across Singapore’s 32 major planning areas.`,
    url: 'https://binwhere.sg/areas',
    siteName: 'BinWhere',
    type: 'website',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'Singapore Recycling by Town — 32 Areas',
    description: `Compare ${islandSummary.totalPoints.toLocaleString('en-SG')} recycling drop-off points across Singapore’s 32 URA planning areas.`,
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: 'https://binwhere.sg/areas',
  },
};

export default function AreasIndexPage() {
  const regions = Array.from(new Set(areas.map((a) => a.region))).sort();

  return (
    <div className="max-w-[960px] mx-auto px-6 py-12">
      <header className="mb-10">
        <p className="text-sm font-medium text-[#00A651] tracking-wide uppercase mb-2">
          32 URA Planning Areas
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
          Recycling &amp; BCRS Points by Town in Singapore
        </h1>
        <p className="mt-3 text-base text-gray-600 max-w-2xl leading-relaxed">
          Exact point-in-polygon counts across Singapore’s 32 major residential planning areas
          (URA Master Plan 2025 boundaries), covering{' '}
          <strong>{islandSummary.totalPoints.toLocaleString('en-SG')}</strong> island-wide points.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/map"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors"
          >
            Open Interactive 3D Map →
          </Link>
          <Link
            href="/reports/singapore-recycling-access-2026"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#E8F8EF] border border-[#00A651]/30 text-[#065F46] text-sm font-semibold hover:bg-[#007A3D] hover:text-white transition-colors"
          >
            Read 2026 Accessibility Report →
          </Link>
        </div>
      </header>

      {/* Islandwide Summary Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-10">
        {[
          { label: 'Blue Bins', value: islandSummary.blueBins, color: '#0077B6' },
          { label: 'BCRS Return Points', value: islandSummary.returnPoints, sub: `${islandSummary.returnPoints24hPct}% 24h`, color: '#00A651' },
          { label: 'E-Waste Points', value: islandSummary.ewaste, sub: `${islandSummary.ewasteIct} accept ICT`, color: '#D97706' },
          { label: 'Textile Bins', value: islandSummary.textile, color: '#7C3AED' },
          { label: 'Donation Points', value: islandSummary.donation, color: '#BE185D' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-2xl border border-gray-200 p-4">
            <p className="text-2xl font-bold tabular-nums" style={{ color: stat.color }}>
              {stat.value.toLocaleString('en-SG')}
            </p>
            <p className="text-xs font-semibold text-gray-800 mt-0.5">{stat.label}</p>
            {stat.sub && <p className="text-xs text-gray-500 mt-0.5">{stat.sub}</p>}
          </div>
        ))}
      </section>

      {/* Grouped by URA Region */}
      <div className="space-y-10">
        {regions.map((region) => {
          const regionAreas = areas.filter((a) => a.region === region);
          return (
            <section key={region}>
              <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center justify-between">
                <span>{region}</span>
                <span className="text-xs font-medium text-gray-500">{regionAreas.length} towns</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {regionAreas.map((area) => (
                  <Link
                    key={area.code}
                    href={`/areas/${area.slug}`}
                    className="group bg-white rounded-2xl border border-gray-200 p-5 hover:border-[#00A651]/50 hover:shadow-md transition-all"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-lg font-bold text-gray-900 group-hover:text-[#007A3D] transition-colors">
                          {area.name}
                        </h3>
                        <p className="text-xs text-gray-500">
                          {area.zhName} · {area.areaKm2} km² · Rank #{area.ranks.returnPoints} in BCRS
                        </p>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#E8F8EF] text-[#065F46] shrink-0">
                        {area.counts.total.toLocaleString('en-SG')} pts
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center bg-[#F5F7FA] rounded-xl p-2.5 text-xs">
                      <div>
                        <p className="font-bold text-[#0077B6] tabular-nums">{area.counts.blueBins}</p>
                        <p className="text-[11px] text-gray-500">Blue</p>
                      </div>
                      <div>
                        <p className="font-bold text-[#007A3D] tabular-nums">{area.counts.returnPoints}</p>
                        <p className="text-[11px] text-gray-500">BCRS</p>
                      </div>
                      <div>
                        <p className="font-bold text-amber-700 tabular-nums">{area.counts.ewaste}</p>
                        <p className="text-[11px] text-gray-500">E-Waste</p>
                      </div>
                      <div>
                        <p className="font-bold text-purple-700 tabular-nums">{area.counts.textile}</p>
                        <p className="text-[11px] text-gray-500">Textile</p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-gray-600">
                      <span>Median BCRS: <strong>{area.proximity.medianBcrsM} m</strong> ({area.rates.returnPoints24hPct}% 24h)</span>
                      <span className="text-[#007A3D] font-semibold">View Town →</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
