/**
 * WordPress REST API
 * ─────────────────────────────────────────────────────────────
 * Requires: self-hosted WP + Application Password.
 * Docs: https://developer.wordpress.org/rest-api/
 * Rate limit: 1 concurrent + 3000ms gap (WP can be slow on shared hosting).
 */
import axios from 'axios';
import Bottleneck from 'bottleneck';
import { logger, isMockMode } from '../config/logger.js';

const limiter = new Bottleneck({ maxConcurrent: 1, minTime: 3000 });
const MOCK = () => isMockMode('WordPress', 'WP_URL');

function authHeader() {
  const creds = `${process.env.WP_USERNAME}:${process.env.WP_APP_PASSWORD}`;
  return 'Basic ' + Buffer.from(creds).toString('base64');
}

export async function publishPost({ title, content, status = 'draft', featuredMediaId = null, meta = {} }) {
  return limiter.schedule(async () => {
    if (MOCK()) {
      logger.warn('WordPress mock — post NOT published');
      return { mockPostId: `mock-${Date.now()}`, link: `${process.env.BRAND_URL || 'https://example.com'}/mock-post` };
    }

    try {
      const res = await axios.post(
        `${process.env.WP_URL}/wp-json/wp/v2/posts`,
        {
          title,
          content,
          status,
          featured_media: featuredMediaId,
          meta,
        },
        {
          headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
          timeout: 30000,
        }
      );

      logger.info({ postId: res.data.id, link: res.data.link }, '✅ WordPress post published');
      return { id: res.data.id, link: res.data.link };
    } catch (err) {
      logger.error({ error: err.message, status: err.response?.status }, 'WordPress publish failed');
      throw new Error(`WordPress publish: ${err.message}`);
    }
  });
}

/**
 * Upload an image to WP media library. Returns media ID for featured_media.
 */
export async function uploadMedia(imageUrl, filename) {
  return limiter.schedule(async () => {
    if (MOCK()) return { id: null, mock: true };
    try {
      const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 20000 });
      const buffer = Buffer.from(imgRes.data);
      const res = await axios.post(
        `${process.env.WP_URL}/wp-json/wp/v2/media`,
        buffer,
        {
          headers: {
            Authorization: authHeader(),
            'Content-Type': 'image/jpeg',
            'Content-Disposition': `attachment; filename="${filename}"`,
          },
          timeout: 30000,
        }
      );
      logger.info({ mediaId: res.data.id }, '✅ WP media uploaded');
      return { id: res.data.id, url: res.data.source_url };
    } catch (err) {
      logger.error({ error: err.message }, 'WP media upload failed');
      return { id: null, error: err.message };
    }
  });
}
