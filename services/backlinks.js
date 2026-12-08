/**
 * Backlink Discovery Service (higher-level than raw DataForSEO)
 * ─────────────────────────────────────────────────────────────
 * WHY: Naye domains ke liye backlinks = oxygen. Bina backlinks, 100
 * articles bhi Google par invisible rahenge.
 *
 * This service orchestrates:
 *   1. Get competitor backlinks (DataForSEO referring_domains)
 *   2. Filter out domains you ALREADY have
 *   3. Rank by "opportunity score" (high authority + low competition)
 *
 * Output is a list you can plug into an outreach agent (Phase 3).
 */
import { getReferringDomains } from './dataforseo.js';
import { logger } from '../config/logger.js';

/**
 * Find backlink opportunities from competitors.
 * @param {string[]} competitorDomains - e.g. ['competitor1.com', 'competitor2.com']
 * @param {string[]} myDomains - domains you already have links from
 * @param {string} country - US/UK/etc.
 * @returns {Promise<Array<{domain, rank, backlinks, competitorsUsing, opportunityScore}>>}
 */
export async function findBacklinkOpportunities(competitorDomains = [], myDomains = [], country = 'US') {
  logger.info({ competitors: competitorDomains.length }, '🔗 Backlink discovery started');

  const domainMap = new Map(); // domain → { rank, backlinks, count }

  // Fetch referring domains for each competitor in parallel
  const results = await Promise.allSettled(
    competitorDomains.map((d) => getReferringDomains(d, country, 100))
  );

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status !== 'fulfilled') {
      logger.warn({ competitor: competitorDomains[i], reason: r.reason?.message }, 'Competitor backlinks failed');
      continue;
    }
    for (const item of r.value) {
      if (!domainMap.has(item.domain)) {
        domainMap.set(item.domain, { ...item, competitorsUsing: 1 });
      } else {
        domainMap.get(item.domain).competitorsUsing += 1;
      }
    }
  }

  // Filter out domains we already have
  const mySet = new Set(myDomains.map((d) => d.toLowerCase()));
  const candidates = [...domainMap.values()].filter((d) => !mySet.has(d.domain.toLowerCase()));

  // Opportunity score: high authority + multiple competitors using it = better target
  const scored = candidates
    .map((d) => ({
      ...d,
      opportunityScore: Number(((d.rank || 0) * 0.6 + d.competitorsUsing * 200 * 0.4).toFixed(0)),
    }))
    .sort((a, b) => b.opportunityScore - a.opportunityScore);

  const maxOpps = Number(process.env.BACKLINK_MAX_OPPORTUNITIES || 50);
  const top = scored.slice(0, maxOpps);

  logger.info(
    { totalFound: candidates.length, returning: top.length },
    '🔗 Backlink discovery done'
  );

  return top;
}
