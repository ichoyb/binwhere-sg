import type { Metadata } from 'next';
import Link from 'next/link';
import { PLANNING_AREA_STATS } from '@/lib/planning-area-stats';
import AccessibilityLeaderboard from '@/components/reports/AccessibilityLeaderboard';
import {
  AppleIcon,
  ArrowUpRightIcon,
  CameraIcon,
  TrackedAppStoreLink,
} from '@/components/site/TrackedLinks';

const { islandSummary, areas } = PLANNING_AREA_STATS;

export const metadata: Metadata = {
  title: '2026 Singapore Recycling & BCRS Access Report',
  description: `Open-data audit of ${islandSummary.totalPoints.toLocaleString('en-SG')} recycling points across 32 Singapore planning areas: 24h BCRS gaps, Power Bank e-waste distance & textile bin hotspots.`,
  openGraph: {
    title: '2026 Singapore Recycling & BCRS Accessibility Report — BinWhere',
    description: `Audit of ${islandSummary.totalPoints.toLocaleString('en-SG')} recycling points across 32 Singapore planning areas: 24h BCRS gaps, Power Bank e-waste mismatch & town rankings.`,
    url: 'https://binwhere.sg/reports/singapore-recycling-access-2026',
    siteName: 'BinWhere',
    type: 'article',
    publishedTime: '2026-12-14',
    modifiedTime: '2026-12-18',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: '2026 Singapore Recycling & BCRS Access Report',
    description: `How close is a S$0.10 BCRS return machine or Power Bank e-waste bin in your town? Full 32-area audit.`,
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: 'https://binwhere.sg/reports/singapore-recycling-access-2026',
  },
};

