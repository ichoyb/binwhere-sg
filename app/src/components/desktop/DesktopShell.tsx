'use client';

import { type ReactNode, useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import LogoIcon from '@/components/shared/LogoIcon';
import { SITE_URL, SUPPORT_EMAIL } from '@binwhere/core';
import type { GeoDataCounts } from '@/lib/data-gov';
import { AppleIcon, ArrowUpRightIcon, TrackedAppStoreLink } from '@/components/site/TrackedLinks';

/* ── Animated counter hook ── */
function useAnimatedCounter(target: number, duration: number, active: boolean) {
  const [value, setValue] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!active) return;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(eased * target));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration, active]);

  return value;
}

/* ── Stats section ── */
interface Stat {
  target: number;
  label: string;
  suffix: string;
  prefix: string;
  color: string;
}

function StatCard({ stat, visible }: { stat: Stat; visible: boolean }) {
  const value = useAnimatedCounter(stat.target, 1_400, visible);

  return (
    <div className="stat-card text-center">
      <p className="text-4xl font-bold tracking-tight" style={{ color: stat.color }}>
        {stat.prefix}{value.toLocaleString('en-SG')}{stat.suffix}
      </p>
      <p className="mt-2 text-sm text-gray-400">{stat.label}</p>
    </div>
  );
}

function StatsSection({ dataCounts }: { dataCounts: GeoDataCounts }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const stats: Stat[] = [
    { target: dataCounts.recyclingBins, label: 'Blue Bins', suffix: '', prefix: '', color: '#0077B6' },
    { target: dataCounts.ewaste, label: 'E-Waste Points', suffix: '', prefix: '', color: '#00897B' },
    { target: dataCounts.textile, label: 'Textile Bins', suffix: '', prefix: '', color: '#D4A017' },
    { target: dataCounts.reuseChannels, label: 'Donation Points', suffix: '', prefix: '', color: '#8E24AA' },
    { target: dataCounts.returnPoints, label: 'Return Points', suffix: '', prefix: '', color: '#00A651' },
    { target: 3, label: 'AI Recognition', suffix: 's', prefix: '<', color: '#FFFFFF' },
  ];

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setVisible(true); },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="desktop-section border-t border-white/[0.06]">
      <div className="grid grid-cols-6 gap-6">
        {stats.map((stat) => (
          <StatCard key={stat.label} stat={stat} visible={visible} />
        ))}
      </div>
    </div>
  );
}

/* ── Steps section ── */
const STEPS = [
  {
    num: '01',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00A651" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2v11z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    ),
    title: 'Snap',
    desc: 'Take a photo or describe it — AI accepts both.',
  },
  {
    num: '02',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00A651" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 12l2 2 4-4" />
        <circle cx="12" cy="12" r="10" />
      </svg>
    ),
    title: 'Know',
    desc: 'BinWhere AI classifies the item and gives disposal instructions.',
  },
  {
    num: '03',
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00A651" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
    title: 'Go',
    desc: 'Navigate to the nearest recycling point in Singapore.',
  },
];

