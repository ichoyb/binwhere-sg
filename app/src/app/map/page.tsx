import { Suspense } from 'react';
import type { Metadata } from 'next';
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
  title: 'Singapore Recycling Map — Blue Bins, BCRS & E-Waste Points | BinWhere',
  description: `Explore ${totalCount.toLocaleString('en-SG')} recycling drop-off points across Singapore on an interactive 3D map: Blue Bins, S$0.10 BCRS Return Points, E-Waste, Textile & Donation locations.`,
  openGraph: {
    title: 'Singapore Recycling Map — BinWhere',
    description: `Interactive 3D map of ${totalCount.toLocaleString('en-SG')} recycling points across Singapore, with BCRS S$0.10 return points and walking routes.`,
    url: 'https://binwhere.sg/map',
    siteName: 'BinWhere',
    type: 'website',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'Singapore Recycling Map — BinWhere',
    description: `Explore ${totalCount.toLocaleString('en-SG')} recycling points across Singapore.`,
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: 'https://binwhere.sg/map',
  },
};

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full h-[100dvh] bg-[#030b17] text-slate-300 flex items-center justify-center text-sm">
          Loading Singapore 3D Recycling Map…
        </div>
      }
    >
      <IslandMapClient initialCounts={dataCounts} />
    </Suspense>
  );
}
