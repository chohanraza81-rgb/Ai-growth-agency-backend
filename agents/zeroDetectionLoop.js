/**
 * ZERO-DETECTION LOOP
 * ─────────────────────────────────────────────────────────────
 * Loops: Draft → scan with Originality.ai → rewrite if AI >10% → repeat.
 * Caps: MAX_DETECTION_LOOPS (default 5) + MAX_COST_PER_ARTICLE_USD ($0.15).
 * If both fail → flag for manual review (status: needs_review).
 */
import { scanText } from '../services/originality.js';
import { generateText } from '../services/gemini.js';
import { logger, getCostStats } from '../config/logger.js';

const MAX_LOOPS = Number(process.env.MAX_DETECTION_LOOPS || 5);
const MAX_COST = Number(process.env.MAX_COST_PER_ARTICLE_USD || 0.15);
const TARGET_SCORE = 10;

export async function runZeroDetectionLoop(article) {
  logger.info({ title: article.title }, '🎭 Zero-Detection Loop started');

  let current = article.content;
  const startCost = getCostStats().total;

  for (let i = 1; i <= MAX_LOOPS; i++) {
    const scan = await scanText(current);
    logger.info({ loop: i, aiScore: scan.aiScore }, 'Scan complete');

    if (scan.aiScore < TARGET_SCORE) {
      logger.info({ loop: i, aiScore: scan.aiScore }, '✅ Zero-detection passed');
      return { ...article, content: current, aiScore: scan.aiScore, loops: i, passed: true };
    }

    // Cost cap guard
    if (getCostStats().total - startCost > MAX_COST) {
      logger.error(
        { spent: (getCostStats().total - startCost).toFixed(4), cap: MAX_COST },
        '💸 Cost cap hit — aborting detection loop'
      );
      return {
        ...article,
        content: current,
        aiScore: scan.aiScore,
        loops: i,
        passed: false,
        aborted: 'cost_cap',
      };
    }

    // Rewrite to sound human
    const prompt = `Rewrite the following text to sound 100% human-written.

RULES:
- Use contractions (it's, don't, won't, you're)
- Vary sentence length
- Add conversational transitions
- Remove ALL AI-cliché words
- Keep all facts, same structure, same length
- Do NOT add new sections, just rephrase existing

Return ONLY the rewritten text.

TEXT:
${current}`;

    const { text } = await generateText(prompt, { temperature: 0.9 });
    current = text;
  }

  logger.warn({ loops: MAX_LOOPS }, '⚠️  Max loops exhausted — flagged for review');
  return {
    ...article,
    content: current,
    loops: MAX_LOOPS,
    passed: false,
    aborted: 'max_loops',
  };
}
