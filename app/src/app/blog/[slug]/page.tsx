import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getArticle, getAllSlugs } from '@/data/media';
import BlogQuickLookup from '@/components/blog/BlogQuickLookup';
import {
  AppleIcon,
  ArrowUpRightIcon,
  CameraIcon,
  TrackedAppStoreLink,
  TrackedBlogCtaLink,
} from '@/components/site/TrackedLinks';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return getAllSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};

  const metaTitle = article.seoTitle ?? article.title;
  const metaDescription = article.seoDescription ?? article.description;

  return {
    title: metaTitle,
    description: metaDescription,
    openGraph: {
      title: article.title,
      description: metaDescription,
      url: `https://binwhere.sg/blog/${article.slug}`,
      siteName: 'BinWhere',
      type: 'article',
      publishedTime: article.date,
      modifiedTime: article.dateModified ?? article.date,
      images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
    },
    twitter: {
      card: 'summary',
      title: metaTitle,
      description: metaDescription,
      images: ['https://binwhere.sg/icons/icon-512.png'],
    },
    alternates: {
      canonical: `https://binwhere.sg/blog/${article.slug}`,
    },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: article.faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: article.date,
    dateModified: article.dateModified ?? article.date,
    image: 'https://binwhere.sg/icons/icon-512.png',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://binwhere.sg/blog/${article.slug}`,
    },
    author: {
      '@type': 'Organization',
      name: 'BinWhere',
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
      { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://binwhere.sg/blog' },
      { '@type': 'ListItem', position: 3, name: article.title, item: `https://binwhere.sg/blog/${article.slug}` },
    ],
  };

  return (
    <>
      {/* JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <article className="max-w-[720px] mx-auto px-6 py-12">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-400 mb-8">
          <Link href="/blog" className="hover:text-[#00A651] transition-colors">
            Blog
          </Link>
          <span>/</span>
          <span className="text-gray-600 truncate">{article.title}</span>
        </nav>

        {/* Header */}
        <header className="mb-10">
          <div className="flex flex-wrap gap-1.5 mb-4">
            {article.tags.map((tag) => (
              <span
                key={tag}
                className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#00A651]/10 text-[#00A651]"
              >
                {tag}
              </span>
            ))}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 leading-tight tracking-tight">
            {article.title}
          </h1>
          <div className="mt-4 flex items-center gap-3 text-sm text-gray-400">
            <time dateTime={article.date}>{article.dateDisplay}</time>
            <span>&middot;</span>
            <span>{article.readingTime}</span>
          </div>
        </header>

        {/* Inline quick lookup */}
        <BlogQuickLookup articleSlug={article.slug} tags={article.tags} />

        {/* Body */}
        <div
          className="media-prose"
          dangerouslySetInnerHTML={{ __html: article.content }}
        />

        {/* FAQ */}
        {article.faq.length > 0 && (
          <section className="mt-12 pt-8 border-t border-gray-200">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">
              Frequently Asked Questions
            </h2>
            <div className="space-y-6">
              {article.faq.map((item, i) => (
                <div key={i} className="bg-white rounded-xl border border-gray-100 p-5">
                  <h3 className="font-semibold text-gray-900 mb-2">{item.question}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{item.answer}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* CTA */}
        <div className="mt-12 rounded-2xl border border-[#00A651]/25 bg-white p-6 sm:p-8 text-center shadow-sm">
          <span className="inline-block text-sm font-medium text-[#065F46] bg-[#E8F8EF] px-3 py-0.5 rounded-full mb-3">
            BinWhere AI
          </span>
          <p className="text-lg font-bold text-[#0F172A] mb-1.5">
            Check any item in seconds
          </p>
          <p className="text-sm text-gray-600 mb-6">
            Snap a photo on Web or keep the 3D map handy on iPhone.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <TrackedBlogCtaLink
              href="/"
              location="article_bottom"
              action="open_app"
              articleSlug={article.slug}
              className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 bg-[#007A3D] text-white text-sm font-semibold rounded-xl hover:bg-[#065F46] shadow-sm transition-colors"
            >
              <CameraIcon size={17} />
              <span>Snap a Photo</span>
            </TrackedBlogCtaLink>
            <TrackedAppStoreLink
              placement="article_bottom"
              className="group inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 bg-[#0F172A] ring-1 ring-inset ring-white/10 text-white text-sm font-semibold rounded-xl hover:bg-[#1E293B] shadow-sm transition-colors"
            >
              <AppleIcon size={17} />
              <span>App Store</span>
              <ArrowUpRightIcon size={15} className="text-gray-300 group-hover:text-white transition-colors" />
            </TrackedAppStoreLink>
          </div>
        </div>

        {/* Back */}
        <div className="mt-8 text-center">
          <Link
            href="/blog"
            className="text-sm text-gray-400 hover:text-[#00A651] transition-colors"
          >
            &larr; All articles
          </Link>
        </div>
      </article>
    </>
  );
}
