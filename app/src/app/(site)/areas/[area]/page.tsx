import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PLANNING_AREA_STATS, getAreaStatBySlug } from '@/lib/planning-area-stats';
import {
  AppleIcon,
  ArrowUpRightIcon,
  CameraIcon,
  TrackedAppStoreLink,
} from '@/components/site/TrackedLinks';

interface PageProps {
  params: Promise<{ area: string }>;
}

export async function generateStaticParams() {
  return PLANNING_AREA_STATS.areas.map((a) => ({ area: a.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { area: slug } = await params;
  const area = getAreaStatBySlug(slug);
  if (!area) return {};

  const title = `Recycling Bins, BCRS & E-Waste Points in ${area.name}, Singapore`;
  const description = `${area.counts.total.toLocaleString('en-SG')} recycling points in ${area.name}: ${area.counts.blueBins} Blue Bins, ${area.counts.returnPoints} S$0.10 BCRS Return Points (${area.counts.returnPoints24h} open 24h), ${area.counts.ewaste} E-Waste points (${area.counts.ewasteIct} ICT/power bank), and ${area.counts.textile} Textile bins.`;

  return {
    title,
    description,
    openGraph: {
      title: `${title} | BinWhere`,
      description,
      url: `https://binwhere.sg/areas/${area.slug}`,
      siteName: 'BinWhere',
      type: 'article',
      images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: ['https://binwhere.sg/icons/icon-512.png'],
    },
    alternates: {
      canonical: `https://binwhere.sg/areas/${area.slug}`,
    },
  };
}

export default async function AreaDetailPage({ params }: PageProps) {
  const { area: slug } = await params;
  const area = getAreaStatBySlug(slug);
  if (!area) notFound();

  const { islandSummary } = PLANNING_AREA_STATS;
  const sameRegion = PLANNING_AREA_STATS.areas
    .filter((other) => other.region === area.region && other.code !== area.code)
    .slice(0, 6);

  const ictPenaltyM = area.proximity.medianEwasteIctM - area.proximity.medianEwasteM;

  const faqs = [
    {
      question: `How many BCRS S$0.10 Return Points are in ${area.name}?`,
      answer: `${area.name} has ${area.counts.returnPoints} mapped BCRS Return Points (${area.counts.returnPoints24h} open 24 hours, or ${area.rates.returnPoints24hPct}%), ranking #${area.ranks.returnPoints} among Singapore’s 32 major planning areas.`,
    },
    {
      question: `Where can I recycle a power bank or old phone in ${area.name}?`,
      answer: area.counts.ewasteIct > 0
        ? `${area.name} has ${area.counts.ewasteIct} e-waste collection points that accept regulated ICT equipment (out of ${area.counts.ewaste} total e-waste bins in the area). Power banks must go to ICT-capable bins, not battery-only boxes.`
        : `NEA’s open dataset currently lists 0 ICT-capable e-waste bins inside ${area.name}’s URA boundary; the median distance to the nearest ICT e-waste drop-off across the border is ${area.proximity.medianEwasteIctM} m. Use BinWhere’s 3D map to locate the closest neighbouring drop-off.`,
    },
    {
      question: `How close is the nearest recycling or BCRS point in ${area.name}?`,
      answer: area.proximity.anchorMode === 'blue_bins'
        ? `Measured across all ${area.proximity.anchorCount.toLocaleString('en-SG')} public Blue Bin estate anchors in ${area.name}, the median straight-line distance to a BCRS Return Point is ${area.proximity.medianBcrsM} m (${area.proximity.bcrsWithin400mPct}% within 400 m) and ${area.proximity.medianEwasteIctM} m to an ICT e-waste point.`
        : `Because NEA’s public Blue Bin dataset records ${area.counts.blueBins} public blue bins in ${area.name}, proximity is sampled across a uniform 200 m land grid (${area.proximity.anchorCount} cells): median distance to the nearest BCRS Return Point is ${area.proximity.medianBcrsM} m (${area.proximity.bcrsWithin400mPct}% within 400 m).`,
    },
  ];

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://binwhere.sg' },
      { '@type': 'ListItem', position: 2, name: '32 Planning Areas', item: 'https://binwhere.sg/areas' },
      { '@type': 'ListItem', position: 3, name: area.name, item: `https://binwhere.sg/areas/${area.slug}` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <article className="max-w-[880px] mx-auto px-6 py-12">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-[#00A651]">Home</Link>
          <span>/</span>
          <Link href="/areas" className="hover:text-[#00A651]">Areas</Link>
          <span>/</span>
          <span className="text-gray-800 font-medium">{area.name}</span>
        </nav>

        {/* Hero Header */}
        <header className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#E8F8EF] text-[#065F46]">
              {area.region}
            </span>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-gray-100 text-gray-700">
              {area.zhName} · {area.areaKm2} km²
            </span>
            <span className="text-xs font-medium px-3 py-1 rounded-full bg-sky-50 text-[#0077B6]">
              BCRS Rank #{area.ranks.returnPoints} of 32
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight leading-tight">
            Recycling &amp; BCRS Return Points in {area.name}
          </h1>
          <p className="mt-3 text-base text-gray-600 leading-relaxed max-w-2xl">
            Verified point-in-polygon inventory inside {area.name}’s URA Master Plan 2025 boundary:
            <strong> {area.counts.total.toLocaleString('en-SG')}</strong> mapped recycling drop-off
            points across Blue Bins, S$0.10 BCRS machines, E-Waste, Textile, and Donation channels.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href={`/map?area=${area.code}`}
              className="inline-flex items-center justify-center min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors"
            >
              Explore {area.name} on 3D Map →
            </Link>
            <Link
              href={`/map?area=${area.code}&layer=return_point`}
              className="inline-flex items-center justify-center min-h-[46px] px-5 py-2.5 rounded-xl bg-[#007A3D] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors"
            >
              {area.name} BCRS Map ({area.counts.returnPoints})
            </Link>
          </div>
        </header>

        {/* Data caveat for zero/low public Blue Bin areas */}
        {area.counts.blueBins < 10 && (
          <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 leading-relaxed">
            <strong>Open-data note for {area.name}:</strong> NEA’s public Blue Bin dataset currently lists{' '}
            <strong>{area.counts.blueBins}</strong> public blue bins inside {area.name}. Private condominiums
            typically use private waste collectors not published in NEA’s HDB/public blue-bin feed, and newer
            BTO estates (such as Tengah) can lag dataset updates. Proximity metrics below use a uniform 200 m
            land grid ({area.proximity.anchorCount} cells) and measure to the nearest island-wide point.
          </div>
        )}

        {/* 5-Layer Scorecard */}
        <section className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8">
          {[
            { label: 'Blue Bins', value: area.counts.blueBins, sub: `${area.rates.blueBinsPerKm2}/km²`, color: '#0077B6' },
            { label: 'BCRS Points', value: area.counts.returnPoints, sub: `${area.counts.returnPoints24h} open 24h`, color: '#007A3D' },
            { label: 'E-Waste', value: area.counts.ewaste, sub: `${area.counts.ewasteIct} ICT/Power Bank`, color: '#B45309' },
            { label: 'Textile Bins', value: area.counts.textile, sub: 'Cloop network', color: '#7C3AED' },
            { label: 'Donation', value: area.counts.donation, sub: 'NEA reuse channels', color: '#BE185D' },
          ].map((card) => (
            <div key={card.label} className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-2xl font-bold tabular-nums" style={{ color: card.color }}>
                {card.value.toLocaleString('en-SG')}
              </p>
              <p className="text-xs font-semibold text-gray-900 mt-1">{card.label}</p>
              <p className="text-xs text-gray-500 mt-0.5">{card.sub}</p>
            </div>
          ))}
        </section>

        {/* Proximity & Accessibility Profile */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-xl font-bold text-gray-900">
              {area.name} Accessibility Benchmarks
            </h2>
            <Link
              href="/reports/singapore-recycling-access-2026"
              className="text-xs font-semibold text-[#0077B6] hover:underline"
            >
              Compare all 32 towns in 2026 Report →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#F5F7FA] p-4">
              <p className="text-xs font-medium text-gray-500">Median Distance to BCRS</p>
              <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">
                {area.proximity.medianBcrsM} m
              </p>
              <p className="text-xs text-gray-600 mt-1">
                {area.proximity.bcrsWithin400mPct}% within 400 m · Island median: {islandSummary.medianBcrsM} m
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F7FA] p-4">
              <p className="text-xs font-medium text-gray-500">24-Hour BCRS Availability</p>
              <p className="text-2xl font-bold text-[#007A3D] mt-1 tabular-nums">
                {area.rates.returnPoints24hPct}%
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Median 24h machine: {area.proximity.medianBcrs24hM} m · Island avg: {islandSummary.returnPoints24hPct}%
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F7FA] p-4">
              <p className="text-xs font-medium text-gray-500">Power Bank (ICT E-Waste) Distance</p>
              <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                {area.proximity.medianEwasteIctM} m
              </p>
              <p className="text-xs text-gray-600 mt-1">
                vs {area.proximity.medianEwasteM} m to any e-waste bin
                {ictPenaltyM > 0 ? ` (+${ictPenaltyM} m penalty)` : ''}
              </p>
            </div>
          </div>

          <p className="mt-4 text-xs text-gray-500">
            Geodesic nearest-point proximity sampled from{' '}
            {area.proximity.anchorMode === 'blue_bins'
              ? `all ${area.proximity.anchorCount.toLocaleString('en-SG')} public Blue Bin estate anchors inside ${area.name}`
              : `${area.proximity.anchorCount} uniform 200 m land grid points inside ${area.name}`}
            , allowing cross-border access to the closest island-wide drop-off.
          </p>
        </section>

        {/* Named Local Drop-off Locations */}
        <div className="space-y-8 mb-10">
          {area.samples.returnPoints.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-gray-900">
                  BCRS S$0.10 Return Points in {area.name}
                </h2>
                <Link
                  href={`/map?area=${area.code}&layer=return_point`}
                  className="text-xs font-semibold text-[#007A3D] hover:underline"
                >
                  See all {area.counts.returnPoints} on map →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {area.samples.returnPoints.map((pt) => (
                  <div key={`${pt.name}-${pt.lat}`} className="bg-white rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-gray-900 leading-snug">{pt.name}</h3>
                      {pt.is24h && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#E8F8EF] text-[#065F46] shrink-0">
                          24h
                        </span>
                      )}
                    </div>
                    {pt.address && <p className="text-xs text-gray-600 mt-1">{pt.address}</p>}
                    <p className="text-xs text-gray-500 mt-1.5">{pt.hours}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {area.samples.ewaste.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-gray-900">
                  E-Waste Collection Points in {area.name}
                </h2>
                <Link
                  href={`/map?area=${area.code}&layer=ewaste`}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  See all {area.counts.ewaste} on map →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {area.samples.ewaste.map((pt) => (
                  <div key={`${pt.name}-${pt.accepts}-${pt.lat}`} className="bg-white rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-gray-900 leading-snug">{pt.name}</h3>
                      {pt.acceptsIct && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                          ICT / Power Bank
                        </span>
                      )}
                    </div>
                    {pt.address && <p className="text-xs text-gray-600 mt-1">{pt.address}</p>}
                    <p className="text-xs text-gray-500 mt-1.5">Accepts: {pt.accepts}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {area.samples.textile.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-gray-900">
                  Textile Recycling Bins in {area.name}
                </h2>
                <Link
                  href={`/map?area=${area.code}&layer=textile`}
                  className="text-xs font-semibold text-purple-700 hover:underline"
                >
                  See all {area.counts.textile} on map →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {area.samples.textile.map((pt) => (
                  <div key={`${pt.name}-${pt.lat}`} className="bg-white rounded-xl border border-gray-200 p-4">
                    <h3 className="text-sm font-bold text-gray-900 leading-snug">{pt.name}</h3>
                    {pt.address && <p className="text-xs text-gray-600 mt-1">{pt.address}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {area.samples.donation.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-gray-900">
                  Donation &amp; Reuse Channels in {area.name}
                </h2>
                <Link
                  href={`/map?area=${area.code}&layer=donation`}
                  className="text-xs font-semibold text-pink-700 hover:underline"
                >
                  See all {area.counts.donation} on map →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {area.samples.donation.map((pt) => (
                  <div key={`${pt.name}-${pt.lat}`} className="bg-white rounded-xl border border-gray-200 p-4">
                    <h3 className="text-sm font-bold text-gray-900 leading-snug">{pt.name}</h3>
                    {pt.address && <p className="text-xs text-gray-600 mt-1">{pt.address}</p>}
                    {pt.accepts && <p className="text-xs text-gray-500 mt-1.5">Accepts: {pt.accepts}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* FAQ */}
        <section className="mb-10 pt-8 border-t border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            {area.name} Recycling FAQ
          </h2>
          <div className="space-y-4">
            {faqs.map((faq) => (
              <div key={faq.question} className="bg-white rounded-xl border border-gray-200 p-5">
                <h3 className="font-semibold text-gray-900 mb-1.5">{faq.question}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Nearby Towns in Same Region */}
        {sameRegion.length > 0 && (
          <section className="mb-10 pt-8 border-t border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-gray-900">More Towns in {area.region}</h2>
              <Link href="/areas" className="text-sm font-semibold text-[#007A3D] hover:underline">
                All 32 planning areas →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {sameRegion.map((other) => (
                <Link
                  key={other.code}
                  href={`/areas/${other.slug}`}
                  className="bg-white rounded-xl border border-gray-200 px-4 py-3 hover:border-[#00A651]/50 transition-colors"
                >
                  <p className="text-sm font-bold text-gray-900">{other.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {other.counts.returnPoints} BCRS · {other.counts.ewaste} E-Waste
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Bottom CTA */}
        <div className="rounded-2xl border border-[#00A651]/25 bg-white p-6 text-center shadow-sm">
          <p className="text-lg font-bold text-[#0F172A] mb-1">
            Live in {area.name}? Check any item in seconds
          </p>
          <p className="text-sm text-gray-600 mb-5">
            Snap a photo to confirm Blue Bin, BCRS S$0.10, or ICT E-Waste eligibility — then walk straight to the nearest drop-off.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 bg-[#007A3D] text-white text-sm font-semibold rounded-xl hover:bg-[#065F46] transition-colors"
            >
              <CameraIcon size={17} />
              <span>Check with AI</span>
            </Link>
            <TrackedAppStoreLink
              placement="article_bottom"
              className="group inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 bg-[#0F172A] text-white text-sm font-semibold rounded-xl hover:bg-[#1E293B] transition-colors"
            >
              <AppleIcon size={17} />
              <span>iPhone App</span>
              <ArrowUpRightIcon size={15} className="text-gray-300 group-hover:text-white" />
            </TrackedAppStoreLink>
          </div>
        </div>
      </article>
    </>
  );
}
