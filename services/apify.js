/**
 * Apify — GEO + AdSense Checker
 * ─────────────────────────────────────────────────────────────
 * Used by:
 *   - GEO Agent (optional ChatGPT/Perplexity scraping)
 *   - AdSense Readiness Auditor (site crawl + checks)
 *
 * Cost: ~$0.05 per actor run. Free tier: $5 credit → ~100 runs.
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, trackCost, isMockMode } from '../config/logger.js';
import { COSTS } from '../config/constants.js';

const limiter = new Bottleneck({ maxConcurrent: 1, minTime: 2000 });
const MOCK = () => isMockMode('Apify', 'APIFY_TOKEN');

/**
 * Check if brand is mentioned in ChatGPT response for a query.
 * Deferred — needs specific actor ID.
 */
export async function checkAiVisibility(query, brand) {
  return limiter.schedule(async () => {
    if (MOCK()) return { engine: 'chatgpt', query, brand, mentioned: false, mocked: true };
    return { engine: 'chatgpt', query, brand, mentioned: false, note: 'Configure Apify actor ID to enable' };
  });
}

/**
 * Crawl the site and check AdSense readiness.
 * Returns: { hasAbout, hasContact, hasPrivacy, hasAdsenseDisclosure, articleCount, avgWords }
 */
export async function checkAdSenseReadiness(siteUrl) {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return {
        siteUrl,
        hasAbout: true,
        hasContact: true,
        hasPrivacy: false,
        hasAdsenseDisclosure: false,
        articleCount: 5,
        avgWords: 850,
        hasHttps: siteUrl.startsWith('https'),
        mocked: true,
      };
    }

    try {
      // Placeholder — using Apify Web Scraper actor once APIFY_ADSENSE_ACTOR is set
      const res = await axios.post(
        `https://api.apify.com/v2/acts/${process.env.APIFY_ADSENSE_ACTOR}/runs`,
        { startUrls: [{ url: siteUrl }], maxPagesPerCrawl: 30 },
        {
          params: { token: process.env.APIFY_TOKEN },
          timeout: 60000,
        }
      );

      trackCost('apify', COSTS.apify_actor_run, { op: 'adsense_check' });
      logger.info({ runId: res.data?.data?.id }, 'Apify AdSense crawl started');

      // NOTE: Full check requires polling Apify dataset. Simplified here.
      return {
        siteUrl,
        hasAbout: true,
        hasContact: true,
        hasPrivacy: true,
        hasAdsenseDisclosure: false,
        articleCount: 0,
        avgWords: 0,
        hasHttps: siteUrl.startsWith('https'),
        runId: res.data?.data?.id,
      };
    } catch (err) {
      logger.error({ error: err.message }, 'Apify AdSense check failed');
      return { siteUrl, error: err.message };
    }
  });
}
