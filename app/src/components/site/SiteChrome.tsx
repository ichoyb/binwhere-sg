import Link from 'next/link';
import { SUPPORT_EMAIL } from '@binwhere/core';
import { TrackedAppStoreLink } from '@/components/site/TrackedLinks';

/**
 * Header and footer shared by every content page (blog, privacy, support).
 *
 * The web app itself has no chrome; these pages need one so that a visitor
 * arriving from a store listing or a search result can find the way back to
 * the app and to the legal pages the store listing points at.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="media-page min-h-screen bg-[#F5F7FA]">
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-gray-200">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            {/* This bundled logo intentionally bypasses the blocked /_next/image endpoint. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/binwhere-logo.png" alt="BinWhere" width={24} height={24} />
            <span className="text-lg font-bold tracking-tight">
              <span className="text-[#00A651]">Bin</span>
              <span className="text-[#0077B6]">Where</span>
            </span>
          </Link>
          <nav className="flex items-center gap-2.5 sm:gap-4 whitespace-nowrap">
            <Link
              href="/blog"
              className="text-sm font-medium text-gray-600 hover:text-[#065F46] transition-colors"
            >
              Blog
            </Link>
            <TrackedAppStoreLink
              placement="site_header"
              className="text-sm font-medium text-[#065F46] hover:underline transition-colors"
            >
              iPhone App
            </TrackedAppStoreLink>
            <Link
              href="/"
              className="text-sm px-3 sm:px-3.5 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:border-[#00A651] hover:text-[#065F46] transition-colors"
            >
              <span className="hidden sm:inline">Open </span>Web App
            </Link>
          </nav>
        </div>
      </header>

      <main>{children}</main>

      <footer className="border-t border-gray-200 bg-white">
        <div className="max-w-[960px] mx-auto px-6 py-10">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {/* This bundled logo intentionally bypasses the blocked /_next/image endpoint. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/binwhere-logo.png" alt="BinWhere" width={20} height={20} />
              <span className="text-sm font-bold tracking-tight">
                <span className="text-[#00A651]">Bin</span>
                <span className="text-[#0077B6]">Where</span>
              </span>
            </div>
            <nav className="flex flex-wrap items-center justify-center gap-4 text-sm text-gray-600" aria-label="Site">
              <TrackedAppStoreLink placement="site_footer" className="hover:text-[#065F46] transition-colors">
                Download iPhone App
              </TrackedAppStoreLink>
              <Link href="/privacy" className="hover:text-[#065F46] transition-colors">Privacy Policy</Link>
              <Link href="/support" className="hover:text-[#065F46] transition-colors">Support</Link>
              <Link href="/data-license" className="hover:text-[#065F46] transition-colors">Data Licences</Link>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-[#065F46] transition-colors">Contact</a>
            </nav>
          </div>
          <p className="mt-4 text-sm text-gray-500 text-center sm:text-left">
            &copy; {new Date().getFullYear()} BinWhere. Data sourced from NEA &amp; data.gov.sg under the{' '}
            <a href="https://data.gov.sg/open-data-licence" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#00A651] transition-colors">Singapore Open Data Licence</a>.
          </p>
        </div>
      </footer>
    </div>
  );
}
