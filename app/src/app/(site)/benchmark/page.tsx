import type { Metadata } from 'next';
import Link from 'next/link';
import BenchmarkExplorer from '@/components/benchmark/BenchmarkExplorer';
import { BENCHMARK_SNAPSHOT } from '@/lib/benchmark-data';
import { ArrowUpRightIcon, CameraIcon } from '@/components/site/TrackedLinks';

const BENCHMARK_URL = 'https://binwhere.sg/benchmark';
const PUBLIC_REPO_URL = 'https://github.com/ichoyb/binwhere-sg';

export const metadata: Metadata = {
  title: 'Singapore Recycling AI Benchmark',
  description:
    'Open evaluation suite (SG-RecycleBench-v1) testing LLMs on 250 Singapore NEA, 4-language S$0.10 BCRS, e-waste safety, and local hawker recycling traps.',
  openGraph: {
    title: 'SG-RecycleBench-v1: Singapore Recycling AI Benchmark — BinWhere',
    description:
      'BinWhere scores 100% (250/250) with zero safety violations vs. 80–83% for bare frontier models on Singapore NEA & S$0.10 BCRS recycling rules.',
    url: BENCHMARK_URL,
    siteName: 'BinWhere',
    type: 'article',
    publishedTime: '2026-12-16',
    images: [{ url: 'https://binwhere.sg/icons/icon-512.png', width: 512, height: 512, alt: 'BinWhere' }],
  },
  twitter: {
    card: 'summary',
    title: 'Singapore Recycling AI Benchmark (SG-RecycleBench-v1)',
    description:
      'BinWhere scores 100% (250/250) with 0 safety violations vs. 80–83% for bare GPT-6.3, Claude Opus 5.5, and Gemini 4 Neon.',
    images: ['https://binwhere.sg/icons/icon-512.png'],
  },
  alternates: {
    canonical: BENCHMARK_URL,
  },
};

const ARCHITECTURE_PILLARS = [
  {
    index: '01',
    title: 'Facts vs. Policy',
    body: 'Models extract physical container facts; deterministic @binwhere/core rules decide BCRS S$0.10 eligibility.',
  },
  {
    index: '02',
    title: '3-Sample Early-Abort Voting',
    body: 'Vision runs 3 parallel samples, settles on the first 2 that agree, and aborts the 3rd in flight.',
  },
  {
    index: '03',
    title: 'Strict Token Contracts',
    body: 'Disables hidden thinking tokens on text models and rejects any completion where finish_reason !== "stop".',
  },
  {
    index: '04',
    title: 'Zero-Tolerance Safety Gates',
    body: 'Enforces 0 hazardous/e-waste misroutings, 0 false S$0.10 refunds, and 0 bare "$0.10" strings across 4 languages.',
  },
] as const;

