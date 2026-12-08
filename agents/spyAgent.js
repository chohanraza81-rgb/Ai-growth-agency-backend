/**
 * SPY AGENT — Keyword Discovery
 * ─────────────────────────────────────────────────────────────
 * Input: seed keyword + country + niche
 * Output: Ranked keywords by opportunity score (volume / difficulty)
 */
import { findKeywords } from '../services/dataforseo.js';
import { logger } from '../config/logger.js';

export async function runSpyAgent(seed, country = 'US', niche = '') {
  logger.info({ seed, country, niche }, '🕵️  SPY Agent started');

  const keywords = await findKeywords(seed, country);

  // Score = volume / difficulty. Higher = easier to rank + more traffic.
  const scored = keywords
    .map((k) => ({
      ...k,
      opportunity: Number((k.volume / Math.max(k.difficulty, 1)).toFixed(2)),
    }))
    .sort((a, b) => b.opportunity - a.opportunity);

  logger.info(
    { count: scored.length, top: scored[0]?.keyword, country },
    '🕵️  SPY Agent done'
  );

  return {
    agent: 'spy',
    seed,
    niche,
    country,
    keywords: scored,
    recommended: scored[0] || null,
  };
}
