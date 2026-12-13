'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { APP_STORE_URL } from '@/lib/constants';
import {
  trackAppStoreClick,
  trackBlogCtaClick,
  type AppStorePlacement,
  type BlogCtaAction,
  type BlogCtaLocation,
} from '@/lib/analytics';

export function TrackedAppStoreLink({
  placement,
  className,
  children,
}: {
  placement: AppStorePlacement;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={APP_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackAppStoreClick(placement)}
      className={className}
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function TrackedBlogCtaLink({
  href = '/',
  location,
  action = 'open_app',
  articleSlug,
  className,
  children,
}: {
  href?: string;
  location: BlogCtaLocation;
  action?: BlogCtaAction;
  articleSlug?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={() => trackBlogCtaClick({ location, action, articleSlug })}
      className={className}
    >
      {children}
    </Link>
  );
}
