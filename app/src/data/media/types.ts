export interface MediaArticle {
  slug: string;
  title: string;
  seoTitle?: string;
  description: string;
  seoDescription?: string;
  date: string;
  dateModified?: string;
  dateDisplay: string;
  readingTime: string;
  tags: string[];
  content: string;
  faq: { question: string; answer: string }[];
}
