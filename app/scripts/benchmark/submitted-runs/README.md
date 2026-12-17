# SG-RecycleBench-v1 Submitted Runs

Place validated JSON outputs produced by `npm run benchmark:run` in this folder to include additional models (e.g., OpenAI, Anthropic, Gemini, OpenRouter, raw zero-shot vs hybrid policy) on the public `binwhere.sg/benchmark` leaderboard.

## Quick start

```bash
# 1. Verify dataset and digests offline (zero network / zero cost)
cd app
npm run benchmark:run -- --dry-run

# 2. Run a model in raw zero-shot mode vs BinWhere hybrid policy mode
OPENROUTER_API_KEY=... npm run benchmark:run -- \
  --provider=openrouter \
  --model=openai/gpt-4.1-mini \
  --mode=raw \
  --suite=all-text \
  --input-cost-per-1m=0.40 \
  --output-cost-per-1m=1.60

OPENROUTER_API_KEY=... npm run benchmark:run -- \
  --provider=openrouter \
  --model=openai/gpt-4.1-mini \
  --mode=hybrid \
  --suite=all-text \
  --input-cost-per-1m=0.40 \
  --output-cost-per-1m=1.60

# 3. Copy the generated JSON into submitted-runs/ and rebuild the site snapshot
npm run benchmark:build-snapshot
npm run test:unit
```
