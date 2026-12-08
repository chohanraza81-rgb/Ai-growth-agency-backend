/**
 * Pinterest Trends API
 * ─────────────────────────────────────────────────────────────
 * Requires Pinterest app approval (2-5 weeks). Falls back to mock.
 * Once approved, this gives keyword trend scores + related terms.
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, isMockMode } from '../config/logger.js';

const limiter = new Bottleneck({ maxConcurrent: 2, minTime: 1000 });
const MOCK = () => isMockMode('Pinterest', 'PINTEREST_ACCESS_TOKEN');

export async function getTrends(keyword, region = 'US') {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return {
        keyword,
        region,
        related: [`${keyword} ideas`, `${keyword} 2026`, `best ${keyword}`],
        trendScore: 72,
      };
    }

    try {
      const res = await axios.get('https://api.pinterest.com/v5/trends/keywords', {
        params: { query: keyword, region },
        headers: { Authorization: `Bearer ${process.env.PINTEREST_ACCESS_TOKEN}` },
        timeout: 15000,
      });
      return res.data;
    } catch (err) {
      logger.error({ error: err.message }, 'Pinterest trends failed');
      return { keyword, related: [], trendScore: 0, error: err.message };
    }
  });
}
