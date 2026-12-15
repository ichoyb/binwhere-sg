import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { STATUS_CONFIG } from '@binwhere/core';
import {
  SEO_ITEMS,
  getChannelDisplay,
  getRelatedSeoItems,
  getSeoItem,
} from '@/data/seo-items';
import {
  buildMapHref,
  getEligibleIslandPointCount,
} from '@/lib/planning-area-stats';
import BlogQuickLookup from '@/components/blog/BlogQuickLookup';
import {
  AppleIcon,
  ArrowUpRightIcon,
  CameraIcon,
  TrackedAppStoreLink,
} from '@/components/site/TrackedLinks';

interface PageProps {
  params: Promise<{ slug: string }>;
}

const STATUS_HEADLINE: Record<string, string> = {
  recyclable: 'Recyclable',
  special_handling: 'Special Collection Required',
  consider_donating: 'Donate / Reuse First',
  not_recyclable: 'Not Recyclable (General Waste)',
  not_sure: 'Depends on Condition',
};

export async function generateStaticParams() {
  return SEO_ITEMS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const item = getSeoItem(slug);
  if (!item) return {};

  const channel = getChannelDisplay(item.result.channel);
  const title = `How to Recycle ${item.name} in Singapore (${channel.shortLabel})`;
  const description = `${item.result.reason} Step-by-step Singapore NEA/BCRS disposal rules and nearest drop-off map for ${item.name.toLowerCase()}.`;

  return {
    title,
    description,
    openGraph: {
      title: `${title} | BinWhere`,
      description,
      url: `https://binwhere.sg/items/${item.slug}`,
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
      canonical: `https://binwhere.sg/items/${item.slug}`,
    },
  };
}

