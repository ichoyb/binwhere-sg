import type { MetadataRoute } from 'next';
import { articles } from '@/data/media';
import { SEO_ITEMS } from '@/data/seo-items';
import { PLANNING_AREA_STATS } from '@/lib/planning-area-stats';

const BASE = 'https://binwhere.sg';

export default function sitemap(): MetadataRoute.Sitemap {
  const snapshotDate = new Date(PLANNING_AREA_STATS.snapshotGeneratedAt);
  const latestBlogDate = articles.reduce(
    (latest, article) => {
      const candidate = new Date(article.dateModified ?? article.date);
      return candidate > latest ? candidate : latest;
    },
    new Date('2026-09-04'),
  );

  const mediaArticles = articles.map((article) => ({
    url: `${BASE}/blog/${article.slug}`,
    lastModified: new Date(article.dateModified ?? article.date),
    changeFrequency: 'monthly' as const,
    priority: 0.75,
  }));

  const itemPages = SEO_ITEMS.map((item) => ({
    url: `${BASE}/items/${item.slug}`,
    lastModified: snapshotDate,
    changeFrequency: 'monthly' as const,
    priority: 0.75,
  }));

  const areaPages = PLANNING_AREA_STATS.areas.map((area) => ({
    url: `${BASE}/areas/${area.slug}`,
    lastModified: snapshotDate,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }));

  return [
    {
      url: BASE,
      lastModified: snapshotDate,
      changeFrequency: 'weekly' as const,
      priority: 1,
    },
    {
      url: `${BASE}/map`,
      lastModified: snapshotDate,
      changeFrequency: 'weekly' as const,
      priority: 0.95,
    },
    {
      url: `${BASE}/reports/singapore-recycling-access-2026`,
      lastModified: new Date('2026-12-18'),
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    },
    {
      url: `${BASE}/benchmark`,
      lastModified: new Date('2026-12-16'),
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    },
    {
      url: `${BASE}/mcp`,
      lastModified: new Date('2026-12-18'),
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    },
    {
      url: `${BASE}/items`,
      lastModified: snapshotDate,
      changeFrequency: 'weekly' as const,
      priority: 0.9,
    },
    {
      url: `${BASE}/areas`,
      lastModified: snapshotDate,
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    },
    {
      url: `${BASE}/blog`,
      lastModified: latestBlogDate,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      url: `${BASE}/privacy`,
      lastModified: new Date('2026-12-17'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${BASE}/support`,
      lastModified: new Date('2026-09-03'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${BASE}/data-license`,
      lastModified: new Date('2026-11-07'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    ...mediaArticles,
    ...areaPages,
    ...itemPages,
  ];
}
