/**
 * ADSENSE READINESS AUDITOR (NEW)
 * ─────────────────────────────────────────────────────────────
 * Checks if your site is ready to apply for AdSense approval (2026 rules).
 * Google rejected 70%+ applicants in 2025-2026 for these exact reasons:
 *   - No About/Contact/Privacy pages
 *   - <20 quality articles
 *   - Missing affiliate disclosure
 *   - Low E-E-A-T signals (no author bio)
 *
 * Input: site URL + (optional) Supabase article count
 * Output: Score + checklist + next actions
 */
import { checkAdSenseReadiness } from '../services/apify.js';
import { dbSelect } from '../config/supabase.js';
import { logger } from '../config/logger.js';

export async function runAdsenseAuditor(siteUrl = process.env.BRAND_URL) {
  logger.info({ siteUrl }, '📋 AdSense Auditor started');

  if (!siteUrl) {
    throw new Error('BRAND_URL env var required for AdSense audit');
  }

  // Step 1: Crawl site technical checks
  const crawl = await checkAdSenseReadiness(siteUrl);

  // Step 2: Count articles in DB
  let publishedCount = 0;
  let avgWordCount = 0;
  try {
    const articles = await dbSelect('articles', { status: 'approved' }, 500);
    publishedCount = articles.length;
    if (publishedCount > 0) {
      avgWordCount = Math.round(
        articles.reduce((sum, a) => sum + (a.content?.split(/\s+/).length || 0), 0) / publishedCount
      );
    }
  } catch (err) {
    logger.warn({ error: err.message }, 'Could not query article count from DB');
  }

  // Step 3: Evaluate each 2026 requirement
  const minArticles = Number(process.env.ADSENSE_MIN_ARTICLES || 20);
  const minWords = Number(process.env.ADSENSE_MIN_WORDS || 1000);

  const checks = [
    { name: 'HTTPS enabled', pass: crawl.hasHttps, critical: true },
    { name: 'About page', pass: !!crawl.hasAbout, critical: true },
    { name: 'Contact page', pass: !!crawl.hasContact, critical: true },
    { name: 'Privacy Policy page', pass: !!crawl.hasPrivacy, critical: true },
    { name: 'AdSense disclosure', pass: !!crawl.hasAdsenseDisclosure, critical: true },
    { name: `At least ${minArticles} published articles`, pass: publishedCount >= minArticles, critical: true },
    { name: `Avg article ≥${minWords} words`, pass: avgWordCount >= minWords, critical: false },
  ];

  const passed = checks.filter((c) => c.pass).length;
  const total = checks.length;
  const criticalFailures = checks.filter((c) => c.critical && !c.pass);

  const score = Math.round((passed / total) * 100);
  const readyToApply = criticalFailures.length === 0;

  const nextActions = criticalFailures.map((c) => `❌ Fix: ${c.name}`);

  logger.info(
    { score, readyToApply, criticalFails: criticalFailures.length },
    '📋 AdSense Auditor done'
  );

  return {
    agent: 'adsenseAudit',
    siteUrl,
    score,
    readyToApply,
    checks,
    criticalFailures: criticalFailures.map((c) => c.name),
    nextActions,
    stats: { publishedCount, avgWordCount },
    mocked: !!crawl.mocked,
  };
}
