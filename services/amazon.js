/**
 * Amazon PA-API v5 (with graceful fallback)
 * ─────────────────────────────────────────────────────────────
 * Real PA-API requires SigV4 signing AND 3 qualifying sales first.
 * Until milestone hit: fall back to search-URL with affiliate tag.
 * This still monetizes — user clicks search → buys → you get commission.
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, isMockMode } from '../config/logger.js';

const limiter = new Bottleneck({ maxConcurrent: 2, minTime: 1200 });
const MOCK = () => isMockMode('Amazon', 'AMAZON_ACCESS_KEY');

export async function searchProducts(keyword, count = 3, country = 'US') {
  return limiter.schedule(async () => {
    const tag = process.env.AMAZON_PARTNER_TAG || 'yourtag-20';
    const domainMap = {
      US: 'amazon.com', UK: 'amazon.co.uk', CA: 'amazon.ca',
      AU: 'amazon.com.au', IN: 'amazon.in', DE: 'amazon.de',
      FR: 'amazon.fr', AE: 'amazon.ae', SG: 'amazon.sg',
    };
    const domain = domainMap[country] || 'amazon.com';
    const searchUrl = (kw) => `https://www.${domain}/s?k=${encodeURIComponent(kw)}&tag=${tag}`;

    if (MOCK()) {
      logger.warn('Amazon mock — using search URLs only (still monetizes)');
      return Array.from({ length: count }, (_, i) => ({
        title: `${keyword} — Pick #${i + 1}`,
        asin: `MOCK${i}`,
        price: 'N/A',
        url: searchUrl(keyword),
        isMock: true,
      }));
    }

    // Real PA-API v5 requires SigV4; not implemented until 3 sales milestone.
    // Return search URLs (affiliate-tagged) as safe monetizing fallback.
    return Array.from({ length: count }, (_, i) => ({
      title: `${keyword} — Pick #${i + 1}`,
      asin: `SEARCH${i}`,
      price: 'N/A',
      url: searchUrl(keyword),
      isSearchFallback: true,
    }));
  });
}
