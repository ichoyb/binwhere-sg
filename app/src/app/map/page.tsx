import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import dataManifest from '@/data/generated/data-manifest.json';
import type { GeoDataCounts } from '@/lib/data-gov';
import IslandMapClient from '@/components/map/IslandMapClient';

const dataCounts: GeoDataCounts = {
  recyclingBins: dataManifest.datasets.recyclingBins.featureCount,
  ewaste: dataManifest.datasets.ewaste.featureCount,
  textile: dataManifest.datasets.textile.featureCount,
  reuseChannels: dataManifest.datasets.reuseChannels.featureCount,
  returnPoints: dataManifest.datasets.returnPoints.featureCount,
};

const totalCount = Object.values(dataCounts).reduce((sum, n) => sum + n, 0);

export const metadata: Metadata = {
  title: `Singapore 3D Recycling Map — ${totalCount.toLocaleString('en-SG')} Points | BinWhere`,
  description: `Explore ${totalCount.toLocaleString('en-SG')} Singapore recycling points on an interactive 3D map: Blue Bins, S$0.10 BCRS Return Points, E-Waste, Textile & Donation spots.`,
  openGraph: {
    title: 'Singapore 3D Recycling Map — BinWhere',
    description: `Interactive 3D map of ${totalCount.toLocaleString('en-SG')} recycling points across Singapore, with BCRS S$0.10 return points and walking routes.`,
    url: 'https://binwhere.sg/map',
    siteName: 'BinWhere',
    type: 'website',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'Singapore 3D Recycling Map — BinWhere',
    description: `Explore ${totalCount.toLocaleString('en-SG')} Singapore recycling drop-off points in 3D.`,
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: 'https://binwhere.sg/map',
  },
};

const mapAppSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'BinWhere Singapore 3D Recycling Map',
  url: 'https://binwhere.sg/map',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Any',
  description: `Interactive 3D map of ${totalCount.toLocaleString('en-SG')} recycling drop-off points across Singapore including NEA Blue Bins, BCRS S$0.10 Return Points, ALBA E-Waste bins, Cloop Textile bins, and Reuse channels.`,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'SGD',
  },
};

export default function MapPage() {
  return (
    <main className="relative w-full h-[100dvh]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(mapAppSchema) }}
      />
      <section className="sr-only" aria-label="Singapore 3D Recycling Map overview">
        <h1>Singapore 3D Recycling Map — {totalCount.toLocaleString('en-SG')} Verified Drop-Off Points</h1>
        <p>
          Explore every verified recycling drop-off point across Singapore on BinWhere’s interactive
          3D vector map, with live layer filters and walking directions powered by OpenStreetMap and
          Singapore’s self-hosted footpath routing engine.
        </p>
        <ul>
          <li>
            {dataCounts.recyclingBins.toLocaleString('en-SG')} NEA Blue Bins for clean and dry paper,
            plastic, metal, and glass recyclables across HDB estates and public spaces.
          </li>
          <li>
            {dataCounts.returnPoints.toLocaleString('en-SG')} BCRS S$0.10 Return Points and reverse
            vending machines for marked 150 ml to 3 L plastic bottles and metal drink cans.
          </li>
          <li>
            {dataCounts.ewaste.toLocaleString('en-SG')} regulated E-Waste collection points, including
            ICT-capable bins for power banks, phones, laptops, batteries, and lamps.
          </li>
          <li>
            {dataCounts.textile.toLocaleString('en-SG')} Cloop textile recycling bins for clean clothes,
            bags, shoes, and household linens, plus {dataCounts.reuseChannels.toLocaleString('en-SG')}{' '}
            community reuse and donation channels.
          </li>
        </ul>
        <p>
          Filter by URA planning area, click any marker to inspect opening hours and accepted items,
          or pin a starting point to calculate a walking route. You can also browse{' '}
          <Link href="/items">75 item recycling rules</Link>, compare all{' '}
          <Link href="/areas">32 Singapore planning areas</Link>, or read the{' '}
          <Link href="/reports/singapore-recycling-access-2026">
            2026 Singapore Recycling &amp; BCRS Accessibility Report
          </Link>
          .
        </p>
      </section>
      <Suspense
        fallback={
          <div className="w-full h-[100dvh] bg-[#030b17] text-slate-300 flex items-center justify-center text-sm">
            Loading Singapore 3D Recycling Map…
          </div>
        }
      >
        <IslandMapClient initialCounts={dataCounts} />
      </Suspense>
    </main>
  );
}