function StepsSection() {
  return (
    <div id="how-it-works" className="desktop-section border-t border-white/[0.06]">
      <h2 className="text-center text-2xl font-bold text-white mb-12">How It Works</h2>
      <div className="grid grid-cols-3 gap-12">
        {STEPS.map((step) => (
          <div key={step.num} className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/[0.06] mb-4">
              {step.icon}
            </div>
            <p className="text-xs font-mono text-nea-green/60 mb-1">{step.num}</p>
            <h3 className="text-lg font-semibold text-white">{step.title}</h3>
            <p className="mt-2 text-sm text-gray-400 leading-relaxed">{step.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── BCRS Announcement Bar (below nav, above hero) ── */
function BcrsAnnouncementBar({
  returnPointCount,
}: {
  returnPointCount: number;
}) {
  return (
    <Link
      href="/map?layer=return_point"
      className="block w-full bg-emerald-950/40 border-b border-emerald-400/10 hover:bg-emerald-950/60 transition-colors cursor-pointer"
    >
      <div className="max-w-[1200px] mx-auto px-12 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-xs font-semibold text-emerald-400/80 uppercase tracking-wider">BCRS</span>
          </div>
          <div className="flex flex-col gap-0.5 text-left">
            <span className="text-sm text-gray-200 font-medium">
              Beverage Container Return Scheme — S$0.10 refund per container
            </span>
            <span className="text-xs text-gray-500">
              {returnPointCount.toLocaleString('en-SG')} Return Points island-wide · Plastic & metal containers · 150ml – 3L · Deposit Mark required
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-emerald-400 shrink-0 ml-6">
          <span className="text-xs font-semibold">Open 3D BCRS Map</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </div>
      </div>
    </Link>
  );
}

function QRPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-2xl p-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <QRCodeSVG value={SITE_URL} size={180} />
        <p className="mt-4 text-sm font-medium text-gray-700">Scan to open on your phone</p>
        <p className="mt-1 text-xs text-gray-400">{SITE_URL}</p>
      </div>
    </div>
  );
}

/* ── Main DesktopShell ── */
export default function DesktopShell({
  children,
  dataCounts,
}: {
  children: ReactNode;
  dataCounts: GeoDataCounts;
}) {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [qrOpen, setQrOpen] = useState(false);
  const totalLocationCount = Object.values(dataCounts)
    .reduce((total, count) => total + count, 0);

  const openQR = useCallback(() => setQrOpen(true), []);
  const closeQR = useCallback(() => setQrOpen(false), []);

  return (
    <div className={isDesktop ? 'desktop-shell' : 'contents'}>
      {/* Nav */}
      {isDesktop && (
        <nav className="desktop-nav">
          <div className="max-w-[1200px] mx-auto px-12 w-full flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <LogoIcon size={28} />
              <span className="text-xl font-bold tracking-tight">
                <span className="text-emerald-400">Bin</span>
                <span className="text-sky-400">Where</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/map"
                className="px-3.5 py-2 text-sm font-semibold text-emerald-300 hover:text-emerald-200 border border-emerald-400/30 bg-emerald-500/10 rounded-lg hover:border-emerald-400/60 transition-colors"
              >
                3D Map
              </Link>
              <Link
                href="/items"
                className="px-3 py-2 text-sm text-gray-300 hover:text-white transition-colors"
              >
                Items
              </Link>
              <Link
                href="/areas"
                className="px-3 py-2 text-sm text-gray-300 hover:text-white transition-colors"
              >
                32 Areas
              </Link>
              <Link
                href="/reports/singapore-recycling-access-2026"
                className="px-3 py-2 text-sm text-gray-300 hover:text-white transition-colors"
              >
                2026 Report
              </Link>
              <Link
                href="/blog"
                className="px-3 py-2 text-sm text-gray-300 hover:text-white transition-colors"
              >
                Blog
              </Link>
              <button
                onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })}
                className="px-4 py-2 text-sm text-gray-400 hover:text-white border border-white/10 rounded-lg hover:border-white/20 transition-colors"
              >
                How It Works
              </button>
            </div>
          </div>
        </nav>
      )}

      {/* BCRS Announcement */}
      {isDesktop && (
        <BcrsAnnouncementBar
          returnPointCount={dataCounts.returnPoints}
        />
      )}

      {/* Hero — keep children at a stable tree position so crossing 1024px never remounts the app */}
      <section className={isDesktop ? 'desktop-hero' : 'contents'}>
        {isDesktop && (
          <div className="desktop-hero-text">
            <p className="text-sm font-medium text-nea-green tracking-wide uppercase mb-4">Singapore&apos;s AI Recycling Guide</p>
            <h1 className="text-5xl font-bold text-white leading-tight tracking-tight">
              Snap a photo.<br />
              AI shows how to recycle.<br />
              Find nearest bin.
            </h1>
            <p className="mt-6 text-base text-gray-400 leading-relaxed">
              BinWhere AI identifies your item in seconds — with disposal guidance and navigation to {totalLocationCount.toLocaleString('en-SG')} recycling points across Singapore.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {['BinWhere AI', '~3s Text Recognition', '4 Languages'].map((tag) => (
                <span key={tag} className="border border-white/15 text-xs text-gray-400 rounded-full px-3 py-1">{tag}</span>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/map"
                className="inline-flex items-center justify-center min-h-[52px] px-6 py-3 bg-[#007A3D] text-white font-semibold rounded-xl hover:bg-[#065F46] transition-colors"
              >
                Explore 3D Map
              </Link>
              <TrackedAppStoreLink
                placement="desktop_hero"
                className="group inline-flex items-center gap-2 min-h-[52px] px-5 py-3 border border-white/25 bg-white/[0.06] text-white font-semibold rounded-xl hover:border-white/45 hover:bg-white/[0.12] transition-colors"
              >
                <AppleIcon size={18} />
                <span>App Store</span>
                <ArrowUpRightIcon size={15} className="text-gray-300 group-hover:text-white transition-colors" />
              </TrackedAppStoreLink>
              <button
                onClick={openQR}
                className="min-h-[52px] px-4 py-3 text-sm text-gray-300 hover:text-white font-medium rounded-xl border border-white/10 hover:border-white/25 transition-colors"
              >
                QR for Phone
              </button>
            </div>
          </div>
        )}

        {/* Phone frame */}
        <div className={isDesktop ? 'phone-frame' : 'contents'}>
          <div className={isDesktop ? 'phone-screen' : 'contents'}>
            {children}
          </div>
        </div>
      </section>

      {/* Stats */}
      {isDesktop && <StatsSection dataCounts={dataCounts} />}

      {/* Steps */}
      {isDesktop && <StepsSection />}

      {/* Footer */}
      {isDesktop && (
        <footer className="desktop-section border-t border-white/[0.06] !py-12">
          {/* Resources — 4 card grid */}
          <div className="grid grid-cols-4 gap-4 mb-10">
            {[
              { href: '/blog', title: 'Blog', desc: 'Recycling tips & guides', color: '#00A651',
                icon: 'M4 4h16v16H4zM8 2v4M16 2v4M4 10h16' },
              { href: 'https://www.nea.gov.sg', title: 'NEA', desc: 'National Environment Agency', color: '#0077B6', external: true,
                icon: 'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6' },
              { href: 'https://data.gov.sg', title: 'data.gov.sg', desc: 'Open data source', color: '#8E24AA', external: true,
                icon: 'M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7c0-2-1-3-3-3H7c-2 0-3 1-3 3zM9 12h6M9 16h3' },
              { href: 'https://returnright.sg', title: 'Return Right', desc: 'BCRS scheme operator', color: '#00897B', external: true,
                icon: 'M4 12a8 8 0 0113.86-5.66M20 12a8 8 0 01-13.86 5.66M17 3v4h-4M7 21v-4h4M12 8v8m-3-4h6' },
            ].map((r) => (
              <a
                key={r.title}
                href={r.href}
                {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="group rounded-2xl bg-white/[0.03] p-5 hover:bg-white/[0.06] transition-all duration-200 cursor-pointer"
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center mb-3"
                  style={{ backgroundColor: `${r.color}15` }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={r.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d={r.icon} />
                  </svg>
                </div>
                <p className="text-sm font-medium text-gray-300 group-hover:text-white transition-colors">{r.title}</p>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">{r.desc}</p>
              </a>
            ))}
          </div>

          {/* Brand + Connect */}
          <div className="flex items-center justify-between pt-8">
            <div className="flex items-center gap-3">
              <LogoIcon size={20} />
              <div>
                <span className="text-base font-bold tracking-tight">
                  <span className="text-emerald-400">Bin</span>
                  <span className="text-sky-400">Where</span>
                </span>
                <p className="text-xs text-gray-600">Singapore&apos;s AI recycling guide</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <a href="https://github.com/ichoyb/binwhere-sg" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-white transition-colors" aria-label="GitHub">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
              </a>
              <a href="https://x.com/ichoyb" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-white transition-colors" aria-label="X">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              </a>
              <a href="https://www.linkedin.com/in/yuboinsg/" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-white transition-colors" aria-label="LinkedIn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
              </a>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-gray-600 hover:text-white transition-colors" aria-label="Email">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 4L12 13 2 4"/></svg>
              </a>
            </div>
          </div>

          {/* Copyright + legal */}
          <div className="mt-6 pt-4 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-6 text-sm text-gray-400">
            <p>&copy; {new Date().getFullYear()} BinWhere</p>
            <nav className="flex items-center gap-4" aria-label="Legal">
              <a href="/privacy" className="hover:text-white transition-colors">Privacy Policy</a>
              <a href="/support" className="hover:text-white transition-colors">Support</a>
              <a href="/data-license" className="hover:text-white transition-colors">Data Licences</a>
            </nav>
          </div>
        </footer>
      )}

      {/* QR Popup */}
      {isDesktop && <QRPopup open={qrOpen} onClose={closeQR} />}
    </div>
  );
}
