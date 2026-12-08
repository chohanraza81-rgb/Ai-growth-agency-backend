/**
 * MONETIZATION SPECIALIST
 * ─────────────────────────────────────────────────────────────
 * Injects Amazon comparison table + affiliate disclosure into article.
 */
import { searchProducts } from '../services/amazon.js';
import { generateText } from '../services/gemini.js';
import { logger } from '../config/logger.js';

export async function runMonetizationSpecialist(article, country = 'US') {
  logger.info({ title: article.title }, '💰 Monetization Specialist started');

  const products = await searchProducts(article.keyword || article.title, 3, country);

  const prompt = `Insert a "Top Picks" comparison table near the top of this article (after the first paragraph).

PRODUCTS:
${products.map((p, i) => `${i + 1}. [${p.title}](${p.url}) — ${p.price}`).join('\n')}

RULES:
- Use a markdown table
- Add this disclosure sentence right after the table: "_This post contains affiliate links. If you buy through them, I earn a small commission at no extra cost to you._"
- Keep the rest of the article unchanged

Return ONLY the full updated article in markdown.

ARTICLE:
${article.content}`;

  const { text } = await generateText(prompt, { temperature: 0.5 });

  logger.info({ products: products.length }, '💰 Monetization done');
  return { ...article, content: text, products };
}
