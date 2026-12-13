'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MAX_PENDING_QUERY_LENGTH, setPendingQuery } from '@/lib/pending-query';
import { trackBlogCtaClick } from '@/lib/analytics';
import { TrackedAppStoreLink, TrackedBlogCtaLink } from '@/components/site/TrackedLinks';

interface BlogQuickLookupProps {
  articleSlug: string;
  tags: string[];
}

const BCRS_EXAMPLES = [
  '1.5L plastic drink bottle',
  'Aluminium soft drink can',
  'Glass beer bottle',
  'Milo packet drink',
];

const GENERAL_EXAMPLES = [
  'Bubble tea cup',
  'Power bank',
  'Greasy pizza box',
  'Old clothes',
];

export default function BlogQuickLookup({ articleSlug, tags }: BlogQuickLookupProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);

  const isBcrsArticle = tags.includes('BCRS') || articleSlug.includes('bcrs');
  const examples = isBcrsArticle ? BCRS_EXAMPLES : GENERAL_EXAMPLES;
  const headingId = `quick-lookup-heading-${articleSlug}`;
  const inputId = `quick-lookup-input-${articleSlug}`;
  const placeholder = isBcrsArticle
    ? 'e.g. 500ml PET bottle, Milo can, glass juice bottle...'
    : 'e.g. Bubble tea cup, power bank, pizza box...';

  const submitLookup = (rawText: string, action: 'quick_lookup' | 'example_chip') => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    if (!setPendingQuery(trimmed)) {
      setStorageUnavailable(true);
      return;
    }
    trackBlogCtaClick({ location: 'article_top', action, articleSlug });
    setStorageUnavailable(false);
    router.push('/');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLookup(query, 'quick_lookup');
  };

  return (
    <section
      aria-labelledby={headingId}
      className="mb-10 rounded-2xl border border-[#00A651]/25 bg-white p-5 sm:p-6 shadow-sm"
    >
      <div className="mb-3">
        <h2 id={headingId} className="text-base font-bold text-[#0F172A]">
          Not sure where an item goes in Singapore?
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          Type an item to check disposal rules and nearest drop-off points with BinWhere AI.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor={inputId} className="sr-only">
          Item to recycle in Singapore
        </label>
        <input
          id={inputId}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (storageUnavailable) setStorageUnavailable(false);
          }}
          placeholder={placeholder}
          maxLength={MAX_PENDING_QUERY_LENGTH}
          enterKeyHint="search"
          className="flex-1 min-h-[52px] px-4 py-3 rounded-xl border border-gray-200 bg-[#F5F7FA] text-base text-[#0F172A] placeholder:text-gray-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00A651]/30 focus:border-[#00A651]"
        />
        <button
          type="submit"
          disabled={!query.trim()}
          className="min-h-[52px] px-5 py-3 rounded-xl bg-[#007A3D] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          Check with AI
        </button>
      </form>

      {storageUnavailable && (
        <p role="alert" className="mt-2.5 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Browser storage is unavailable here.{' '}
          <TrackedBlogCtaLink
            href="/"
            location="article_top"
            action="open_app"
            articleSlug={articleSlug}
            className="font-semibold underline"
          >
            Open BinWhere Web
          </TrackedBlogCtaLink>{' '}
          to check your item directly.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600">Try:</span>
        {examples.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => submitLookup(item, 'example_chip')}
            className="min-h-[52px] px-4 py-2.5 rounded-full border border-gray-200 bg-[#F5F7FA] text-sm text-gray-700 hover:border-[#00A651]/50 hover:text-[#065F46] hover:bg-[#E8F8EF] transition-colors"
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 pt-3.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3 text-sm">
        <TrackedBlogCtaLink
          href="/"
          location="article_top"
          action="open_app"
          articleSlug={articleSlug}
          className="font-medium text-[#0077B6] hover:underline py-1"
        >
          Or snap a photo on Web &rarr;
        </TrackedBlogCtaLink>
        <TrackedAppStoreLink
          placement="article_top"
          className="inline-flex items-center gap-1.5 font-medium text-[#065F46] hover:underline py-1"
        >
          <span>Download iPhone App (3D map &amp; walking routes)</span>
          <span aria-hidden="true">&nearr;</span>
        </TrackedAppStoreLink>
      </div>
    </section>
  );
}
