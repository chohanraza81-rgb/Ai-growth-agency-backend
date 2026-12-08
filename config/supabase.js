/**
 * Supabase Client + Safe DB Helpers
 * ─────────────────────────────────────────────────────────────
 * WHY: All DB writes go through these helpers so:
 *   1. If Supabase is down/missing, we log & skip — pipeline doesn't crash.
 *   2. Every write is logged for debugging.
 *   3. Errors bubble up but as clean messages.
 */
import { createClient } from '@supabase/supabase-js';
import { logger, isMockMode } from './logger.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (isMockMode('Supabase', 'SUPABASE_URL')) {
  logger.error('❌ Supabase not configured — DB writes will be silently skipped.');
}

export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: false } })
  : null;

/**
 * Insert a row. Returns the inserted row (with id) or null if DB missing.
 */
export async function dbInsert(table, row) {
  if (!supabase) {
    logger.warn({ table }, 'Supabase unavailable — skipping insert');
    return null;
  }
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) {
    logger.error({ table, error: error.message, code: error.code }, '❌ DB insert failed');
    throw error;
  }
  logger.debug({ table, id: data.id }, '✅ DB insert OK');
  return data;
}

/**
 * Update a row by id. Returns updated row or null.
 */
export async function dbUpdate(table, id, patch) {
  if (!supabase) return null;
  const { data, error } = await supabase.from(table).update(patch).eq('id', id).select().single();
  if (error) {
    logger.error({ table, id, error: error.message }, '❌ DB update failed');
    throw error;
  }
  return data;
}

/**
 * Query multiple rows with filters.
 */
export async function dbSelect(table, filters = {}, limit = 100) {
  if (!supabase) return [];
  let q = supabase.from(table).select('*').limit(limit);
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  const { data, error } = await q;
  if (error) {
    logger.error({ table, error: error.message }, '❌ DB select failed');
    throw error;
  }
  return data || [];
}
