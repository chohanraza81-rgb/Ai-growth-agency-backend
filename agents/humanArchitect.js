/**
 * HUMAN ARCHITECT — Article Writer
 * ─────────────────────────────────────────────────────────────
 * Input: keyword + niche + country
 * Output: Article with title, meta, content (markdown)
 *
 * Prompt is engineered to sound human: contractions, varied sentences,
 * banned AI-cliché words, first-person opinion.
 */
import { generateText } from '../services/gemini.js';
import { logger } from '../config/logger.js';

const BANNED_WORDS = ['delve', 'tapestry', 'landscape', 'realm', 'navigate', 'leverage', 'unleash', 'testament'];

export async function runHumanArchitect(keyword, niche = '', country = 'US') {
  logger.info({ keyword, niche, country }, '🏛️  Human Architect started');

  const prompt = `You are a tech-savvy human writer. Write a comprehensive, SEO-optimized article.

KEYWORD: "${keyword}"
NICHE: ${niche || 'general'}
TARGET AUDIENCE COUNTRY: ${country}
TARGET LENGTH: 1500-2000 words

RULES (strict):
- Use contractions freely (it's, don't, won't, you're)
- Vary sentence length — mix 5-word punchy sentences with longer ones
- Use first-person where natural: "I tested", "In my experience"
- Include ONE opinionated take somewhere ("Honestly, I'd skip...")
- Add conversational transitions: "Here's the thing...", "Look...", "Bottom line:"
- FORBIDDEN WORDS: ${BANNED_WORDS.join(', ')}
- Include H2 subheadings (##) and a conclusion
- No fluff, no filler, plain English

OUTPUT FORMAT (strict):
Line 1: TITLE: <title>
Line 2: META: <150 char meta description>
Line 3: (blank)
Line 4+: article body in markdown`;

  const { text } = await generateText(prompt, { temperature: 0.85, maxTokens: 4500 });

  // Parse TITLE / META from output
  const lines = text.split('\n');
  const titleLine = lines.find((l) => l.startsWith('TITLE:')) || '';
  const metaLine = lines.find((l) => l.startsWith('META:')) || '';
  const title = titleLine.replace('TITLE:', '').trim() || `Best Guide: ${keyword}`;
  const metaDescription = metaLine.replace('META:', '').trim() || '';
  const body = lines
    .filter((l) => !l.startsWith('TITLE:') && !l.startsWith('META:'))
    .join('\n')
    .trim();

  logger.info({ keyword, title, chars: body.length }, '🏛️  Human Architect done');

  return {
    agent: 'humanArchitect',
    keyword,
    niche,
    country,
    title,
    metaDescription,
    content: body,
  };
}
