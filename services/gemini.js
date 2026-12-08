/**
 * Gemini 1.5 Pro — The Brain
 * ─────────────────────────────────────────────────────────────
 * Used by: Human Architect, Zero-Detection Loop, Monetization,
 *          Visual Hacker, Quality Auditor, AdSense Auditor.
 *
 * Rate limiting: max 2 concurrent + 500ms gap → protects free tier.
 * Cost tracking: every response's token counts logged.
 * Retry: BullMQ handles retries; this layer is "fail fast" so BullMQ can requeue.
 */
import { GoogleGenerativeAI } from '@google/generative-ai';
import Bottleneck from 'bottleneck';
import { logger, trackCost, isMockMode } from '../config/logger.js';
import { COSTS } from '../config/constants.js';

const limiter = new Bottleneck({ maxConcurrent: 2, minTime: 500 });
const MOCK = () => isMockMode('Gemini', 'GEMINI_API_KEY');

let client = null;
function getClient() {
  if (!client && !MOCK()) client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  return client;
}

/**
 * Generate text with Gemini.
 * @param {string} prompt
 * @param {object} opts - { temperature, maxTokens }
 * @returns {Promise<{text: string, usage: object}>}
 */
export async function generateText(prompt, { temperature = 0.7, maxTokens = 4000 } = {}) {
  return limiter.schedule(async () => {
    if (MOCK()) {
      logger.warn('Gemini mock — returning placeholder');
      return {
        text: `[MOCK GEMINI OUTPUT]\n\nPrompt was: "${prompt.slice(0, 120)}..."\n\nAdd GEMINI_API_KEY to get real AI content.`,
        usage: { promptTokenCount: 0, candidatesTokenCount: 0 },
      };
    }

    try {
      const model = getClient().getGenerativeModel({
        model: process.env.GEMINI_MODEL || 'gemini-1.5-pro',
        generationConfig: { temperature, maxOutputTokens: maxTokens },
      });

      const result = await model.generateContent(prompt);
      const text = result.response.text();
      const usage = result.response.usageMetadata || {};

      const cost =
        ((usage.promptTokenCount || 0) / 1000) * COSTS.gemini_input_per_1k +
        ((usage.candidatesTokenCount || 0) / 1000) * COSTS.gemini_output_per_1k;

      trackCost('gemini', cost, {
        tokens_in: usage.promptTokenCount || 0,
        tokens_out: usage.candidatesTokenCount || 0,
      });

      logger.debug({ chars: text.length, temperature }, 'Gemini response received');
      return { text, usage };
    } catch (err) {
      logger.error({ error: err.message, status: err.status }, 'Gemini call failed');
      throw new Error(`Gemini failed: ${err.message}`);
    }
  });
}
