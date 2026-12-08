/**
 * YouTube Data API v3
 * ─────────────────────────────────────────────────────────────
 * Used for trend discovery (video titles + views).
 * Free tier: 10K units/day. Search = 100 units. So ~100 searches/day safe.
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, isMockMode } from '../config/logger.js';

const limiter = new Bottleneck({ maxConcurrent: 2, minTime: 500 });
const MOCK = () => isMockMode('YouTube', 'YOUTUBE_API_KEY');

export async function searchTrendingVideos(query, maxResults = 10) {
  return limiter.schedule(async () => {
    if (MOCK()) {
      return [
        { title: `${query} — Ultimate Guide 2026`, videoId: 'mock-1', channel: 'TechChannel' },
        { title: `${query} Explained in 5 Minutes`, videoId: 'mock-2', channel: 'QuickTech' },
      ];
    }

    try {
      const res = await axios.get('https://www.googleapis.com/youtube/v3/search', {
        params: {
          part: 'snippet',
          q: query,
          type: 'video',
          maxResults,
          order: 'viewCount',
          key: process.env.YOUTUBE_API_KEY,
        },
        timeout: 20000,
      });

      return (res.data.items || []).map((it) => ({
        title: it.snippet.title,
        videoId: it.id.videoId,
        channel: it.snippet.channelTitle,
        publishedAt: it.snippet.publishedAt,
      }));
    } catch (err) {
      logger.error({ error: err.message }, 'YouTube search failed');
      return [];
    }
  });
}
