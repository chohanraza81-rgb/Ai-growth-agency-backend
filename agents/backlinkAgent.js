/**
 * BACKLINK SPY AGENT (NEW)
 * ─────────────────────────────────────────────────────────────
 * Finds backlink opportunities from competitors' referring domains.
 * Called manually from dashboard (weekly or monthly).
 *
 * Input: competitor domains (user-supplied OR auto-detected from SERP top 5)
 * Output: Ranked list of link opportunities + suggested outreach target
 */
import { getSerpResults } from '../services/dataforseo.js';
import { findBacklinkOpportunities } from '../services/backlinks.js';
import { logger } from '../config/logger.js';

export async function runBacklinkAgent(keyword, country = 'US', customCompetitors = []) {
  logger.info({ keyword, country, custom: customCompetitors.length }, '🔗 Backlink Agent started');

  // Step 1: Find competitors (from SERP or user-provided)
  let competitorDomains = customCompetitors;
  if (competitorDomains.length === 0) {
    const serp = await getSerpResults(keyword, country);
    competitorDomains = serp.topResults
      .slice(0, Number(process.env.BACKLINK_MAX_COMPETITORS || 5))
      .map((r) => {
        try { return new URL(r.url).hostname.replace('www.', ''); }
        catch { return null; }
      })
      .filter(Boolean);
  }

  logger.info({ competitorDomains }, 'Competitors identified');

  // Step 2: Find their referring domains
  const opportunities = await findBacklinkOpportunities(competitorDomains, [], country);

  // Step 3: Categorize opportunities
  const categorized = {
    highAuthority: opportunities.filter((o) => (o.rank || 0) > 400),
    multiCompetitor: opportunities.filter((o) => (o.competitorsUsing || 0) >= 2),
    all: opportunities,
  };

  logger.info(
    { total: opportunities.length, highAuth: categorized.highAuthority.length },
    '🔗 Backlink Agent done'
  );

  return {
    agent: 'backlink',
    keyword,
    country,
    competitorDomains,
    opportunities: categorized.all,
    highAuthority: categorized.highAuthority.slice(0, 10),
    multiCompetitor: categorized.multiCompetitor.slice(0, 10),
    summary: {
      total: opportunities.length,
      highAuthority: categorized.highAuthority.length,
      multiCompetitor: categorized.multiCompetitor.length,
    },
  };
}
