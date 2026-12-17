/**
 * DataForSEO Service
 * ─────────────────────────────────────────────────────────────
 * Used by: SPY Agent, GEO Agent, Backlink Spy Agent.
 *
 * Endpoints used:
 *   - keywords_for_keywords/live (keyword research)
 *   - serp/google/organic/live/advanced (SERP results)
 *   - serp/google/ai_overview/live/advanced (AI Overview check)
 *   - backlinks/referring_domains/live (competitor backlinks)
 *   - backlinks/bulk_new_lost_referring_domains/live (new/lost links)
 *
 * Auth: Basic auth with login:password.
 * Location: country code (US/UK/etc.) → DataForSEO location_code.
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, trackCost, isMockMode } from '../config/logger.js';
import { LOCATION_CODES, LANGUAGE_CODES, COSTS } from '../config/constants.js';

const limiter = new Bottleneck({ maxConcurrent: 2, minTime: 1000 });
const MOCK = () => isMockMode('DataForSEO', 'DATAFORSEO_LOGIN');
const BASE = 'https://api.dataforseo.com/v3';

function authHeader() {
  const creds = `${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`;
  return 'Basic ' + Buffer.from(creds).toString('base64');
}

function locationCode(country = 'US') {
  return LOCATION_CODES[country] || LOCATION_CODES.US;
}
function languageCode(country = 'US') {
  return LANGUAGE_CODES[country] || 'en';
}

/**
 * Find keywords for a seed term.
 * @returns {Promise<Array<{keyword, volume, difficulty, cpc}>>}
 */
export async function findKeywords(seed, country = 'US') {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return [
        { keyword: `best ${seed} 2026`, volume: 2400, difficulty: 18, cpc: 0.85 },
        { keyword: `${seed} for beginners`, volume: 1600, difficulty: 12, cpc: 0.65 },
        { keyword: `how to choose ${seed}`, volume: 990, difficulty: 22, cpc: 1.10 },
        { keyword: `${seed} vs alternatives`, volume: 720, difficulty: 15, cpc: 0.95 },
        { keyword: `${seed} reviews`, volume: 1450, difficulty: 30, cpc: 1.30 },
        { keyword: `budget ${seed} under 100`, volume: 880, difficulty: 10, cpc: 0.70 },
        { keyword: `${seed} buying guide`, volume: 650, difficulty: 14, cpc: 0.90 },
      ];
    }

    try {
      const res = await axios.post(
        `${BASE}/keywords_data/google_ads/keywords_for_keywords/live`,
        [{
          keywords: [seed],
          location_code: locationCode(country),
          language_code: languageCode(country),
        }],
        {
          headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
          timeout: 30000,
        }
      );

      trackCost('dataforseo', COSTS.dataforseo_keywords, { op: 'keywords', country });
      const result = res.data?.tasks?.[0]?.result || [];
      return result.map((r) => ({
        keyword: r.keyword,
        volume: r.search_volume || 0,
        difficulty: r.competition_index || 0,
        cpc: r.cpc || 0,
      }));
    } catch (err) {
      logger.error({ error: err.message, country }, 'DataForSEO keywords failed');
      throw new Error(`DataForSEO keywords: ${err.message}`);
    }
  });
}

/**
 * Fetch top organic SERP results for a keyword.
 */
export async function getSerpResults(keyword, country = 'US') {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return {
        keyword,
        topResults: [
          { position: 1, url: 'https://competitor-1.com/guide', title: `Competitor 1 — ${keyword}` },
          { position: 2, url: 'https://competitor-2.com/review', title: `Competitor 2 — ${keyword}` },
        ],
      };
    }

    try {
      const res = await axios.post(
        `${BASE}/serp/google/organic/live/advanced`,
        [{
          keyword,
          location_code: locationCode(country),
          language_code: languageCode(country),
          depth: 20,
        }],
        { headers: { Authorization: authHeader() }, timeout: 30000 }
      );

      trackCost('dataforseo', COSTS.dataforseo_serp, { op: 'serp', country });
      const items = res.data?.tasks?.[0]?.result?.[0]?.items || [];
      return {
        keyword,
        topResults: items
          .filter((i) => i.type === 'organic')
          .map((i) => ({ position: i.rank_absolute, url: i.url, title: i.title })),
      };
    } catch (err) {
      logger.error({ error: err.message }, 'DataForSEO SERP failed');
      throw new Error(`DataForSEO SERP: ${err.message}`);
    }
  });
}

/**
 * Check if a keyword triggers Google AI Overview, and whether brand is mentioned.
 */
export async function getAiOverview(keyword, country = 'US') {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return { keyword, hasAiOverview: false, overviewText: null };
    }

    try {
      const res = await axios.post(
        `${BASE}/serp/google/ai_overview/live/advanced`,
        [{
          keyword,
          location_code: locationCode(country),
          language_code: languageCode(country),
        }],
        { headers: { Authorization: authHeader() }, timeout: 30000 }
      );

      trackCost('dataforseo', COSTS.dataforseo_ai_overview, { op: 'ai_overview' });
      const items = res.data?.tasks?.[0]?.result?.[0]?.items || [];
      const overview = items.find((i) => i.type === 'ai_overview');
      return {
        keyword,
        hasAiOverview: !!overview,
        overviewText: overview?.markdown || null,
      };
    } catch (err) {
      logger.error({ error: err.message }, 'DataForSEO AI overview failed');
      return { keyword, hasAiOverview: false, overviewText: null, error: err.message };
    }
  });
}

/**
 * Fetch referring domains pointing to a competitor.
 * Returns: Array<{domain, backlinks, rank, first_seen}>
 */
export async function getReferringDomains(target, country = 'US', limit = 100) {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return [
        { domain: 'techblog.com', backlinks: 12, rank: 450, first_seen: '2024-01-15' },
        { domain: 'gadgetreview.net', backlinks: 8, rank: 280, first_seen: '2023-11-02' },
        { domain: 'reviewhub.org', backlinks: 5, rank: 620, first_seen: '2024-03-20' },
        { domain: 'dealsdaily.com', backlinks: 3, rank: 890, first_seen: '2024-06-11' },
      ];
    }

    try {
      const res = await axios.post(
        `${BASE}/backlinks/referring_domains/live`,
        [{ target, limit, order_by: ['rank,desc'] }],
        { headers: { Authorization: authHeader() }, timeout: 45000 }
      );

      trackCost('dataforseo', COSTS.dataforseo_backlinks, { op: 'referring_domains', target });
      const items = res.data?.tasks?.[0]?.result?.[0]?.items || [];
      return items.map((i) => ({
        domain: i.domain,
        backlinks: i.backlinks || 0,
        rank: i.rank || 0,
        first_seen: i.first_seen,
      }));
    } catch (err) {
      logger.error({ error: err.message, target }, 'DataForSEO backlinks failed');
      throw new Error(`DataForSEO backlinks: ${err.message}`);
    }
  });
}
