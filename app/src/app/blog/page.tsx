import type { Metadata } from 'next';
import Link from 'next/link';
import { articles } from '@/data/media';
import {
  AppleIcon,
  ArrowUpRightIcon,
  CameraIcon,
  TrackedAppStoreLink,
  TrackedBlogCtaLink,
} from '@/components/site/TrackedLinks';

export const metadata: Metadata = {
  title: 'Singapore Recycling Blog & Guides',
  description:
    'Practical guides on Singapore recycling, NEA Blue Bin rules, S$0.10 BCRS bottle return machines, ALBA e-waste bins, and textile donation spots.',
  openGraph: {
    title: 'Singapore Recycling Blog & Guides — BinWhere',
    description:
      'Practical guides on Singapore recycling, NEA Blue Bin rules, S$0.10 BCRS bottle return machines, and e-waste drop-off points.',
    url: 'https://binwhere.sg/blog',
    siteName: 'BinWhere',
    type: 'website',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'Singapore Recycling Blog & Guides — BinWhere',
    description:
      'Practical guides on Singapore recycling, NEA Blue Bin rules, BCRS S$0.10 machines, and e-waste drop-offs.',
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: 'https://binwhere.sg/blog',
  },
};

const TAG_COLORS: Record<string, string> = {
  AI: 'bg-indigo-100 text-indigo-700',
  Benchmark: 'bg-teal-100 text-teal-800',
  Recycling: 'bg-emerald-100 text-emerald-700',
  'Blue Bin': 'bg-sky-100 text-sky-700',
  'E-Waste': 'bg-amber-100 text-amber-700',
  Singapore: 'bg-red-100 text-red-700',
  Textile: 'bg-purple-100 text-purple-700',
  Donation: 'bg-pink-100 text-pink-700',
  BCRS: 'bg-orange-100 text-orange-700',
};

export default function MediaPage() {
  return (
    <div className="max-w-[960px] mx-auto px-6 py-12">
      {/* Hero */}
      <div className="text-center mb-12">
        <p className="text-sm font-medium text-[#00A651] tracking-wide uppercase mb-2">
          BinWhere Blog
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
          Recycling Insights
        </h1>
        <p className="mt-3 text-base text-gray-500 max-w-lg mx-auto">
          Guides, tips, and news about recycling in Singapore. Making waste disposal smarter, one article at a time.
        </p>
      </div>

      {/* Article Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {articles.map((article) => (
          <Link
            key={article.slug}
            href={`/blog/${article.slug}`}
            className="group block bg-white rounded-2xl border border-gray-100 overflow-hidden hover:shadow-lg hover:border-[#00A651]/30 transition-all duration-200"
          >
            {/* Green accent bar */}
            <div className="h-1.5 bg-gradient-to-r from-[#00A651] to-[#0077B6]" />
            <div className="p-6">
              {/* Tags */}
              <div className="flex flex-wrap gap-1.5 mb-3">
                {article.tags.map((tag) => (
                  <span
                    key={tag}
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${TAG_COLORS[tag] ?? 'bg-gray-100 text-gray-600'}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
              {/* Title */}
              <h2 className="text-lg font-bold text-gray-900 group-hover:text-[#00A651] transition-colors leading-snug">
                {article.title}
              </h2>
              {/* Excerpt */}
              <p className="mt-2 text-sm text-gray-500 line-clamp-2">
                {article.description}
              </p>
              {/* Meta */}
              <div className="mt-4 flex items-center gap-3 text-xs text-gray-400">
                <time dateTime={article.date}>{article.dateDisplay}</time>
                <span>&middot;</span>
                <span>{article.readingTime}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* CTA */}
      <div className="mt-16 text-center">
        <div className="inline-block rounded-2xl border border-[#00A651]/25 bg-white px-8 py-7 shadow-sm">
          <p className="text-base font-bold text-[#0F172A] mb-1">
            Check any item in seconds
          </p>
          <p className="text-sm text-gray-600 mb-5">
            Snap a photo on Web or keep the 3D map handy on iPhone.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <TrackedBlogCtaLink
              href="/"
              location="blog_index"
              action="open_app"
              className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 bg-[#007A3D] text-white text-sm font-semibold rounded-xl hover:bg-[#065F46] shadow-sm transition-colors"
            >
              <CameraIcon size={17} />
              <span>Snap a Photo</span>
            </TrackedBlogCtaLink>
            <TrackedAppStoreLink
              placement="blog_index"
              className="group inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 bg-[#0F172A] ring-1 ring-inset ring-white/10 text-white text-sm font-semibold rounded-xl hover:bg-[#1E293B] shadow-sm transition-colors"
            >
              <AppleIcon size={17} />
              <span>App Store</span>
              <ArrowUpRightIcon size={15} className="text-gray-300 group-hover:text-white transition-colors" />
            </TrackedAppStoreLink>
          </div>
        </div>
      </div>
    </div>
  );
}
