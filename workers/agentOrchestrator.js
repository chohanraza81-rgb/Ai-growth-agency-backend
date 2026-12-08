/**
 * BULLMQ ORCHESTRATOR
 * ─────────────────────────────────────────────────────────────
 * Two queues:
 *   - "pipeline"       → full 7-agent content pipeline
 *   - "single-agent"   → run one agent on demand
 *
 * Why BullMQ (not just setTimeout):
 *   - Auto-retries with exponential backoff
 *   - Survives process restarts
 *   - Rate limits jobs per minute
 *   - Job progress tracking (feeds frontend progress bar)
 *   - Keeps API crashes isolated (one bad run doesn't kill the worker)
 */
import { Worker, Queue } from 'bullmq';
import { redis } from '../config/redis.js';
import { supabase, dbInsert } from '../config/supabase.js';
import { logger, getCostStats } from '../config/logger.js';
import { AGENTS } from '../config/constants.js';

import { runSpyAgent } from '../agents/spyAgent.js';
import { runHumanArchitect } from '../agents/humanArchitect.js';
import { runZeroDetectionLoop } from '../agents/zeroDetectionLoop.js';
import { runVisualSocialHacker } from '../agents/visualSocialHacker.js';
import { runMonetizationSpecialist } from '../agents/monetizationSpecialist.js';
import { runGeoAgent } from '../agents/geoAgent.js';
import { runQualityAuditor } from '../agents/qualityAuditor.js';
import { runBacklinkAgent } from '../agents/backlinkAgent.js';
import { runAdsenseAuditor } from '../agents/adsenseAuditor.js';
import { publishPost } from '../services/wordpress.js';

export const pipelineQueue = new Queue('pipeline', { connection: redis });
export const singleAgentQueue = new Queue('single-agent', { connection: redis });

// ── Full pipeline worker ──
const fullPipelineWorker = new Worker(
  'pipeline',
  async (job) => {
    const { niche, seed, country, brandName, articleCount } = job.data;
    logger.info({ jobId: job.id, niche, seed, country }, '🚀 Full pipeline started');

    const results = [];
    const total = Math.max(1, Number(articleCount) || 1);

    for (let i = 0; i < total; i++) {
      const runLabel = `${i + 1}/${total}`;
      logger.info({ jobId: job.id, run: runLabel }, 'Running article pipeline');

      try {
        // STEP 1: SPY — find keywords
        const spy = await runSpyAgent(seed, country, niche);
        const bestKeyword = spy.recommended;
        if (!bestKeyword) throw new Error('SPY Agent returned no keywords');
        job.updateProgress(10 + (i * 90) / total);

        // STEP 2: Human Architect — draft
        let article = await runHumanArchitect(bestKeyword.keyword, niche, country);
        article.keyword = bestKeyword.keyword;
        job.updateProgress(25 + (i * 90) / total);

        // STEP 3: Zero-Detection Loop
        article = await runZeroDetectionLoop(article);
        job.updateProgress(45 + (i * 90) / total);

        // STEP 4: Monetization
        article = await runMonetizationSpecialist(article, country);
        job.updateProgress(60 + (i * 90) / total);

        // STEP 5: Visual & Social
        const visuals = await runVisualSocialHacker(article, country);
        job.updateProgress(72 + (i * 90) / total);

        // STEP 6: GEO Tracker
        const geo = await runGeoAgent(bestKeyword.keyword, country, brandName);
        job.updateProgress(82 + (i * 90) / total);

        // STEP 7: Quality Auditor
        const audit = await runQualityAuditor(article);
        job.updateProgress(90 + (i * 90) / total);

        // ── Persist to Supabase ──
        let savedArticle = null;
        try {
          savedArticle = await dbInsert('articles', {
            keyword: bestKeyword.keyword,
            niche,
            country,
            title: article.title,
            meta_description: article.metaDescription,
            content: article.content,
            ai_score: article.aiScore,
            quality_score: audit.score,
            status: audit.status,
            products: article.products || [],
            pins: visuals.pins || [],
            video_script: visuals.videoScript || {},
            geo: geo.engines,
          });
        } catch (e) {
          logger.warn({ error: e.message }, 'Failed to save article to Supabase');
        }

        // ── Auto-publish if approved ──
        let wpResult = null;
        if (audit.status === 'approved' && process.env.WP_URL) {
          wpResult = await publishPost({
            title: article.title,
            content: article.content,
            status: 'publish',
          });
          if (savedArticle && wpResult?.id) {
            await supabase
              .from('articles')
              .update({ wp_post_id: wpResult.id, wp_link: wpResult.link })
              .eq('id', savedArticle.id);
          }
        }

        results.push({
          keyword: bestKeyword.keyword,
          title: article.title,
          aiScore: article.aiScore,
          qualityScore: audit.score,
          status: audit.status,
          pinsCount: visuals.pins.length,
          wp: wpResult,
        });
      } catch (err) {
        logger.error({ run: runLabel, error: err.message }, '❌ Article pipeline failed');
        results.push({ error: err.message, keyword: seed });
      }
    }

    job.updateProgress(100);

    const summary = {
      niche,
      seed,
      country,
      articlesProcessed: results.length,
      costToday: getCostStats().today,
      results,
    };

    logger.info(
      { jobId: job.id, articles: results.length, cost: getCostStats().today },
      '✅ Pipeline finished'
    );
    return summary;
  },
  {
    connection: redis,
    concurrency: 1,                  // one pipeline at a time — protects APIs
    limiter: { max: 3, duration: 60000 }, // 3 jobs/minute
  }
);

// ── Single-agent worker (for manual triggering) ──
const singleAgentWorker = new Worker(
  'single-agent',
  async (job) => {
    const { agent, payload } = job.data;
    logger.info({ jobId: job.id, agent }, '🎯 Single-agent job started');

    const handlers = {
      spy: () => runSpyAgent(payload.seed, payload.country, payload.niche),
      architect: () => runHumanArchitect(payload.keyword, payload.niche, payload.country),
      zeroDetection: () => runZeroDetectionLoop(payload.article),
      visualSocial: () => runVisualSocialHacker(payload.article, payload.country),
      monetization: () => runMonetizationSpecialist(payload.article, payload.country),
      geo: () => runGeoAgent(payload.keyword, payload.country, payload.brandName),
      qualityAudit: () => runQualityAuditor(payload.article),
      backlink: () => runBacklinkAgent(payload.keyword, payload.country, payload.competitors),
      adsenseAudit: () => runAdsenseAuditor(payload.siteUrl),
    };

    if (!handlers[agent]) {
      throw new Error(`Unknown agent: ${agent}. Valid: ${AGENTS.join(', ')}`);
    }

    const result = await handlers[agent]();
    logger.info({ agent }, '✅ Single-agent job finished');
    return result;
  },
  { connection: redis, concurrency: 2 }
);

// ── Error/completion listeners ──
[fullPipelineWorker, singleAgentWorker].forEach((w) => {
  w.on('failed', (job, err) => logger.error({ jobId: job?.id, err: err.message }, '❌ Job failed'));
  w.on('completed', (job) => logger.info({ jobId: job.id }, '✅ Job completed'));
  w.on('error', (err) => logger.error({ err: err.message }, '❌ Worker error'));
});

logger.info('🔧 Workers running: pipeline + single-agent');

// ── Graceful shutdown ──
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received — closing workers');
  await fullPipelineWorker.close();
  await singleAgentWorker.close();
  await redis.quit();
  process.exit(0);
});
