/**
 * VISUAL & SOCIAL HACKER
 * ─────────────────────────────────────────────────────────────
 * Generates:
 *   - 3 Pinterest pins (title + description + image)
 *   - 1 YouTube video script (hook + body + CTA)
 */
import { generateText } from '../services/gemini.js';
import { searchImages } from '../services/unsplash.js';
import { getTrends } from '../services/pinterest.js';
import { logger } from '../config/logger.js';

export async function runVisualSocialHacker(article, country = 'US') {
  logger.info({ title: article.title }, '🎨 Visual & Social Hacker started');

  const [images, trends] = await Promise.all([
    searchImages(article.title, 3),
    getTrends(article.keyword || article.title, country),
  ]);

  const prompt = `Create social content for this article: "${article.title}"

Return STRICT JSON (no markdown, no code fences):
{
  "pins": [
    { "title": "<pin title, max 100 chars, clickbaity>", "description": "<150 chars>" },
    { "title": "...", "description": "..." },
    { "title": "...", "description": "..." }
  ],
  "videoScript": {
    "hook": "<10-second hook>",
    "body": "<60-second script body>",
    "cta": "<10-second CTA>"
  }
}`;

  const { text } = await generateText(prompt, { temperature: 0.7 });

  let parsed;
  try {
    parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
  } catch {
    logger.warn('Failed to parse visual JSON — using fallback');
    parsed = {
      pins: [
        { title: article.title, description: article.metaDescription || '' },
        { title: `Best ${article.keyword || 'Picks'} 2026`, description: '' },
        { title: `${article.keyword || 'Product'} — Real Review`, description: '' },
      ],
      videoScript: { hook: '', body: '', cta: '' },
    };
  }

  const pins = parsed.pins.map((p, i) => ({
    ...p,
    imageUrl: images[i % images.length]?.url,
    imageThumb: images[i % images.length]?.thumb,
    imageSource: images[i % images.length]?.source,
  }));

  logger.info({ pins: pins.length }, '🎨 Visual Hacker done');
  return {
    agent: 'visualSocial',
    pins,
    videoScript: parsed.videoScript,
    pinterestTrends: trends,
  };
}