export default function BenchmarkPage() {
  const {
    suiteCounts,
    entries,
    rawVsHybridPairs,
    caseVerdicts,
    spotlightCases,
    datasetDigests,
    imageManifest,
  } = BENCHMARK_SNAPSHOT;

  const hy4Pair = rawVsHybridPairs.find((p) => p.model === 'hy4-flash');
  const frontierPairs = rawVsHybridPairs.filter((p) => p.model !== 'hy4-flash');
  const rawMinPct = frontierPairs.length > 0
    ? Math.round(Math.min(...frontierPairs.map((p) => p.rawExactAccuracy)) * 100)
    : 80;
  const rawMaxPct = frontierPairs.length > 0
    ? Math.round(Math.max(...frontierPairs.map((p) => p.rawExactAccuracy)) * 100)
    : 83;

  const datasetSchema = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'SG-RecycleBench-v1: Singapore Recycling AI Benchmark',
    description: metadata.description,
    url: BENCHMARK_URL,
    version: BENCHMARK_SNAPSHOT.benchmarkVersion,
    license: 'https://www.apache.org/licenses/LICENSE-2.0',
    creator: {
      '@type': 'Organization',
      name: 'BinWhere',
      url: 'https://binwhere.sg',
    },
    datePublished: '2026-12-16',
    measurementTechnique:
      'Asymmetric safety-gated classification evaluation comparing bare zero-shot LLM prompts against hybrid fact-extraction plus deterministic NEA/BCRS policy execution.',
    distribution: [
      {
        '@type': 'DataDownload',
        encodingFormat: 'application/json',
        contentUrl: `${PUBLIC_REPO_URL}/tree/master/app/scripts/benchmark`,
      },
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://binwhere.sg' },
      { '@type': 'ListItem', position: 2, name: 'AI Benchmark', item: BENCHMARK_URL },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <article className="bg-white">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
          {/* Header */}
          <header className="mb-8">
            <p className="text-xs font-mono uppercase tracking-widest text-[#007A3D] font-semibold">
              {BENCHMARK_SNAPSHOT.benchmarkVersion} &middot; Apache-2.0
            </p>
            <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight">
              Singapore Recycling AI Benchmark
            </h1>
            <p className="mt-2 text-base text-gray-500">
              {suiteCounts.totalCases} NEA Blue Bin, S$0.10 BCRS, and ALBA e-waste cases — accuracy, safety, and latency.
            </p>
          </header>

          {/* Primary 100% Hero Scorecard */}
          <section
            aria-label="BinWhere 100% benchmark headline result"
            className="mb-12 rounded-lg bg-[#0F172A] text-white p-6 sm:p-7"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7">
                <p className="text-xs font-mono uppercase tracking-widest text-[#4ADE80]">
                  BinWhere Production Stack
                </p>
                <div className="mt-1.5 flex items-baseline gap-3">
                  <span className="text-5xl sm:text-6xl font-bold tracking-tight tabular-nums text-white">
                    100%
                  </span>
                  <span className="text-base font-mono text-slate-300">
                    {suiteCounts.totalCases} / {suiteCounts.totalCases} passed
                  </span>
                </div>
                <p className="mt-3 text-xs font-mono text-slate-400">
                  109 Consumer &middot; 32 BCRS 4-Lang &middot; 79 Photos &middot; 30 SG Traps
                </p>
              </div>

              <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-700/80 pt-4 lg:pt-0 lg:pl-7 space-y-2.5 text-sm">
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400">BinWhere (hy4-flash)</span>
                  <span className="font-mono font-bold text-[#4ADE80] tabular-nums">
                    100% &middot; {hy4Pair ? `${(hy4Pair.hybridP50Ms / 1000).toFixed(2)}s` : '3.75s'}
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400">Bare Frontier Models</span>
                  <span className="font-mono font-semibold text-amber-300 tabular-nums">
                    {rawMinPct}–{rawMaxPct}%
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400">Unsafe / False BCRS</span>
                  <span className="font-mono font-bold text-white tabular-nums">0 / 0</span>
                </div>
                <div className="pt-2 flex flex-wrap gap-5 text-xs font-semibold">
                  <Link
                    href="/blog/singapore-recycling-ai-benchmark"
                    className="inline-flex items-center gap-1 text-white hover:text-[#4ADE80] transition-colors"
                  >
                    Engineering Report
                    <ArrowUpRightIcon size={13} />
                  </Link>
                  <a
                    href={`${PUBLIC_REPO_URL}/tree/master/app/scripts/benchmark`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
                  >
                    GitHub
                    <ArrowUpRightIcon size={13} />
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Comparison, Leaderboard & Case Verdicts */}
          <BenchmarkExplorer
            entries={entries}
            rawVsHybridPairs={rawVsHybridPairs}
            caseVerdicts={caseVerdicts}
            spotlightCases={spotlightCases}
          />

          {/* Compact 2x2 Architecture Invariants */}
          <section aria-labelledby="architecture-heading" className="mt-14 pt-8 border-t border-gray-200">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="architecture-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
                How BinWhere Hits 100%
              </h2>
              <Link
                href="/blog/singapore-recycling-ai-benchmark"
                className="text-xs font-semibold text-[#007A3D] hover:underline inline-flex items-center gap-1"
              >
                Full write-up
                <ArrowUpRightIcon size={13} />
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
              {ARCHITECTURE_PILLARS.map((pillar) => (
                <div key={pillar.index} className="border-t border-gray-200 pt-3">
                  <p className="text-sm font-bold text-[#0F172A]">
                    <span className="font-mono text-xs text-[#007A3D] mr-2">{pillar.index}</span>
                    {pillar.title}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">{pillar.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Compact Reproduce Section */}
          <section aria-labelledby="reproduce-heading" className="mt-14 pt-8 border-t border-gray-200">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="reproduce-heading" className="text-lg font-bold text-[#0F172A] tracking-tight">
                Reproduce Locally
              </h2>
              <span className="text-xs font-mono text-gray-400">
                SHA-256 {datasetDigests.sgLocalDigest.slice(0, 12)} &middot; {imageManifest.uniqueSources} pinned photo URLs
              </span>
            </div>

            <pre className="mt-3 rounded-lg bg-[#0F172A] text-slate-100 p-4 text-xs overflow-x-auto leading-relaxed">
              <code>{`cd app
npm run benchmark:run -- --dry-run
OPENROUTER_API_KEY=... npm run benchmark:run -- --provider=openrouter --model=openai/gpt-6.3-astra --mode=raw --suite=sg-local`}</code>
            </pre>
          </section>

          {/* Minimal Bottom CTA */}
          <div className="mt-12 pt-6 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm font-semibold text-[#0F172A]">
              Try BinWhere live — no sign-in required.
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/"
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-md bg-[#007A3D] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors"
              >
                <CameraIcon size={15} />
                Open Classifier
              </Link>
              <Link
                href="/map"
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-md border border-gray-300 bg-white text-[#0F172A] text-sm font-semibold hover:border-gray-900 transition-colors"
              >
                3D Map
              </Link>
            </div>
          </div>
        </div>
      </article>
    </>
  );
}
