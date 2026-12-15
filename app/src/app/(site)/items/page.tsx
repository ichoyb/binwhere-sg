import type { Metadata } from 'next';
import Link from 'next/link';
import { SEO_ITEMS, getChannelDisplay } from '@/data/seo-items';
import ItemCatalogFilter, { type ItemCardSummary } from '@/components/seo/ItemCatalogFilter';
import BlogQuickLookup from '@/components/blog/BlogQuickLookup';

export const metadata: Metadata = {
  title: 'Can I Recycle This in Singapore? 75 Items A–Z',
  description:
    'Instant Singapore recycling rules for 75 everyday items across NEA Blue Bins, BCRS S$0.10 Return Points, ICT E-Waste, Cloop Textile Bins & Donation.',
  openGraph: {
    title: 'Singapore Recycling Items Directory (A–Z) — BinWhere',
    description:
      'Check NEA Blue Bin, BCRS S$0.10 refund, and ALBA E-Waste rules for 75 everyday household items in Singapore.',
    url: 'https://binwhere.sg/items',
    siteName: 'BinWhere',
    type: 'website',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'Can I Recycle This in Singapore? 75 Items A–Z',
    description:
      'Instant Singapore recycling rules for 75 everyday items across Blue Bins, BCRS, E-Waste, Textile & Donation.',
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: 'https://binwhere.sg/items',
  },
};

export default function ItemsIndexPage() {
  const summaries: ItemCardSummary[] = SEO_ITEMS.map((item) => ({
    slug: item.slug,
    name: item.name,
    categoryId: item.categoryId,
    categoryLabel: item.categoryLabel,
    categoryIcon: item.categoryIcon,
    status: item.result.status,
    channel: item.result.channel,
    channelShortLabel: getChannelDisplay(item.result.channel).shortLabel,
    alsoKnownAs: item.alsoKnownAs,
  }));

  return (
    <div className="max-w-[960px] mx-auto px-6 py-12">
      <header className="mb-10">
        <p className="text-sm font-medium text-[#00A651] tracking-wide uppercase mb-2">
          Singapore Recycling Directory
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
          Can I Recycle This in Singapore?
        </h1>
        <p className="mt-3 text-base text-gray-600 max-w-2xl leading-relaxed">
          Verified disposal rules for {SEO_ITEMS.length} common household items across NEA Blue Bins,
          BCRS S$0.10 Return Points, ALBA E-Waste, Cloop Textile Bins, and donation channels.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/map"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors"
          >
            Explore 3D Recycling Map →
          </Link>
          <Link
            href="/areas"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-white border border-gray-200 text-gray-800 text-sm font-semibold hover:border-[#00A651] hover:text-[#065F46] transition-colors"
          >
            Browse by 32 Planning Areas
          </Link>
        </div>
      </header>

      <BlogQuickLookup articleSlug="items-index" tags={['Recycling']} />

      <ItemCatalogFilter items={summaries} />
    </div>
  );
}
