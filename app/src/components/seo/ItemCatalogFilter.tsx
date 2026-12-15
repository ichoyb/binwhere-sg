'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { STATUS_CONFIG } from '@binwhere/core';
import type { ChannelType, ClassifyStatus } from '@binwhere/core';

export interface ItemCardSummary {
  slug: string;
  name: string;
  categoryId: string;
  categoryLabel: string;
  categoryIcon: string;
  status: ClassifyStatus;
  channel: ChannelType | null;
  channelShortLabel: string;
  alsoKnownAs: string[];
}

const STATUS_LABELS: Record<ClassifyStatus, string> = {
  recyclable: 'Recyclable',
  special_handling: 'Special Handling',
  consider_donating: 'Donate / Reuse',
  not_recyclable: 'General Waste',
  not_sure: 'Check Rules',
};

export default function ItemCatalogFilter({ items }: { items: ItemCardSummary[] }) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; label: string; icon: string; count: number }>();
    for (const item of items) {
      const existing = map.get(item.categoryId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.categoryId, {
          id: item.categoryId,
          label: item.categoryLabel,
          icon: item.categoryIcon,
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategory !== 'all' && item.categoryId !== activeCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.channelShortLabel.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.alsoKnownAs.some((alias) => alias.toLowerCase().includes(q))
      );
    });
  }, [items, query, activeCategory]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div>
          <label htmlFor="items-directory-search" className="sr-only">
            Filter recycling items in Singapore
          </label>
          <input
            id="items-directory-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter items — e.g. power bank, bubble tea, pizza box, glass bottle…"
            className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-gray-200 bg-[#F5F7FA] text-base text-[#0F172A] placeholder:text-gray-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00A651]/30 focus:border-[#00A651]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              activeCategory === 'all'
                ? 'bg-[#0F172A] text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            All ({items.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                activeCategory === cat.id
                  ? 'bg-[#007A3D] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {cat.icon} {cat.label} ({cat.count})
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
          <p className="text-base font-semibold text-gray-900">
            No preset guide matched &ldquo;{query}&rdquo;
          </p>
          <p className="mt-1 text-sm text-gray-600">
            Try our AI classifier for any specific brand, material, or damaged item.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center justify-center min-h-[48px] px-5 py-2.5 rounded-xl bg-[#007A3D] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors"
          >
            Check with BinWhere AI →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const st = STATUS_CONFIG[item.status];
            return (
              <Link
                key={item.slug}
                href={`/items/${item.slug}`}
                className="group bg-white rounded-2xl border border-gray-200/80 p-5 hover:border-[#00A651]/50 hover:shadow-md transition-all flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-medium text-gray-500">
                      {item.categoryIcon} {item.categoryLabel}
                    </span>
                    <span
                      className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: st.bgColor,
                        color: st.textColor,
                      }}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-gray-900 group-hover:text-[#007A3D] transition-colors">
                    {item.name}
                  </h2>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-600 pt-2 border-t border-gray-100">
                  <span className="font-medium">{item.channelShortLabel}</span>
                  <span className="text-[#007A3D] font-semibold group-hover:translate-x-0.5 transition-transform">
                    Guide →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
