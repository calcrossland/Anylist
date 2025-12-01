/**
 * Firecrawl API Scraper
 *
 * Extracts content from JavaScript-heavy websites using Firecrawl's
 * cloud browser rendering service. Returns LLM-ready markdown.
 */

import FirecrawlApp from '@mendable/firecrawl-js';

import { logger } from '@/lib/logger';
import type { ScrapingResult } from './scraper';
import { ScrapingError } from './scraper';

// Initialize Firecrawl client (lazy initialization)
let firecrawlClient: FirecrawlApp | null = null;

function getFirecrawlClient(): FirecrawlApp {
  if (!firecrawlClient) {
    const apiKey = process.env.FIRECRAWL_API_KEY;

    if (!apiKey) {
      throw new ScrapingError(
        'Firecrawl API key not configured',
        'E011',
        false
      );
    }

    firecrawlClient = new FirecrawlApp({ apiKey });
  }

  return firecrawlClient;
}

/**
 * Check if Firecrawl is configured
 */
export function isFirecrawlConfigured(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY);
}

/**
 * Extract content from a URL using Firecrawl (JavaScript rendering)
 */
export async function extractWithFirecrawl(
  url: string,
  log: ReturnType<typeof logger.child>
): Promise<ScrapingResult> {
  log.debug('Starting Firecrawl extraction', { url });

  if (!isFirecrawlConfigured()) {
    throw new ScrapingError(
      'Firecrawl API key not configured. Add FIRECRAWL_API_KEY to environment variables.',
      'E011',
      false
    );
  }

  try {
    const client = getFirecrawlClient();

    // SDK returns Document directly and throws on errors
    const result = await client.scrape(url, {
      formats: ['markdown'],
      waitFor: 3000, // Wait 3s for dynamic content to load
      timeout: 30000, // 30s total timeout
    });

    const textContent = result.markdown || '';
    const pageTitle = result.metadata?.title || 'Untitled';

    if (!textContent) {
      throw new ScrapingError(
        'Firecrawl returned empty content',
        'E012',
        true
      );
    }

    log.debug('Firecrawl extraction complete', {
      contentLength: textContent.length,
      pageTitle,
    });

    return {
      textContent,
      pageTitle,
      method: 'firecrawl',
    };
  } catch (error) {
    if (error instanceof ScrapingError) {
      throw error;
    }

    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';

    // Check for rate limiting
    if (
      errorMessage.includes('rate limit') ||
      errorMessage.includes('429') ||
      errorMessage.includes('quota')
    ) {
      throw new ScrapingError(
        'Firecrawl rate limit exceeded. Please try again later.',
        'E006',
        true
      );
    }

    // Check for service errors
    if (
      errorMessage.includes('500') ||
      errorMessage.includes('503') ||
      errorMessage.includes('timeout')
    ) {
      throw new ScrapingError(
        'Firecrawl service temporarily unavailable',
        'E011',
        true
      );
    }

    log.error('Firecrawl unexpected error', { error });
    throw new ScrapingError(errorMessage, 'E012', false);
  }
}
