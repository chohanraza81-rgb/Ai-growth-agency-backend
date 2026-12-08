/**
 * Shared Constants
 * ─────────────────────────────────────────────────────────────
 * WHY: Location codes, supported countries, and pricing tables change rarely.
 * Keeping them here means ONE place to update when DataForSEO adds a country.
 */

// DataForSEO location_code values — from their official docs.
// Used by: dataforseo.js (keywords, SERP, AI overview, backlinks)
export const LOCATION_CODES = {
  US: 2840,
  UK: 2826,
  CA: 2124,
  AU: 2036,
  IN: 2356,
  DE: 2276,
  FR: 2250,
  PK: 2586,
  AE: 2784,
  SG: 2702,
};

export const LANGUAGE_CODES = {
  US: 'en', UK: 'en', CA: 'en', AU: 'en', IN: 'en',
  DE: 'de', FR: 'fr', PK: 'en', AE: 'en', SG: 'en',
};

export const SUPPORTED_COUNTRIES = Object.keys(LOCATION_CODES);

// Approximate USD cost per API call. Used for cost tracking.
export const COSTS = {
  gemini_input_per_1k: 0.00025,
  gemini_output_per_1k: 0.0005,
  dataforseo_serp: 0.002,
  dataforseo_keywords: 0.075,
  dataforseo_ai_overview: 0.002,
  dataforseo_backlinks: 0.05,
  originality_per_100_words: 0.01,
  apify_actor_run: 0.05,
};

// Agent registry — used by worker + server to validate agent names.
export const AGENTS = [
  'spy',
  'architect',
  'zeroDetection',
  'visualSocial',
  'monetization',
  'geo',
  'qualityAudit',
  'backlink',
  'adsenseAudit',
];
