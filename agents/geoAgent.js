/**
 * GEO TRACKER
 * ─────────────────────────────────────────────────────────────
 * Checks Google AI Overview presence + brand mention.
 * Optional: Apify ChatGPT check (deferred until APIFY actor configured).
 */
import { getAiOverview } from '../services/dataforseo.js';
import { checkAiVisibility } from '../services/apify.js';
import { logger } from '../config/logger.js';

export async function runGeoAgent(keyword, country = 'US', brandName = process.env.BRAND_NAME || 'YourBrand') {
  logger.info({ keyword, brandName, country }, '🌍 GEO Tracker started');

  const overview = await getAiOverview(keyword, country);
  const mentionedInGoogle =
    overview.overviewText && overview.overviewText.toLowerCase().includes(brandName.toLowerCase());

  const chatgpt = await checkAiVisibility(keyword, brandName);

  const result = {
    agent: 'geo',
    keyword,
    country,
    brandName,
    engines: {
      googleAiOverview: { hasOverview: overview.hasAiOverview, mentioned: mentionedInGoogle },
      chatgpt: { mentioned: chatgpt.mentioned, mocked: !!chatgpt.mocked },
    },
  };

  logger.info(result.engines, '🌍 GEO Tracker done');
  return result;
}
