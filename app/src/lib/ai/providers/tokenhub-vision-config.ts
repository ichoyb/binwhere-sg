/**
 * Image classification model, instruction, and request contract.
 *
 * Kept separate from text config so vision model or parameter changes only
 * invalidate image release evidence, never text evidence.
 */

export const TOKENHUB_IMAGE_USER_INSTRUCTION =
  'Report the container facts in beverage_evidence for the single foreground object. Identify the product from its printed product text and physical form, never from the brand alone. Count physical containers, not loose wrapping; distinguish outer multipack packaging, including one container seen through multipack wrap, from one drink container. Use visible shape and material, and a readable capacity or visibly evident size; otherwise leave capacity unknown, which never excludes the container. Mark damage or contamination true only when observed. A readable 10¢ SG RETURN Deposit Mark printed on the drink container can fill an unknown shape or material; it never overrides known exclusions. Do not read or classify foreign deposit marks. Choose the channel by the container-category rules; the Return Point scans the barcode to decide acceptance.';

/**
 * Image classification reports container facts in one model call.
 *
 * Screened against four other image models on the sixteen hardest cases, two
 * samples each, on 2026-11-02, kimi-k3.1-pro was the only one with neither a wrong
 * channel nor a false return_point. It cannot answer without reasoning, so the vision
 * request bounds that reasoning rather than asking for none.
 *
 * This is its highspeed tier, at twice the price per token. On sixteen evaluation
 * photos, two interleaved rounds each (2026-11-06), both tiers answered 32/32 correctly
 * with identical decisions and token counts, but a highspeed call took p50 7.4s and
 * p90 8.9s against 14.4s and 17.4s, decoding at 91 tokens/s against 39.
 */
export const TOKENHUB_VISION_MODEL = 'kimi-k3.1-pro-highspeed';

/**
 * The vision model always reasons, so its request bounds that reasoning instead.
 *
 * TokenHub's Kimi guide (updated 2026-10-26) lists the K3 family as reasoning-only:
 * effort is low, high or max, the output cap is `max_completion_tokens`, the
 * temperature is fixed at 1.0 and `thinking` must not be sent. Sent anyway,
 * `thinking: {type:'disabled'}` is accepted and the reasoning then arrives inside
 * `content` (probed 2026-11-02), so this request carries neither `thinking` nor
 * `temperature`. Over 108 calls at low effort the model spent 35–252 reasoning
 * tokens and at most 658 output tokens in all; high effort spent 402–717 and took
 * up to 27s against the 30s attempt. The cap only stops a runaway chain-of-thought
 * from billing without end.
 */
export const TOKENHUB_VISION_REQUEST = {
  reasoning_effort: 'low',
  max_completion_tokens: 8192,
} as const;