export default async function ItemDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const item = getSeoItem(slug);
  if (!item) notFound();

  const statusStyle = STATUS_CONFIG[item.result.status];
  const channel = getChannelDisplay(item.result.channel);
  const eligibleCount = getEligibleIslandPointCount(item.mapQuery);
  const mapHref = item.mapQuery ? buildMapHref(item.mapQuery) : null;
  const related = getRelatedSeoItems(item, 6);

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: item.faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://binwhere.sg' },
      { '@type': 'ListItem', position: 2, name: 'Items Guide', item: 'https://binwhere.sg/items' },
      { '@type': 'ListItem', position: 3, name: item.name, item: `https://binwhere.sg/items/${item.slug}` },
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

      <article className="max-w-[780px] mx-auto px-6 py-12">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-[#00A651]">Home</Link>
          <span>/</span>
          <Link href="/items" className="hover:text-[#00A651]">Items</Link>
          <span>/</span>
          <span className="text-gray-800 font-medium truncate">{item.name}</span>
        </nav>

        {/* Title */}
        <header className="mb-8">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-gray-100 text-gray-700 mb-3">
            <span>{item.categoryIcon}</span>
            <span>{item.categoryLabel}</span>
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight leading-tight">
            Can I Recycle {item.name} in Singapore?
          </h1>
          {item.alsoKnownAs.length > 0 && (
            <p className="mt-2.5 text-sm text-gray-500">
              Also searched as: {item.alsoKnownAs.join(' · ')}
            </p>
          )}
        </header>

        {/* Verdict Card */}
        <section
          className="rounded-2xl border p-6 sm:p-7 mb-8 shadow-sm"
          style={{
            backgroundColor: statusStyle.bgColor,
            borderColor: statusStyle.borderColor,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span
              className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/80"
              style={{ color: statusStyle.textColor }}
            >
              {STATUS_HEADLINE[item.result.status] ?? 'Disposal Verdict'}
            </span>
            <span className="text-sm font-bold text-gray-900">
              Channel: {channel.label}
            </span>
          </div>
          <p className="text-base text-gray-900 leading-relaxed font-medium">
            {item.result.reason}
          </p>

          {mapHref && eligibleCount !== null && (
            <div className="mt-5 pt-4 border-t border-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-gray-800">
                <strong className="font-bold">{eligibleCount.toLocaleString('en-SG')}</strong> eligible
                drop-off points mapped across Singapore
              </p>
              <Link
                href={mapHref}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors shrink-0"
              >
                Find Nearest on 3D Map →
              </Link>
            </div>
          )}
        </section>

        {/* Preparation Steps */}
        {(item.result.preparation?.length ?? 0) > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">
              How to Prepare {item.name}
            </h2>
            <ol className="space-y-3">
              {(item.result.preparation ?? []).map((step, index) => (
                <li key={step} className="flex items-start gap-3 text-base text-gray-700 leading-relaxed">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#E8F8EF] text-[#065F46] text-xs font-bold shrink-0 mt-0.5">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            {item.result.tip && (
              <div className="mt-5 rounded-xl bg-[#F5F7FA] border border-gray-200 px-4 py-3 text-sm text-gray-700">
                <strong className="text-gray-900">Tip:</strong> {item.result.tip}
              </div>
            )}
          </section>
        )}

        {/* Singapore-specific rule nuance */}
        <section className="bg-white rounded-2xl border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-3">
            Singapore Rule &amp; Common Mistake
          </h2>
          <p className="text-base text-gray-700 leading-relaxed">{item.singaporeNote}</p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {item.result.channel === 'return_point' ? (
              <Link
                href="/blog/bcrs-beverage-container-return-scheme-singapore-2026"
                className="text-[#007A3D] font-semibold underline underline-offset-2 hover:text-[#065F46]"
              >
                Read the full Singapore BCRS S$0.10 Guide →
              </Link>
            ) : (
              <Link
                href="/blog/recycling-guide-singapore-2026"
                className="text-[#007A3D] font-semibold underline underline-offset-2 hover:text-[#065F46]"
              >
                Read the Complete Singapore Recycling Guide →
              </Link>
            )}
            <Link
              href="/reports/singapore-recycling-access-2026"
              className="text-[#0077B6] font-semibold underline underline-offset-2 hover:text-[#005f92]"
            >
              2026 32-Area Accessibility Report →
            </Link>
          </div>
        </section>

        {/* Interactive variant checker */}
        <BlogQuickLookup
          articleSlug={`item-${item.slug}`}
          tags={item.result.channel === 'return_point' ? ['BCRS'] : ['Recycling']}
        />

        {/* FAQ */}
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            {item.faqs.map((faq) => (
              <div key={faq.question} className="bg-white rounded-xl border border-gray-200 p-5">
                <h3 className="font-semibold text-gray-900 mb-1.5">{faq.question}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related items */}
        <section className="mb-10 pt-8 border-t border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">Related Singapore Items</h2>
            <Link href="/items" className="text-sm font-semibold text-[#007A3D] hover:underline">
              All {SEO_ITEMS.length} items →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {related.map((rel) => (
              <Link
                key={rel.slug}
                href={`/items/${rel.slug}`}
                className="bg-white rounded-xl border border-gray-200 px-4 py-3.5 hover:border-[#00A651]/50 transition-colors flex items-center justify-between gap-2"
              >
                <span className="text-sm font-semibold text-gray-900">{rel.name}</span>
                <span className="text-xs text-gray-500 shrink-0">
                  {getChannelDisplay(rel.result.channel).shortLabel}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <div className="rounded-2xl border border-[#00A651]/25 bg-white p-6 text-center shadow-sm">
          <p className="text-lg font-bold text-[#0F172A] mb-1">
            Not sure if yours is too dirty, broken, or BCRS-eligible?
          </p>
          <p className="text-sm text-gray-600 mb-5">
            Snap a photo for an instant Singapore-specific verdict, or explore all 32 towns on the 3D map.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 bg-[#007A3D] text-white text-sm font-semibold rounded-xl hover:bg-[#065F46] transition-colors"
            >
              <CameraIcon size={17} />
              <span>Snap a Photo</span>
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
