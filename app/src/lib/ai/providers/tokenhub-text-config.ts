/**
 * Text-only classification model and request contract.
 *
 * Kept separate from vision config so text model or parameter changes only
 * invalidate text release evidence, never image evidence.
 *
 * Replaced `hy3` (retiring on TokenHub on 2026-12-30) with GA `hy4-flash` on
 * 2026-12-09. Verified across 141 text evaluation calls (109 consumer + 32 BCRS,
 * 2026-12-09): `hy4-flash` enables thinking by default and honours
 * `thinking: { type: 'disabled' }` with `reasoning_tokens=0` and `finish=stop`
 * on 141/141 calls.
 */
export const TOKENHUB_TEXT_MODEL = 'hy4-flash';

/**
 * Text classification is asked to answer without a chain-of-thought.
 *
 * Reasoning tokens bill as output, consume max_tokens, and are the mechanism behind
 * every truncated-JSON defect this classifier has had — while contributing nothing
 * to answer quality here. `thinking` is the spelling TokenHub honours; logUsage
 * verifies `reasoning_tokens === 0` rather than trusting the send.
 */
export const TOKENHUB_THINKING_DISABLED = { type: 'disabled' } as const;

export const TOKENHUB_TEXT_REQUEST = {
  max_tokens: 1024,
  thinking: TOKENHUB_THINKING_DISABLED,
} as const;
