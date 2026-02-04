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
 * Extract content using scroll actions for infinite scroll pages
 * Specifically designed for YouTube Music playlists and similar SPAs
 *
 * Uses JavaScript-based scrolling to load all content before extraction.
 * Scrolls until track count stabilizes (3 consecutive checks with no new content).
 */
export async function extractWithFirecrawlScroll(
  url: string,
  log: ReturnType<typeof logger.child>,
  options?: {
    maxIterations?: number; // Default: 50
    scrollPauseMs?: number; // Default: 1500
    stableThreshold?: number; // Default: 3 (rounds with no new content before stopping)
  }
): Promise<ScrapingResult> {
  const maxIterations = options?.maxIterations ?? 50;
  const scrollPauseMs = options?.scrollPauseMs ?? 1500;
  const stableThreshold = options?.stableThreshold ?? 3;

  log.debug('Starting Firecrawl scroll extraction', {
    url,
    maxIterations,
    scrollPauseMs,
    stableThreshold,
  });

  if (!isFirecrawlConfigured()) {
    throw new ScrapingError(
      'Firecrawl API key not configured. Add FIRECRAWL_API_KEY to environment variables.',
      'E011',
      false
    );
  }

  try {
    const client = getFirecrawlClient();

    // JavaScript that scrolls to bottom repeatedly until no new content loads
    // Works for YouTube Music playlists and other infinite scroll pages
    const infiniteScrollScript = `
      (async function() {
        const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

        // Track selectors for YouTube Music playlists
        // Primary: individual track items, Fallback: any list item or row element
        const trackSelectors = [
          'ytmusic-responsive-list-item-renderer',
          'ytmusic-playlist-shelf-renderer .style-scope',
          '[class*="playlist"] [class*="item"]',
          '[class*="track"]',
          'tr[class*="track"]',
          'li[class*="track"]',
        ];

        function countTracks() {
          for (const selector of trackSelectors) {
            const elements = document.querySelectorAll(selector);
            if (elements.length > 0) {
              return elements.length;
            }
          }
          // Fallback: count any substantial list items
          return document.querySelectorAll('ytmusic-responsive-list-item-renderer, [role="row"]').length;
        }

        let previousCount = countTracks();
        let stableRounds = 0;
        const maxStable = ${stableThreshold};
        const maxIterations = ${maxIterations};
        const scrollPause = ${scrollPauseMs};

        for (let i = 0; i < maxIterations; i++) {
          // Scroll to the bottom of the page
          window.scrollTo(0, document.body.scrollHeight);

          // Wait for new content to load
          await delay(scrollPause);

          // Count current tracks
          const currentCount = countTracks();

          if (currentCount === previousCount) {
            stableRounds++;
            if (stableRounds >= maxStable) {
              // No new content for multiple rounds, we're done
              break;
            }
          } else {
            // New content loaded, reset stability counter
            stableRounds = 0;
          }

          previousCount = currentCount;
        }

        return {
          trackCount: previousCount,
          scrollIterations: ${maxIterations} - stableRounds,
          completed: stableRounds >= maxStable,
        };
      })();
    `;

    // Build actions: initial wait, scroll script, final wait
    const actions: Array<
      | { type: 'wait'; milliseconds: number }
      | { type: 'executeJavascript'; script: string }
    > = [
      // Wait for initial page load
      { type: 'wait', milliseconds: 3000 },
      // Execute scroll script to load all content
      { type: 'executeJavascript', script: infiniteScrollScript },
      // Final wait for content to stabilize
      { type: 'wait', milliseconds: 2000 },
    ];

    const result = await client.scrapeUrl(url, {
      formats: ['markdown'],
      waitFor: 3000,
      timeout: 60000, // Max timeout for scroll-heavy pages
      actions,
    });

    // V1 API returns {success, error, ...} instead of throwing
    if (!result.success) {
      log.warn('Firecrawl scroll returned failure', {
        error: result.error,
        url,
      });
      throw new ScrapingError(
        result.error || 'Firecrawl scroll scrape failed',
        'E012',
        true
      );
    }

    const textContent = result.markdown || '';
    const pageTitle = result.metadata?.title || 'YouTube Music Playlist';

    // Log JavaScript execution result if available
    const actionsResult = result.actions as {
      javascriptReturns?: Array<{ type: string; value: unknown }>;
    } | undefined;
    const jsResult = actionsResult?.javascriptReturns?.[0]?.value as {
      trackCount?: number;
      scrollIterations?: number;
      completed?: boolean;
    } | undefined;

    if (jsResult) {
      log.info('Scroll extraction results', {
        trackCount: jsResult.trackCount,
        scrollIterations: jsResult.scrollIterations,
        completed: jsResult.completed,
      });
    }

    if (!textContent) {
      throw new ScrapingError(
        'Firecrawl scroll returned empty content',
        'E012',
        true
      );
    }

    log.debug('Firecrawl scroll extraction complete', {
      contentLength: textContent.length,
      pageTitle,
      trackCount: jsResult?.trackCount,
    });

    return {
      textContent,
      pageTitle,
      method: 'firecrawl-scroll',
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
