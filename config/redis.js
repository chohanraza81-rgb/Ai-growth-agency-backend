/**
 * Redis Connection (for BullMQ)
 * ─────────────────────────────────────────────────────────────
 * WHY: BullMQ requires a persistent Redis connection. Railway's Redis plugin
 * auto-injects REDIS_URL. `maxRetriesPerRequest: null` is MANDATORY for BullMQ.
 */
import IORedis from 'ioredis';
import { logger } from './logger.js';

const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

export const redis = new IORedis(url, {
  maxRetriesPerRequest: null,   // REQUIRED by BullMQ
  enableReadyCheck: false,
  retryStrategy: (times) => Math.min(times * 500, 5000),
  lazyConnect: false,
});

redis.on('connect', () => logger.info('✅ Redis connected'));
redis.on('ready', () => logger.info('✅ Redis ready'));
redis.on('error', (err) => logger.error({ err: err.message }, '❌ Redis error'));
redis.on('reconnecting', () => logger.warn('🔄 Redis reconnecting'));

export default redis;