export default function RecyclingAccessReport2026Page() {
  const top24h = [...areas]
    .filter((a) => a.counts.returnPoints >= 10)
    .sort((a, b) => b.rates.returnPoints24hPct - a.rates.returnPoints24hPct)
    .slice(0, 4);
  const bottom24h = [...areas]
    .filter((a) => a.counts.returnPoints >= 10)
    .sort((a, b) => a.rates.returnPoints24hPct - b.rates.returnPoints24hPct)
    .slice(0, 4);
  const biggestIctGap = [...areas]
    .sort(
      (a, b) =>
        (b.proximity.medianEwasteIctM - b.proximity.medianEwasteM) -
        (a.proximity.medianEwasteIctM - a.proximity.medianEwasteM),
    )
    .slice(0, 5);
  const zeroBlueAreas = areas.filter((a) => a.counts.blueBins === 0);
  const topTextile = [...areas].sort((a, b) => b.counts.textile - a.counts.textile);
  const textileLeader = topTextile[0];
  const textileLeaderPct = ((textileLeader.counts.textile / islandSummary.textile) * 100).toFixed(1);
  const textileRunnersUp = topTextile.slice(1, 4);

  const reportSchema = {
    '@context': 'https://schema.org',
    '@type': ['Report', 'Article'],
    name: '2026 Singapore 32-Planning-Area Recycling & BCRS Accessibility Report',
    headline: '2026 Singapore 32-Planning-Area Recycling & BCRS Accessibility Report',
    description: metadata.description,
    image: 'https://binwhere.sg/icons/icon-512.png',
    datePublished: '2026-12-14',
    dateModified: '2026-12-18',
    url: 'https://binwhere.sg/reports/singapore-recycling-access-2026',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': 'https://binwhere.sg/reports/singapore-recycling-access-2026',
    },
    author: {
      '@type': 'Organization',
      name: 'BinWhere',
      url: 'https://binwhere.sg',
    },
    publisher: {
      '@type': 'Organization',
      name: 'BinWhere',
      url: 'https://binwhere.sg',
      logo: {
        '@type': 'ImageObject',
        url: 'https://binwhere.sg/icons/icon-512.png',
        width: 512,
        height: 512,
      },
    },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://binwhere.sg' },
      { '@type': 'ListItem', position: 2, name: '32 Planning Areas', item: 'https://binwhere.sg/areas' },
      { '@type': 'ListItem', position: 3, name: '2026 Accessibility Report', item: 'https://binwhere.sg/reports/singapore-recycling-access-2026' },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(reportSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <article className="max-w-[920px] mx-auto px-6 py-12">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-[#00A651]">Home</Link>
          <span>/</span>
          <Link href="/areas" className="hover:text-[#00A651]">32 Planning Areas</Link>
          <span>/</span>
          <span className="text-gray-800 font-medium">2026 Accessibility Report</span>
        </nav>

        {/* Hero */}
        <header className="mb-10">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#E8F8EF] text-[#065F46]">
              Civic Tech Open-Data Audit
            </span>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-gray-100 text-gray-700">
              December 2026 · {islandSummary.totalPoints.toLocaleString('en-SG')} Points · 32 URA Towns
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-gray-900 tracking-tight leading-[1.12]">
            2026 Singapore Recycling &amp; BCRS Accessibility Report
          </h1>
          <p className="mt-4 text-lg text-gray-600 leading-relaxed max-w-3xl">
            Eight months after Singapore launched the S$0.10 Beverage Container Return Scheme (BCRS),
            we audited all <strong>{islandSummary.totalPoints.toLocaleString('en-SG')}</strong> mapped
            recycling points across 32 URA planning areas — uncovering sharp town-by-town gaps in
            24-hour BCRS access, regulated ICT power-bank bins, and textile drop-offs.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/map"
              className="inline-flex items-center justify-center min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors"
            >
              Explore All {islandSummary.totalPoints.toLocaleString('en-SG')} Points on 3D Map →
            </Link>
            <a
              href="#league-table"
              className="inline-flex items-center justify-center min-h-[46px] px-5 py-2.5 rounded-xl bg-white border border-gray-200 text-gray-900 text-sm font-semibold hover:border-[#00A651] transition-colors"
            >
              Jump to 32-Town League Table ↓
            </a>
          </div>
        </header>

        {/* Executive KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-500 uppercase">Median BCRS Distance</p>
            <p className="text-3xl font-bold text-[#007A3D] mt-1 tabular-nums">{islandSummary.medianBcrsM} m</p>
            <p className="text-xs text-gray-600 mt-1.5">
              {islandSummary.bcrsWithin400mPct}% of public estate anchors are within 400 m
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-500 uppercase">24-Hour BCRS Share</p>
            <p className="text-3xl font-bold text-[#0077B6] mt-1 tabular-nums">{islandSummary.returnPoints24hPct}%</p>
            <p className="text-xs text-gray-600 mt-1.5">
              {islandSummary.returnPoints24h} of {islandSummary.returnPoints.toLocaleString('en-SG')} machines run 24/7
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-500 uppercase">ICT / Power Bank Share</p>
            <p className="text-3xl font-bold text-amber-700 mt-1 tabular-nums">{islandSummary.ewasteIctPct}%</p>
            <p className="text-xs text-gray-600 mt-1.5">
              Only {islandSummary.ewasteIct} of {islandSummary.ewaste} e-waste bins take ICT devices
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
            <p className="text-xs font-semibold text-gray-500 uppercase">Textile Concentration</p>
            <p className="text-3xl font-bold text-purple-700 mt-1 tabular-nums">{textileLeaderPct}%</p>
            <p className="text-xs text-gray-600 mt-1.5">
              {textileLeader.name} alone has {textileLeader.counts.textile} of {islandSummary.textile} bins; Bishan has 0
            </p>
          </div>
        </section>

        {/* 4 Key Findings */}
        <div className="space-y-8 mb-12">
          {/* Finding 1 */}
          <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-wider text-[#007A3D] mb-1">Finding 01</p>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">
              BCRS Reach Is Strong by Day — But 24-Hour Access Splits Heartland vs Central Towns
            </h2>
            <p className="text-base text-gray-700 leading-relaxed mb-5">
              Across <strong>{islandSummary.estateAnchorCount.toLocaleString('en-SG')}</strong> public
              Blue Bin estate anchors, Singapore’s {islandSummary.returnPoints.toLocaleString('en-SG')} BCRS Return Points achieve a remarkably tight
              median straight-line proximity of <strong>{islandSummary.medianBcrsM} m</strong>.
              Yet once shopping malls and supermarkets close after 10 pm, availability depends on whether
              your town’s machines sit at HDB void decks/24h spots or indoors.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#E8F8EF]/70 border border-[#00A651]/20 p-4">
                <h3 className="text-xs font-bold uppercase text-[#065F46] mb-2.5">
                  Highest 24h BCRS Share (≥10 machines)
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {top24h.map((a) => (
                    <li key={a.code} className="flex items-center justify-between">
                      <Link href={`/areas/${a.slug}`} className="font-semibold text-gray-900 hover:underline">
                        {a.name}
                      </Link>
                      <span className="font-mono text-[#065F46] font-bold">
                        {a.rates.returnPoints24hPct}% ({a.counts.returnPoints24h}/{a.counts.returnPoints})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <h3 className="text-xs font-bold uppercase text-slate-600 mb-2.5">
                  Lowest 24h BCRS Share (≥10 machines)
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {bottom24h.map((a) => (
                    <li key={a.code} className="flex items-center justify-between">
                      <Link href={`/areas/${a.slug}`} className="font-semibold text-gray-900 hover:underline">
                        {a.name}
                      </Link>
                      <span className="font-mono text-slate-700 font-bold">
                        {a.rates.returnPoints24hPct}% ({a.counts.returnPoints24h}/{a.counts.returnPoints})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Finding 2 */}
          <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">Finding 02</p>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">
              The “Power Bank Trap”: Half of E-Waste Bins Don’t Accept ICT Devices
            </h2>
            <p className="text-base text-gray-700 leading-relaxed mb-4">
              Many residents assume any NEA e-waste bin takes old power banks, phones, or routers.
              In reality, NEA regulates power banks as <strong>ICT equipment</strong> — and only{' '}
              <strong>{islandSummary.ewasteIct} of {islandSummary.ewaste}</strong> permanent e-waste
              points ({islandSummary.ewasteIctPct}%) accept ICT items. Island-wide, median distance jumps
              from <strong>{islandSummary.medianEwasteM} m</strong> (any e-waste bin) to{' '}
              <strong>{islandSummary.medianEwasteIctM} m</strong> (ICT-capable bin).
            </p>
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4">
              <h3 className="text-xs font-bold uppercase text-amber-900 mb-2.5">
                Biggest Distance Penalty (Any E-Waste → ICT / Power Bank Bin)
              </h3>
              <ul className="space-y-1.5 text-sm">
                {biggestIctGap.map((a) => {
                  const diff = a.proximity.medianEwasteIctM - a.proximity.medianEwasteM;
                  return (
                    <li key={a.code} className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/areas/${a.slug}`} className="font-semibold text-gray-900 hover:underline">
                        {a.name}
                      </Link>
                      <span className="font-mono text-xs sm:text-sm text-amber-900">
                        {a.proximity.medianEwasteM} m → <strong>{a.proximity.medianEwasteIctM} m</strong>{' '}
                        <span className="font-bold text-amber-700">(+{diff} m)</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="mt-4 text-sm text-gray-600">
              Need to drop off a power bank? Use our{' '}
              <Link href="/map?layer=ewaste&ewaste=ict" className="text-[#007A3D] font-semibold underline">
                pre-filtered ICT E-Waste 3D Map
              </Link>{' '}
              or read the{' '}
              <Link href="/items/power-bank" className="text-[#007A3D] font-semibold underline">
                Power Bank Singapore Disposal Guide
              </Link>.
            </p>
          </section>

          {/* Finding 3 */}
          <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-wider text-purple-700 mb-1">Finding 03</p>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">
              Textile Bins Are Heavily Clustered: {textileLeader.counts.textile} in {textileLeader.name} vs 0 in Bishan
            </h2>
            <p className="text-base text-gray-700 leading-relaxed">
              Unlike Blue Bins or BCRS machines, textile recycling bins (Cloop / recycle.gov.sg,{' '}
              <strong>{islandSummary.textile}</strong> bins island-wide) show extreme geographic skew.{' '}
              <Link href={`/areas/${textileLeader.slug}`} className="text-[#007A3D] font-semibold underline">{textileLeader.name}</Link>{' '}
              holds <strong>{textileLeader.counts.textile}</strong> textile bins ({textileLeaderPct}% of the nation’s supply) —
              followed by{' '}
              {textileRunnersUp.map((a, idx) => (
                <span key={a.code}>
                  {idx > 0 && (idx === textileRunnersUp.length - 1 ? ', and ' : ', ')}
                  <Link href={`/areas/${a.slug}`} className="text-[#007A3D] font-semibold underline">{a.name}</Link> ({a.counts.textile})
                </span>
              ))}.
              Meanwhile, mature residential hub{' '}
              <Link href="/areas/bishan" className="text-[#007A3D] font-semibold underline">Bishan</Link>{' '}
              and new estate{' '}
              <Link href="/areas/tengah" className="text-[#007A3D] font-semibold underline">Tengah</Link>{' '}
              currently record <strong>0</strong> bins inside their boundaries.
            </p>
          </section>

          {/* Finding 4 */}
          <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0077B6] mb-1">Finding 04</p>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">
              Why 3 Planning Areas Show “Zero Public Blue Bins” on data.gov.sg
            </h2>
            <p className="text-base text-gray-700 leading-relaxed">
              In NEA’s public Blue Bins dataset (<code>12,578</code> points),{' '}
              {zeroBlueAreas.map((a, idx) => (
                <span key={a.code}>
                  {idx > 0 && (idx === zeroBlueAreas.length - 1 ? ', and ' : ', ')}
                  <Link href={`/areas/${a.slug}`} className="text-[#0077B6] font-semibold underline">
                    {a.name}
                  </Link>
                </span>
              ))}{' '}
              contain <strong>0</strong> mapped public blue bins (and{' '}
              <Link href="/areas/tanglin" className="text-[#0077B6] font-semibold underline">Tanglin</Link>{' '}
              has just 3). This does <em>not</em> mean residents have no recycling access: private condominiums
              in Newton, River Valley, and Tanglin contract private waste collectors whose bins are not
              published in NEA’s public open-data feed, while Tengah reflects rapid BTO development outpacing
              the 2024 upstream Blue Bin snapshot.
            </p>
          </section>
        </div>

        {/* Interactive Town Checker + 32-Area League Table */}
        <div id="league-table" className="mb-12 scroll-mt-20">
          <AccessibilityLeaderboard areas={areas} summary={islandSummary} />
        </div>

        {/* Methodology & Caveats */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-7 mb-10 space-y-4">
          <h2 className="text-xl font-bold text-gray-900">Methodology, Reproducibility &amp; Caveats</h2>
          <ul className="list-disc pl-5 space-y-2 text-sm text-gray-700 leading-relaxed">
            <li>
              <strong>Spatial boundaries:</strong> Point-in-polygon assignment uses URA Master Plan 2025
              Planning Area Boundaries (No Sea), <code>data.gov.sg</code> dataset{' '}
              <code>{PLANNING_AREA_STATS.uraBoundaryDatasetId}</code> ({PLANNING_AREA_STATS.uraBoundaryLicence}),
              filtered to the 32 residential planning areas with ≥10,000 residents. Points falling in
              non-residential areas (e.g. Changi, Downtown Core, Marina South, Tuas) are included in
              island-wide totals and cross-border nearest-point calculations.
            </li>
            <li>
              <strong>Proximity measurement:</strong> Distance benchmarks in this report measure{' '}
              <strong>geodesic (straight-line) nearest-point distance</strong> from all{' '}
              {islandSummary.estateAnchorCount.toLocaleString('en-SG')} public Blue Bin estate anchors
              (or a uniform 200 m land grid for Newton, River Valley, Tanglin, and Tengah). Real walking
              routes around expressways, canals, and MRT viaducts are typically 1.2×–1.5× longer; use{' '}
              <Link href="/map" className="text-[#007A3D] font-semibold underline">BinWhere’s 3D Map</Link>{' '}
              for point-to-point OSRM pedestrian routing.
            </li>
            <li>
              <strong>Data hygiene &amp; exclusions:</strong> 43 single-day NEA e-waste collection drives
              are excluded so static listings never send residents to closed pop-ups. BCRS Return Points
              capture static location and opening hours only (live machine uptime is excluded). Textile
              locations reflect the verified Cloop / recycle.gov.sg snapshot.
            </li>
            <li>
              <strong>Snapshot provenance:</strong> Data version{' '}
              <code className="break-all text-xs bg-gray-100 px-1.5 py-0.5 rounded">
                {PLANNING_AREA_STATS.generatedFromDataVersion.slice(0, 16)}…
              </code>{' '}
              (generated {PLANNING_AREA_STATS.snapshotGeneratedAt.slice(0, 10)}). Full source licences
              and open build methods are published on{' '}
              <Link href="/data-license" className="text-[#0077B6] underline">
                /data-license
              </Link>.
            </li>
          </ul>
        </section>

        {/* Bottom CTA */}
        <div className="rounded-2xl border border-[#00A651]/25 bg-white p-6 sm:p-8 text-center shadow-sm">
          <p className="text-lg font-bold text-[#0F172A] mb-1.5">
            Built by BinWhere — Open Civic Tech for Singapore Recycling
          </p>
          <p className="text-sm text-gray-600 mb-6">
            Explore all {islandSummary.totalPoints.toLocaleString('en-SG')} points on Web, snap an item with AI, or keep the offline 3D map on iPhone.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/map"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 bg-[#007A3D] text-white text-sm font-semibold rounded-xl hover:bg-[#065F46] transition-colors"
            >
              <span>Open 3D Recycling Map</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 border border-gray-300 bg-white text-gray-900 text-sm font-semibold rounded-xl hover:border-[#00A651] transition-colors"
            >
              <CameraIcon size={17} />
              <span>Check an Item with AI</span>
            </Link>
            <TrackedAppStoreLink
              placement="article_bottom"
              className="group inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 bg-[#0F172A] text-white text-sm font-semibold rounded-xl hover:bg-[#1E293B] transition-colors"
            >
              <AppleIcon size={17} />
              <span>App Store</span>
              <ArrowUpRightIcon size={15} className="text-gray-300 group-hover:text-white" />
            </TrackedAppStoreLink>
          </div>
        </div>
      </article>
    </>
  );
}
