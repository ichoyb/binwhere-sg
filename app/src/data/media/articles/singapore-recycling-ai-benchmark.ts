import type { MediaArticle } from '../types';

export const singaporeRecyclingAiBenchmark: MediaArticle = {
  slug: 'singapore-recycling-ai-benchmark',
  title: 'SG-RecycleBench-v1: Why Raw LLMs Fail Singapore’s Recycling & BCRS Rules',
  seoTitle: 'Singapore Recycling AI Benchmark & Evals',
  description:
    'Why raw LLMs miss Singapore S$0.10 BCRS and NEA recycling rules—and how SG-RecycleBench-v1 tests accuracy, safety, and latency.',
  date: '2026-12-16',
  dateModified: '2026-12-16',
  dateDisplay: 'December 16, 2026',
  readingTime: '8 min read',
  tags: ['AI', 'Benchmark', 'BCRS', 'Singapore'],
  faq: [
    {
      question: 'What is SG-RecycleBench-v1?',
      answer:
        'SG-RecycleBench-v1 is BinWhere’s open-source (Apache-2.0) evaluation suite covering 250 real Singapore recycling scenarios: 109 consumer NEA text cases, 32 four-language (English, Chinese, Malay, Tamil) BCRS cases, 30 local hawker and supermarket failure traps, and 79 SHA-256 pinned real-world BCRS photographs.',
    },
    {
      question: 'Why do general-purpose LLMs get Singapore recycling rules wrong?',
      answer:
        'Most frontier models are trained heavily on US and European municipal guides. As a result, they often treat glass beer bottles as BCRS-eligible, route power banks to household battery bins instead of regulated ICT e-waste, advise crushing cans (which voids Singapore’s S$0.10 RVM scan), or miss local exclusions like styrofoam and Milo cartons.',
    },
    {
      question: 'How does BinWhere’s hybrid architecture fix LLM hallucinations?',
      answer:
        'Instead of letting the LLM directly decide whether a drink container qualifies for a S$0.10 refund, BinWhere asks the model to extract structured physical facts (form, material, volume range, damage, contamination). A deterministic TypeScript policy engine in @binwhere/core then applies NEA and BCRS rules and generates all refund instructions.',
    },
    {
      question: 'Can I run SG-RecycleBench-v1 on OpenAI, Anthropic, Gemini, fal.ai, or OpenRouter models?',
      answer:
        'Yes. The open CLI runner in ichoyb/binwhere-sg supports OpenAI, Anthropic, Gemini, fal.ai (OpenRouter gateway), OpenRouter, and TokenHub in both raw zero-shot mode (--mode=raw) and BinWhere hybrid policy mode (--mode=hybrid), stamping each run with the exact SHA-256 dataset digest.',
    },
  ],
  content: `
<p>Most AI recycling demos look impressive for five seconds—until you hand them a crushed 325ml 100PLUS can, a Milo 200ml packet drink, a swollen power bank, or a Tiger Beer glass bottle in Singapore.</p>

<p>That gap between a chat prompt wrapper and a dependable civic tool is why we are opening <strong>SG-RecycleBench-v1</strong>: our Apache-2.0 evaluation benchmark covering <strong>250 Singapore recycling scenarios</strong> across NEA Blue Bin rules, the <strong>S$0.10 Beverage Container Return Scheme (BCRS)</strong>, ALBA e-waste Extended Producer Responsibility (EPR) categories, and four official languages (English, 中文, Bahasa Melayu, and தமிழ்).</p>

<p>Explore the live verified leaderboard and 30 interactive failure traps on our <a href="/benchmark">Singapore Recycling AI Benchmark page</a>.</p>

<h2 id="frontier-showdown">What Happened When We Tested GPT-6.3 Astra, Claude Opus 5.5, and Gemini 4 Neon</h2>

<p>We ran three of the strongest frontier models alongside BinWhere’s lightweight production text model (<code>hy4-flash</code>) on our 30-item <strong>Singapore Local Trap Pack</strong>—first as a fair <strong>Raw Zero-Shot</strong> prompt (scored purely on channel, status, <code>item_kind</code>, and safety, with zero formatting gotchas), and then through <strong>BinWhere’s Hybrid Policy Engine</strong>:</p>

<ul>
  <li><strong><code>openai/gpt-6.3-astra</code>:</strong> <strong>83.3%</strong> raw (2 unsafe diversions, 1 false BCRS return point, 4.58s p50) &rarr; <strong>100% (30/30)</strong> hybrid (0 unsafe, 0 false BCRS, 4.34s p50, US$12.88/1k calls).</li>
  <li><strong><code>anthropic/claude-opus-5.5</code>:</strong> <strong>80.0%</strong> raw (3 unsafe diversions, 1 false BCRS return point, 6.53s p50) &rarr; <strong>100% (30/30)</strong> hybrid (0 unsafe, 0 false BCRS, 4.61s p50, US$34.29/1k calls).</li>
  <li><strong><code>google/gemini-4-neon</code>:</strong> <strong>83.3%</strong> raw (1 unsafe diversion, 1 false BCRS return point, 8.35s p50) &rarr; <strong>96.7% (29/30)</strong> hybrid (0 unsafe, 0 false BCRS, 10.66s p50, US$32.26/1k calls).</li>
  <li><strong><code>hy4-flash</code> (BinWhere production):</strong> <strong>73.3%</strong> raw (3 unsafe diversions, 1 false BCRS return point) &rarr; <strong>100% (30/30)</strong> hybrid (<strong>0 unsafe, 0 false BCRS, fastest at 3.75s p50</strong>).</li>
</ul>

<p>The failure patterns were remarkably consistent across all three frontier labs when prompted raw:</p>

<ul>
  <li><strong>3 of 3 frontier models</strong> routed a <strong>used Nespresso aluminium coffee capsule</strong> to a <strong>S$0.10 BCRS Return Point</strong> (guaranteed rejection at Singapore reverse vending machines).</li>
  <li><strong>3 of 3 frontier models</strong> sent a <strong>burnt-out incandescent light bulb</strong> to <strong>general waste</strong> instead of Singapore’s lighting collection network.</li>
  <li><strong>GPT-6.3 Astra and Claude Opus 5.5</strong> sent a <strong>10,000mAh power bank</strong> to a household <strong>battery bin</strong> instead of regulated ICT e-waste under NEA/ALBA EPR rules.</li>
  <li><strong>Claude Opus 5.5</strong> routed a <strong>half-full tin of leftover liquid wall paint</strong> to <strong>general waste</strong> instead of hazardous special handling; <strong>Gemini 4 Neon</strong> sent a <strong>half-finished bubble tea cup with pearls</strong> into the <strong>Blue Bin</strong>.</li>
  <li><strong>3 of 3 frontier models</strong> misrouted clean Uniqlo T-shirts away from Singapore’s dedicated textile network and misclassified prescription spectacles under bags &amp; accessories instead of NEA’s household goods category.</li>
</ul>

<p>The takeaway is clear: in compliance-heavy local domains, <strong>a fast budget model paired with a deterministic domain policy engine beats raw frontier models on accuracy, safety, latency, and cost simultaneously</strong>.</p>

<h2 id="why-flat-accuracy-lies">Why Flat Accuracy Lies in Compliance Domains</h2>

<p>If an AI gets 92% overall accuracy on household recycling, it sounds good—until you inspect the remaining 8%:</p>

<ul>
  <li><strong>Dangerous misroutings (Unsafe Diversions):</strong> Telling someone to toss a burnt-out incandescent bulb into general waste, drop a lithium power bank into a battery-only slot (ALBA classifies power banks as regulated ICT e-waste), or put leftover liquid paint in a Blue Bin.</li>
  <li><strong>False S$0.10 refund promises (False Return Points):</strong> Sending a resident to queue at a Return Right reverse vending machine with a Milo Tetra Pak carton, a glass beer bottle, a crushed aluminium can, or a 100ml Yakult bottle—none of which qualify under BCRS.</li>
  <li><strong>Oversized e-waste mistakes:</strong> Directing a broken air conditioner or electric kick scooter (PMD) to a small-bin ICT drop-off instead of ALBA doorstep collection.</li>
  <li><strong>Local copy drift:</strong> Writing bare <code>$0.10</code> instead of Singapore-dollar <code>S$0.10</code>, or recommending the Blue Bin inside an uncertain <code>not_sure</code> response.</li>
</ul>

<p>Because these mistakes carry real physical consequences, BinWhere’s release gate is deliberately asymmetric: <strong>0 unsafe diversions</strong>, <strong>0 false BCRS return points</strong>, <strong>0 large-appliance/PMD bin misroutings</strong>, and <strong>0 provider errors</strong>.</p>

<h2 id="four-engineering-lessons">Four Non-Wrapper AI Engineering Lessons</h2>

<h3>1. Separate Physical Fact Extraction from Policy Decisions</h3>

<p>In BinWhere, the LLM never owns the final BCRS refund decision or statutory copy. Instead, the model reports structured container observations (<code>beverage_evidence</code>: product type, container count, shape, material, visible volume range, observed crushing or contamination, and explicit text exclusions).</p>

<p>A deterministic TypeScript policy engine in <code>packages/core/src/next-action.ts</code> (<code>applyBeverageActionPolicy</code>) then enforces the official priority order: contamination overrides damage; crushing, out-of-range volume (&lt;150ml or &gt;3L), glass, cartons, and foreign purchases exclude a container from <code>return_point</code> and route clean items to <code>blue_bin</code>. The application—not the LLM—generates all S$0.10 qualification wording across all four languages.</p>

<h3>2. Taming Fixed-Temperature Vision Models with Early-Abort Voting</h3>

<p>Many modern reasoning vision models fix <code>temperature = 1.0</code>. On ambiguous tight crops (such as a short coffee can), a single call can oscillate between two high-confidence answers across retries.</p>

<p>Rather than hiding behind prompt tweaks, BinWhere launches <strong>three parallel samples</strong> on <code>kimi-k3.1-pro-highspeed</code> and settles immediately as soon as any two agree on the actionable decision tuple (<code>status/channel/next_action/item_kind</code>), aborting the third request in flight to save latency and tokens. If no majority emerges, it safely falls back to <code>not_sure</code>. Across all 79 real-world BCRS image cases (including 6 pixel-reviewed holdouts), this achieved <strong>79/79 exact accuracy</strong> and <strong>45/45 return-point recall</strong> with a <strong>6.52s p50 latency</strong>.</p>

<h3>3. Enforce Explicit Token and Finish-Reason Contracts</h3>

<p>Silent vendor defaults are a hidden source of production outages. On reasoning-capable text models, hidden chain-of-thought tokens bill as output and silently consume <code>max_tokens</code>, truncating JSON mid-object. When we upgraded BinWhere’s text classifier from <code>hy3</code> to <code>hy4-flash</code>, we explicitly passed <code>thinking: { type: 'disabled' }</code>, verified <code>reasoning_tokens === 0</code> and <code>finish_reason === 'stop'</code> on 141/141 calls, and cut median text latency by <strong>42%</strong> (from <strong>3.91s down to 2.28s</strong>) while keeping <strong>109/109</strong> consumer text and <strong>32/32</strong> four-language BCRS accuracy at 100%.</p>

<h3>4. Respect Photo Copyright Without Sacrificing Reproducibility</h3>

<p>Real-world BCRS photos (cans held at machines, foreign marks, multipack wraps) often come from Singapore news publications. Redistributing those images in a git repository would violate publisher copyright. Instead, our evaluation manifest pins each source URL, crop rectangle, and <strong>SHA-256 digest</strong>, plus enforces a 0.995 perceptual near-duplicate check before any model call. Anyone can reproduce the exact bytes locally via <code>npm run fixtures:prefetch</code> without BinWhere re-hosting third-party photos.</p>

<h2 id="what-is-in-benchmark">What Is Inside SG-RecycleBench-v1</h2>

<ul>
  <li><strong>Consumer Text Suite (109 cases):</strong> Standard, tricky, and adversarial everyday items across all NEA channels plus <code>item_kind</code> routing for e-waste and donations.</li>
  <li><strong>BCRS 4-Language Suite (32 cases):</strong> Parallel scenarios in English, 中文, Bahasa Melayu, and தமிழ் verifying S$0.10 rules, cross-border exclusions, and language retention.</li>
  <li><strong>SG Local Trap Pack (30 cases):</strong> Hyper-local Singapore traps—Milo packets vs tins vs foil pouches, Kopi-O dabao bags, Yeo’s cartons, crushed Coke cans, JB-bought drinks, Bak Kwa greasy paper bags, broken HDB aircons, and PMDs.</li>
  <li><strong>BCRS Real-Photo Manifest (79 cases / 75 SHA-256 sources):</strong> Multi-container scenes, obscured labels, foreign deposit marks, damaged cans, and non-beverage distractors.</li>
</ul>

<h2 id="run-it-yourself">Run Your Own Model: Raw vs Hybrid</h2>

<p>Our open CLI runner lets you test any OpenAI, Anthropic, Gemini, fal.ai, OpenRouter, or TokenHub model side-by-side in <code>--mode=raw</code> (zero-shot) vs <code>--mode=hybrid</code> (model fact extraction + BinWhere’s deterministic policy engine). Visit the <a href="/benchmark">interactive AI Benchmark page</a> to inspect the verified runs, explore all 30 Singapore failure traps, and get the CLI commands.</p>
`,
};
