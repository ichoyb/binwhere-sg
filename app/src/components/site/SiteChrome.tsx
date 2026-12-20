import Link from 'next/link';
import { AppleIcon, CameraIcon, TrackedAppStoreLink } from '@/components/site/TrackedLinks';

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
          <nav className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap">
            <Link
              href="/map"
              className="text-sm font-semibold text-[#0077B6] hover:text-[#005f92] px-2 py-2 transition-colors"
            >
              3D Map
            </Link>
            <Link
              href="/items"
              className="hidden sm:inline text-sm font-medium text-gray-600 hover:text-[#065F46] px-2 py-2 transition-colors"
            >
              Items
            </Link>
            <Link
              href="/areas"
              className="hidden sm:inline text-sm font-medium text-gray-600 hover:text-[#065F46] px-2 py-2 transition-colors"
            >
              Areas
            </Link>
            <Link
              href="/reports/singapore-recycling-access-2026"
              className="hidden md:inline text-sm font-medium text-gray-600 hover:text-[#065F46] px-2 py-2 transition-colors"
            >
              2026 Report
            </Link>
            <Link
              href="/benchmark"
              className="hidden md:inline text-sm font-medium text-gray-600 hover:text-[#065F46] px-2 py-2 transition-colors"
            >
              AI Benchmark
            </Link>
            <Link
              href="/blog"
              className="text-sm font-medium text-gray-600 hover:text-[#065F46] px-2 py-2 transition-colors"
            >
              Blog
            </Link>
            <TrackedAppStoreLink
              placement="site_header"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-2 rounded-full bg-[#0F172A] text-white text-sm font-medium hover:bg-[#1E293B] transition-colors"
            >
              <AppleIcon size={15} />
              <span>
                <span className="hidden sm:inline">iPhone </span>App
              </span>
            </TrackedAppStoreLink>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 py-2 rounded-full border border-[#00A651]/30 bg-[#E8F8EF] text-[#065F46] text-sm font-semibold hover:bg-[#007A3D] hover:text-white hover:border-[#007A3D] transition-colors"
            >
              <CameraIcon size={15} />
              <span>
                <span className="hidden sm:inline">Open </span>Web
              </span>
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
              <Link href="/map" className="hover:text-[#065F46] transition-colors">3D Map</Link>
              <Link href="/items" className="hover:text-[#065F46] transition-colors">Items Guide</Link>
              <Link href="/areas" className="hover:text-[#065F46] transition-colors">32 Areas</Link>
              <Link href="/reports/singapore-recycling-access-2026" className="hover:text-[#065F46] transition-colors">2026 Report</Link>
              <Link href="/benchmark" className="hover:text-[#065F46] transition-colors">AI Benchmark</Link>
              <Link href="/mcp" className="hover:text-[#065F46] transition-colors">MCP Server</Link>
              <TrackedAppStoreLink placement="site_footer" className="hover:text-[#065F46] transition-colors">
                Download iPhone App
              </TrackedAppStoreLink>
              <Link href="/privacy" className="hover:text-[#065F46] transition-colors">Privacy Policy</Link>
              <Link href="/support" className="hover:text-[#065F46] transition-colors">Support</Link>
              <Link href="/data-license" className="hover:text-[#065F46] transition-colors">Data Licences</Link>
              <Link href="/support#contact" className="hover:text-[#065F46] transition-colors">Contact</Link>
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
