/**
 * Pino Logger + Cost Ledger
 * ─────────────────────────────────────────────────────────────
 * WHY: Every paid API call needs to be tracked in real USD so the dashboard
 * shows "Today's Spend: $X.XX". Without this, you'll blow through $100 in
 * DataForSEO without realizing it.
 *
 * HOW: trackCost() is called by every service AFTER the API returns.
 * getCostStats() feeds the dashboard widget.
 * isMockMode() returns true if the API key is missing → triggers fallback.
 */
import pino from 'pino';

export const logger = pino({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  formatters: { level: (label) => ({ level: label }) },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: { service: 'ai-agency', env: process.env.NODE_ENV || 'development' },
});

// ── In-memory cost ledger (resets daily at midnight) ──
const costLedger = {
  total: 0,
  today: 0,
  byService: {},
  dayStart: new Date().toDateString(),
  calls: 0,
};

/**
 * Record a cost. Called by every service after successful API call.
 * @param {string} service - 'gemini' | 'dataforseo' | 'originality' | ...
 * @param {number} costUsd - e.g. 0.0025
 * @param {object} meta - extra fields for debugging (tokens, endpoint, etc.)
 */
export function trackCost(service, costUsd, meta = {}) {
  const today = new Date().toDateString();
  if (today !== costLedger.dayStart) {
    // Reset daily counters at midnight
    costLedger.today = 0;
    costLedger.byService = {};
    costLedger.dayStart = today;
  }

  costLedger.total += costUsd;
  costLedger.today += costUsd;
  costLedger.calls += 1;
  costLedger.byService[service] = (costLedger.byService[service] || 0) + costUsd;

  logger.info(
    {
      service,
      cost_usd: Number(costUsd.toFixed(6)),
      total_today: Number(costLedger.today.toFixed(4)),
      calls: costLedger.calls,
      ...meta,
    },
    `💰 API cost: $${costUsd.toFixed(4)} @ ${service}`
  );
}

export function getCostStats() {
  return {
    total: Number(costLedger.total.toFixed(4)),
    today: Number(costLedger.today.toFixed(4)),
    calls: costLedger.calls,
    byService: Object.fromEntries(
      Object.entries(costLedger.byService).map(([k, v]) => [k, Number(v.toFixed(4))])
    ),
    dayStart: costLedger.dayStart,
  };
}

/**
 * Return true if the env var is missing. Logs a warning once per call.
 * Services use this at the top of every function to decide mock vs real.
 */
export function isMockMode(serviceName, envKey) {
  const missing = !process.env[envKey];
  if (missing) {
    logger.warn(
      { service: serviceName, missing: envKey },
      `⚠️  MOCK MODE: ${envKey} not set. ${serviceName} is returning sample data.`
    );
  }
  return missing;
}
