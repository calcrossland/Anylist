/**
 * Firecrawl API Scraper
 *
 * Extracts content from JavaScript-heavy websites using Firecrawl's
 * cloud browser rendering service. Returns LLM-ready markdown.
 */

import { FirecrawlAppV1 } from '@mendable/firecrawl-js';

import { logger } from '@/lib/logger';
import type { ScrapingResult } from './scraper';
import { ScrapingError } from './scraper';

// Initialize Firecrawl client (lazy initialization)
// Using V1 API as it's more stable for action-based scraping
let firecrawlClient: FirecrawlAppV1 | null = null;

function getFirecrawlClient(): FirecrawlAppV1 {
  if (!firecrawlClient) {
    const apiKey = process.env.FIRECRAWL_API_KEY;

    if (!apiKey) {
      throw new ScrapingError(
        'Firecrawl API key not configured',
        'E011',
        false
      );
    }

    firecrawlClient = new FirecrawlAppV1({ apiKey });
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
 * Standard mode with 3s wait
 */
export async function extractWithFirecrawl(
  url: string,
  log: ReturnType<typeof logger.child>
): Promise<ScrapingResult> {
  return extractWithFirecrawlInternal(url, log, {
    waitFor: 3000,
    method: 'firecrawl',
  });
}

/**
 * Extract content with extended wait time (10s) for slow-loading JS
 */
export async function extractWithFirecrawlExtended(
  url: string,
  log: ReturnType<typeof logger.child>
): Promise<ScrapingResult> {
  return extractWithFirecrawlInternal(url, log, {
    waitFor: 10000,
    method: 'firecrawl-extended',
  });
}

/**
 * Extract content with interactive actions (click tracklist buttons)
 *
 * Uses JavaScript execution to click elements by text content since Firecrawl
 * doesn't support Playwright-style :has-text() selectors.
 */
export async function extractWithFirecrawlInteractive(
  url: string,
  log: ReturnType<typeof logger.child>,
  clickScript?: string
): Promise<ScrapingResult> {
  log.debug('Starting Firecrawl interactive extraction', { url });

  if (!isFirecrawlConfigured()) {
    throw new ScrapingError(
      'Firecrawl API key not configured. Add FIRECRAWL_API_KEY to environment variables.',
      'E011',
      false
    );
  }

  try {
    const client = getFirecrawlClient();

    // Import the click script generator dynamically to avoid circular dependencies
    const { getTracklistClickScript } = await import('./tracklist-detector');
    const jsClickScript = clickScript || getTracklistClickScript();

    // Build actions: wait for page, execute JS to click tracklist elements, wait for content
    // Keep wait times short to avoid timeouts (total actions < 10s)
    const actions: Array<
      | { type: 'wait'; milliseconds: number }
      | { type: 'executeJavascript'; script: string }
      | { type: 'scroll'; direction: 'down' | 'up' }
    > = [
      // Wait for page to fully load
      { type: 'wait', milliseconds: 2000 },

      // Execute JavaScript to click all tracklist-related elements
      { type: 'executeJavascript', script: jsClickScript },

      // Wait for dynamic content to load after clicks
      { type: 'wait', milliseconds: 2000 },
    ];

    const result = await client.scrapeUrl(url, {
      formats: ['markdown'],
      waitFor: 3000, // Initial page load wait
      timeout: 60000, // Longer timeout for interactions
      actions,
    });

    // V1 API returns {success, error, ...} instead of throwing
    if (!result.success) {
      log.warn('Firecrawl interactive returned failure', {
        error: result.error,
        url,
      });
      throw new ScrapingError(
        result.error || 'Firecrawl interactive scrape failed',
        'E012',
        true
      );
    }

    const textContent = result.markdown || '';
    const pageTitle = result.metadata?.title || 'Untitled';

    // Log JavaScript execution result if available
    const actionsResult = result.actions as {
      javascriptReturns?: Array<{ type: string; value: unknown }>;
    } | undefined;
    const jsResult = actionsResult?.javascriptReturns?.[0];
    if (jsResult) {
      log.debug('JavaScript click result', { jsResult });
    }

    if (!textContent) {
      throw new ScrapingError(
        'Firecrawl interactive returned empty content',
        'E012',
        true
      );
    }

    log.debug('Firecrawl interactive extraction complete', {
      contentLength: textContent.length,
      pageTitle,
      jsExecuted: !!jsResult,
    });

    return {
      textContent,
      pageTitle,
      method: 'firecrawl-interactive',
    };
  } catch (error) {
    return handleFirecrawlError(error, log);
  }
}

/**
 * Internal extraction function with configurable options
 */
async function extractWithFirecrawlInternal(
  url: string,
  log: ReturnType<typeof logger.child>,
  options: { waitFor: number; method: 'firecrawl' | 'firecrawl-extended' }
): Promise<ScrapingResult> {
  log.debug(`Starting Firecrawl extraction (${options.method})`, { url, waitFor: options.waitFor });

  if (!isFirecrawlConfigured()) {
    throw new ScrapingError(
      'Firecrawl API key not configured. Add FIRECRAWL_API_KEY to environment variables.',
      'E011',
      false
    );
  }

  try {
    const client = getFirecrawlClient();

    // V1 API returns {success, error, ...} instead of throwing
    const result = await client.scrapeUrl(url, {
      formats: ['markdown'],
      waitFor: options.waitFor,
      timeout: options.waitFor + 30000, // waitFor + buffer
    });

    if (!result.success) {
      log.warn('Firecrawl scrape returned failure', {
        error: result.error,
        url,
        method: options.method,
      });
      throw new ScrapingError(
        result.error || 'Firecrawl scrape failed',
        'E012',
        true
      );
    }

    const textContent = result.markdown || '';
    const pageTitle = result.metadata?.title || 'Untitled';

    if (!textContent) {
      throw new ScrapingError(
        'Firecrawl returned empty content',
        'E012',
        true
      );
    }

    log.debug(`Firecrawl extraction complete (${options.method})`, {
      contentLength: textContent.length,
      pageTitle,
    });

    return {
      textContent,
      pageTitle,
      method: options.method,
    };
  } catch (error) {
    return handleFirecrawlError(error, log);
  }
}

/**
 * Handle Firecrawl errors consistently
 * Handles both standard Error objects and SdkError from Firecrawl
 */
function handleFirecrawlError(error: unknown, log: ReturnType<typeof logger.child>): never {
  if (error instanceof ScrapingError) {
    throw error;
  }

  // Extract error message from various error formats
  let errorMessage = 'Unknown error';
  let errorCode: string | undefined;

  if (error && typeof error === 'object') {
    // Handle SdkError from Firecrawl SDK (has code, status, details)
    const sdkError = error as {
      message?: string;
      code?: string;
      status?: number;
      details?: { error?: string; code?: string };
    };

    // Try to get message from various sources
    if (sdkError.message && typeof sdkError.message === 'string') {
      errorMessage = sdkError.message;
    } else if (sdkError.details?.error) {
      errorMessage = sdkError.details.error;
    }

    errorCode = sdkError.code || sdkError.details?.code;
  } else if (typeof error === 'string') {
    errorMessage = error;
  }

  // Check for rate limiting
  if (
    errorMessage.includes('rate limit') ||
    errorMessage.includes('429') ||
    errorMessage.includes('quota') ||
    errorCode === 'RATE_LIMIT'
  ) {
    throw new ScrapingError(
      'Firecrawl rate limit exceeded. Please try again later.',
      'E006',
      true
    );
  }

  // Check for timeout errors
  if (
    errorMessage.includes('timeout') ||
    errorMessage.includes('timed out') ||
    errorCode === 'SCRAPE_TIMEOUT'
  ) {
    throw new ScrapingError(
      'Page took too long to load. Please try again.',
      'E011',
      true
    );
  }

  // Check for service errors
  if (
    errorMessage.includes('500') ||
    errorMessage.includes('503')
  ) {
    throw new ScrapingError(
      'Firecrawl service temporarily unavailable',
      'E011',
      true
    );
  }

  // Properly serialize error for logging
  const errorDetails = {
    message: errorMessage,
    code: errorCode,
    type: error?.constructor?.name,
    // Safely stringify the entire error object
    raw: (() => {
      try {
        return JSON.stringify(error, Object.getOwnPropertyNames(error), 2);
      } catch {
        return String(error);
      }
    })(),
  };

  log.error('Firecrawl unexpected error', error, errorDetails);
  throw new ScrapingError(errorMessage || 'Firecrawl extraction failed', 'E012', false);
}
