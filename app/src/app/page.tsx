import { SITE_URL, SUPPORT_EMAIL } from '@binwhere/core';
import { APP_STORE_URL } from '@/lib/constants';
import App from '@/components/App';
import DesktopShell from '@/components/desktop/DesktopShell';
import dataManifest from '@/data/generated/data-manifest.json';
import type { GeoDataCounts } from '@/lib/data-gov';

const dataCounts: GeoDataCounts = {
  recyclingBins: dataManifest.datasets.recyclingBins.featureCount,
  ewaste: dataManifest.datasets.ewaste.featureCount,
  textile: dataManifest.datasets.textile.featureCount,
  reuseChannels: dataManifest.datasets.reuseChannels.featureCount,
  returnPoints: dataManifest.datasets.returnPoints.featureCount,
};

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: 'BinWhere',
  url: SITE_URL,
  logo: {
    '@type': 'ImageObject',
    url: `${SITE_URL}/icons/icon-512.png`,
    width: 512,
    height: 512,
  },
  description:
    'Independent AI recycling guide and islandwide 3D drop-off map for Singapore covering Blue Bins, BCRS S$0.10 Return Points, E-Waste, Textile Bins and Donation channels.',
  email: SUPPORT_EMAIL,
  areaServed: {
    '@type': 'Country',
    name: 'Singapore',
  },
  sameAs: [
    APP_STORE_URL,
    'https://github.com/ichoyb/binwhere-sg',
  ],
};

const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: 'BinWhere',
  url: SITE_URL,
  inLanguage: 'en-SG',
  publisher: {
    '@id': `${SITE_URL}/#organization`,
  },
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      <DesktopShell dataCounts={dataCounts}>
        <App dataCounts={dataCounts} />
      </DesktopShell>
    </>
  );
}
