/**
 * QUALITY AUDITOR — Final Gate Before Publish
 * ─────────────────────────────────────────────────────────────
 * Combines heuristic checks (60%) + Gemini quality score (40%).
 * Outputs status: approved (>=85) | needs_review (70-84) | rejected (<70)
 */
import { generateText } from '../services/gemini.js';
import { logger } from '../config/logger.js';

const MIN_WORDS = 1200;

export async function runQualityAuditor(article) {
  logger.info({ title: article.title }, '🔍 Quality Auditor started');

  const wordCount = article.content.split(/\s+/).length;
  const hasH2 = /^##\s+/m.test(article.content);
  const hasMeta = !!article.metaDescription;
  const hasAffiliate = /\|\s*Product|amazon\.|Top Picks/i.test(article.content);
  const hasDisclosure = /affiliate|commission/i.test(article.content);

  // Heuristic score (max 100)
  const heuristicScore =
    Math.min(40, (wordCount / MIN_WORDS) * 40) +
    (hasH2 ? 15 : 0) +
    (hasMeta ? 15 : 0) +
    (hasAffiliate ? 10 : 0) +
    (hasDisclosure ? 5 : 0) +
    (article.aiScore && article.aiScore < 10 ? 15 : 0);

  // Gemini semantic check
  const prompt = `Score this article 0-100 on SEO quality, readability, and depth. Reply with ONLY an integer.

Title: ${article.title}
Word count: ${wordCount}
Body sample: ${article.content.slice(0, 500)}`;

  let aiScore = 75;
  try {
    const { text } = await generateText(prompt, { temperature: 0.2, maxTokens: 10 });
    const parsed = parseInt(text.replace(/\D/g, ''), 10);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 100) aiScore = parsed;
  } catch { /* keep default */ }

  const finalScore = Math.round(heuristicScore * 0.6 + aiScore * 0.4);
  const threshold = Number(process.env.AUTO_PUBLISH_SCORE_THRESHOLD || 85);
  const status = finalScore >= threshold ? 'approved' : finalScore >= 70 ? 'needs_review' : 'rejected';

  logger.info({ finalScore, status, wordCount }, '🔍 Quality Auditor done');
  return {
    agent: 'qualityAuditor',
    score: finalScore,
    status,
    checks: {
      wordCount,
      hasH2,
      hasMeta,
      hasAffiliate,
      hasDisclosure,
      heuristicScore,
      aiScore,
      detectionScore: article.aiScore,
    },
  };
}
