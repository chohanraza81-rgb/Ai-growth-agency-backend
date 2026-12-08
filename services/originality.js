/**
 * Originality.ai — AI Detection Scanner
 * ─────────────────────────────────────────────────────────────
 * Returns AI score as percentage (0-100). Lower = more human.
 * Cost: ~$0.01 per 100 words.
 * Rate limit: 1 concurrent + 1500ms gap (expensive API).
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, trackCost, isMockMode } from '../config/logger.js';
import { COSTS } from '../config/constants.js';

const limiter = new Bottleneck({ maxConcurrent: 1, minTime: 1500 });
const MOCK = () => isMockMode('Originality.ai', 'ORIGINALITY_API_KEY');

/**
 * Scan text. Returns { aiScore, humanScore }.
 */
export async function scanText(text) {
  return limiter.schedule(async () => {
    if (MOCK()) {
      // Simulate realistic improvement across loop iterations
      const score = 5 + Math.random() * 20;
      return { aiScore: Number(score.toFixed(1)), humanScore: Number((100 - score).toFixed(1)) };
    }

    try {
      const res = await axios.post(
        'https://api.originality.ai/api/v1/scan/ai',
        { content: text, aiModelVersion: '1.0', storeScan: 'false' },
        {
          headers: { 'X-OAI-API-KEY': process.env.ORIGINALITY_API_KEY, Accept: 'application/json' },
          timeout: 60000,
        }
      );

      const wordCount = text.split(/\s+/).length;
      trackCost('originality', (wordCount / 100) * COSTS.originality_per_100_words, { words: wordCount });

      const score = res.data?.score?.ai || 0;
      return {
        aiScore: Number((score * 100).toFixed(1)),
        humanScore: Number(((1 - score) * 100).toFixed(1)),
      };
    } catch (err) {
      logger.error({ error: err.message, status: err.response?.status }, 'Originality.ai scan failed');
      // Don't throw — return "unknown" so loop can continue with fallback
      return { aiScore: 50, humanScore: 50, error: err.message };
    }
  });
}
