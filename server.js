/**
 * Express API Server + BullMQ Worker (Combined)
 * ─────────────────────────────────────────────────────────────
 * WHY COMBINED: Personal use case mein ek hi service se API aur Worker
 * dono chalane se deployment simple ho jata hai. Root directory ka
 * jhanjhat kam, ek hi start command.
 *
 * TRADEOFF: Worker crash = API bhi down. Lekin Railway ka
 * restartPolicyType: ON_FAILURE automatically restart kar dega.
 *
 * Railway start command: node server.js
 * Root Directory: backend
 */
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { logger, getCostStats } from './config/logger.js';
import { AGENTS, SUPPORTED_COUNTRIES } from './config/constants.js';

// ── Import Worker (yeh line worker ko start kar deti hai) ──
import { pipelineQueue, singleAgentQueue } from './workers/agentOrchestrator.js';

const app = express();
const PORT = process.env.PORT || 8080;

// ── Middleware ──
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(express.json({ limit: '10mb' }));
app.use(
  cors({
    origin: [process.env.FRONTEND_URL, 'http://localhost:5173', 'http://localhost:4173'].filter(Boolean),
    credentials: true,
  })
);

// ── Health check (Railway probe) ──
app.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'ai-growth-agency',
    ts: new Date().toISOString(),
    cost: getCostStats(),
    countries: SUPPORTED_COUNTRIES,
    agents: AGENTS,
    mode: 'combined-api-worker',
  });
});

// ── Kick off full pipeline ──
app.post('/api/run-pipeline', async (req, res) => {
  try {
    const {
      niche,
      seed,
      country = 'US',
      brandName = process.env.BRAND_NAME || 'YourBrand',
      articleCount = 1,
    } = req.body;

    if (!niche || !seed) {
      return res.status(400).json({ error: 'niche and seed keyword are required' });
    }
    if (!SUPPORTED_COUNTRIES.includes(country)) {
      return res.status(400).json({ error: `Unsupported country. Use: ${SUPPORTED_COUNTRIES.join(', ')}` });
    }
    const count = Math.min(Math.max(Number(articleCount) || 1, 1), 10);

    const job = await pipelineQueue.add(
      'full-pipeline',
      { niche, seed, country, brandName, articleCount: count },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 500,
      }
    );

    logger.info({ jobId: job.id, niche, seed, country, count }, 'Pipeline queued');
    res.json({
      ok: true,
      jobId: job.id,
      message: `${count} article(s) queued for "${niche}" in ${country}`,
      estimatedMinutes: count * 13,
    });
  } catch (err) {
    logger.error({ err: err.message }, 'Failed to queue pipeline');
    res.status(500).json({ error: err.message });
  }
});

// ── Kick off a single agent ──
app.post('/api/run-agent/:agent', async (req, res) => {
  try {
    const { agent } = req.params;
    if (!AGENTS.includes(agent)) {
      return res.status(400).json({ error: `Invalid agent. Use: ${AGENTS.join(', ')}` });
    }
    const job = await singleAgentQueue.add(
      'single-agent',
      { agent, payload: req.body },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      }
    );
    res.json({ ok: true, jobId: job.id, agent });
  } catch (err) {
    logger.error({ err: err.message, agent: req.params.agent }, 'Failed to queue agent');
    res.status(500).json({ error: err.message });
  }
});

// ── Job status ──
app.get('/api/job/:queue/:id', async (req, res) => {
  try {
    const queue = req.params.queue === 'pipeline' ? pipelineQueue : singleAgentQueue;
    const job = await queue.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    const state = await job.getState();
    res.json({
      id: job.id,
      state,
      progress: job.progress || 0,
      result: job.returnvalue || null,
      failedReason: job.failedReason || null,
      data: job.data,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Recent jobs for dashboard ──
app.get('/api/jobs', async (req, res) => {
  try {
    const [completed, failed, active, waiting, waitingSA] = await Promise.all([
      pipelineQueue.getCompleted(0, 19),
      pipelineQueue.getFailed(0, 19),
      pipelineQueue.getActive(),
      pipelineQueue.getWaiting(),
      singleAgentQueue.getWaiting(),
    ]);
    res.json({
      completed: completed.map((j) => ({
        id: j.id,
        result: j.returnvalue,
        ts: j.finishedOn,
        data: j.data,
      })),
      failed: failed.map((j) => ({
        id: j.id,
        reason: j.failedReason,
        ts: j.finishedOn,
        data: j.data,
      })),
      active: active.map((j) => ({ id: j.id, progress: j.progress, data: j.data })),
      waiting: waiting.length + waitingSA.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Cost stats for dashboard widget ──
app.get('/api/costs', (req, res) => res.json(getCostStats()));

// ── Config endpoint for frontend ──
app.get('/api/config', (req, res) => {
  res.json({
    countries: SUPPORTED_COUNTRIES,
    agents: AGENTS,
    brandName: process.env.BRAND_NAME || 'YourBrand',
    autoPublishThreshold: Number(process.env.AUTO_PUBLISH_SCORE_THRESHOLD || 85),
    maxCostPerArticle: Number(process.env.MAX_COST_PER_ARTICLE_USD || 0.15),
  });
});

// ── Global error handler ──
app.use((err, req, res, next) => {
  logger.error({ err: err.message, stack: err.stack, path: req.path }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  logger.info(`🌐 API server on port ${PORT} (combined mode: API + Worker)`);
  logger.info('🔧 BullMQ workers are running in the same process');
});
