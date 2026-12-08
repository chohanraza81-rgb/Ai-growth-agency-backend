/**
 * Unsplash + Pexels — Royalty-Free Images
 * ─────────────────────────────────────────────────────────────
 * Unsplash: 50 req/hr free. Pexels: 200 req/hr free.
 * Tries Unsplash first; falls back to Pexels on failure.
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, isMockMode } from '../config/logger.js';

const limiter = new Bottleneck({ maxConcurrent: 2, minTime: 800 });

export async function searchImages(query, count = 3, orientation = 'landscape') {
  return limiter.schedule(async () => {
    // Try Unsplash first
    if (process.env.UNSPLASH_ACCESS_KEY) {
      try {
        const res = await axios.get('https://api.unsplash.com/search/photos', {
          params: { query, per_page: count, orientation },
          headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` },
          timeout: 15000,
        });
        const results = (res.data.results || []).map((r) => ({
          id: r.id,
          url: r.urls.regular,
          thumb: r.urls.thumb,
          photographer: r.user?.name,
          alt: r.alt_description || query,
          source: 'unsplash',
        }));
        if (results.length) return results;
      } catch (err) {
        logger.warn({ error: err.message }, 'Unsplash failed, trying Pexels');
      }
    }

    // Fallback to Pexels
    if (process.env.PEXELS_API_KEY) {
      try {
        const res = await axios.get('https://api.pexels.com/v1/search', {
          params: { query, per_page: count, orientation },
          headers: { Authorization: process.env.PEXELS_API_KEY },
          timeout: 15000,
        });
        return (res.data.photos || []).map((p) => ({
          id: String(p.id),
          url: p.src.large2x,
          thumb: p.src.medium,
          photographer: p.photographer,
          alt: p.alt || query,
          source: 'pexels',
        }));
      } catch (err) {
        logger.warn({ error: err.message }, 'Pexels failed');
      }
    }

    // Final fallback: mock
    isMockMode('Unsplash', 'UNSPLASH_ACCESS_KEY');
    return Array.from({ length: count }, (_, i) => ({
      id: `mock-${i}`,
      url: `https://placehold.co/1200x628?text=${encodeURIComponent(query)}+${i + 1}`,
      thumb: `https://placehold.co/400x300?text=${encodeURIComponent(query)}+${i + 1}`,
      photographer: 'Placeholder',
      alt: `${query} image ${i + 1}`,
      source: 'mock',
    }));
  });
}
