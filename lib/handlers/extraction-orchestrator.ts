/**
 * Extraction Orchestrator
 *
 * Manages progressive extraction escalation for tracklist-aware extraction.
 * Uses tracklist keywords as a signal to trigger deeper extraction methods
 * when initial methods fail to find tracks.
 *
 * Escalation Stages:
 * 1. Cheerio Basic - Standard HTML extraction + signal detection
 * 2. Embedded Data - Parse JSON-LD, Next.js RSC, __NEXT_DATA__
 * 3. Firecrawl Extended - 10s wait for JS execution
 * 4. Firecrawl Interactive - Click tracklist buttons
 */

import { logger } from '@/lib/logger';
import type { ScrapingResult } from './scraper';
import { ScrapingError } from './scraper';
import { extractWithCheerio, isContentSufficient } from './cheerio-scraper';
import {
  extractWithFirecrawlExtended,
  extractWithFirecrawlInteractive,
  extractWithFirecrawlScroll,
  isFirecrawlConfigured,
} from './firecrawl-scraper';
import { extractFromEmbeddedData } from './embedded-data-extractor';
import {
  detectTracklistSignal,
  hasVisibleTracks,
  type TracklistSignal,
} from './tracklist-detector';
import { getPlatformConfig } from './platform-router';

export interface OrchestrationResult extends ScrapingResult {
  /** Whether tracklist signal was detected (for E003 vs E013 differentiation) */
  tracklistSignalDetected: boolean;
  /** All stages attempted during extraction */
  stagesAttempted: string[];
}

interface StageResult {
  success: boolean;
  result?: ScrapingResult;
  error?: string;
}

/**
 * Main orchestrator entry point
 * Replaces the simple extractContent() function in route.ts
 */
export async function orchestrateExtraction(
  url: string,
  log: ReturnType<typeof logger.child>
): Promise<OrchestrationResult> {
  const stagesAttempted: string[] = [];
  let tracklistSignal: TracklistSignal = {
    detected: false,
    confidence: 'none',
    indicators: [],
  };

  log.info('Starting orchestrated extraction', { url });

  // Check platform strategy - respect firecrawl-only
  const platform = getPlatformConfig(url);

  if (platform.strategy === 'firecrawl-only') {
    log.info('Platform requires Firecrawl, skipping free methods', {
      platform: platform.name,
      strategy: platform.strategy,
    });

    // Check if Firecrawl is available
    if (!isFirecrawlConfigured()) {
      throw new ScrapingError(
        'Firecrawl required but not configured',
        'E012',
        false
      );
    }

    // Go straight to Firecrawl Extended (Stage 3)
    return await runFirecrawlOnlyStrategy(url, log, stagesAttempted);
  }

  if (platform.strategy === 'firecrawl-scroll') {
    log.info('Platform requires scroll-based extraction', {
      platform: platform.name,
      strategy: platform.strategy,
    });

    // Check if Firecrawl is available
    if (!isFirecrawlConfigured()) {
      throw new ScrapingError(
        'Firecrawl required but not configured',
        'E012',
        false
      );
    }

    // Use scroll extraction for infinite scroll pages (YouTube Music playlists)
    return await runFirecrawlScrollStrategy(url, log, stagesAttempted);
  }

  // Stage 1: Cheerio Basic
  const cheerioResult = await runStage('cheerio-basic', stagesAttempted, async () => {
    const result = await extractWithCheerio(url, log);

    // Capture tracklist signal from Cheerio result
    if (result.tracklistSignal) {
      tracklistSignal = result.tracklistSignal;
    }

    // Check if content appears to have visible tracks
    if (isContentSufficient(result) && hasVisibleTracks(result.textContent)) {
      return { success: true, result };
    }

    // If tracklist signal detected but no visible tracks, continue escalation
    if (tracklistSignal.detected) {
      log.info('Tracklist signal detected, will escalate if needed', {
        confidence: tracklistSignal.confidence,
        indicators: tracklistSignal.indicators,
      });
    }

    // Return Cheerio result - it may still be useful even if not "sufficient"
    return { success: isContentSufficient(result), result };
  });

  // If Cheerio succeeded with visible tracks, return early
  if (cheerioResult.success && cheerioResult.result) {
    return {
      ...cheerioResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  // Stage 2: Embedded Data Extraction (if we have raw HTML)
  const rawHtml = cheerioResult.result?.rawHtml;
  const cheerioPageTitle = cheerioResult.result?.pageTitle;
  if (rawHtml && cheerioPageTitle) {
    const embeddedResult = await runStage('embedded-data', stagesAttempted, async () => {
      const extracted = extractFromEmbeddedData(rawHtml);

      if (extracted.tracks.length > 0) {
        // Convert embedded tracks to text content for AI processing
        const textContent = formatEmbeddedTracksAsText(extracted.tracks);

        return {
          success: true,
          result: {
            textContent,
            pageTitle: cheerioPageTitle,
            method: 'embedded-data' as const,
            tracklistSignal,
          },
        };
      }

      return { success: false };
    });

    if (embeddedResult.success && embeddedResult.result) {
      const extracted = extractFromEmbeddedData(rawHtml);
      const trackCount = extracted.tracks.length;

      // Completeness validation: Radio shows/DJ sets typically have 15+ tracks
      // If we found fewer, it may be incomplete data - continue to Firecrawl for verification
      const MIN_EXPECTED_TRACKS = 15;
      const looksComplete = trackCount >= MIN_EXPECTED_TRACKS;

      if (looksComplete) {
        log.info('Embedded data extraction looks complete', {
          trackCount,
          threshold: MIN_EXPECTED_TRACKS,
        });
        return {
          ...embeddedResult.result,
          tracklistSignalDetected: tracklistSignal.detected,
          stagesAttempted,
        };
      } else {
        log.info('Embedded data found few tracks, will try Firecrawl for verification', {
          trackCount,
          threshold: MIN_EXPECTED_TRACKS,
        });
        // Don't return - continue to Firecrawl stages for verification
      }
    }
  }

  // Only proceed to paid Firecrawl methods if:
  // 1. Tracklist signal was detected (we know there's data somewhere), OR
  // 2. Content is clearly insufficient (very short or empty)
  const shouldEscalateToFirecrawl =
    tracklistSignal.detected ||
    !cheerioResult.result ||
    cheerioResult.result.textContent.length < 500;

  if (!shouldEscalateToFirecrawl) {
    log.info('No tracklist signal and content seems adequate, returning Cheerio result');
    if (cheerioResult.result) {
      return {
        ...cheerioResult.result,
        tracklistSignalDetected: tracklistSignal.detected,
        stagesAttempted,
      };
    }
  }

  // Check if Firecrawl is available
  if (!isFirecrawlConfigured()) {
    log.warn('Firecrawl not configured, cannot escalate further');
    if (cheerioResult.result) {
      return {
        ...cheerioResult.result,
        tracklistSignalDetected: tracklistSignal.detected,
        stagesAttempted,
      };
    }
    throw new ScrapingError(
      'Static extraction insufficient and Firecrawl not configured',
      'E012',
      false
    );
  }

  // Stage 3: Firecrawl Extended (longer wait for JS)
  const firecrawlExtendedResult = await runStage('firecrawl-extended', stagesAttempted, async () => {
    try {
      const result = await extractWithFirecrawlExtended(url, log);

      // Re-detect tracklist signal in Firecrawl content
      const newSignal = detectTracklistSignal(result.textContent);
      if (newSignal.detected && !tracklistSignal.detected) {
        tracklistSignal = newSignal;
      }

      if (hasVisibleTracks(result.textContent)) {
        return { success: true, result };
      }

      return { success: false, result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  if (firecrawlExtendedResult.success && firecrawlExtendedResult.result) {
    return {
      ...firecrawlExtendedResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  // Stage 4: Firecrawl Interactive (click buttons via JavaScript) - only if signal detected
  let firecrawlInteractiveResult: StageResult = { success: false };

  if (tracklistSignal.detected && tracklistSignal.confidence !== 'low') {
    firecrawlInteractiveResult = await runStage('firecrawl-interactive', stagesAttempted, async () => {
      try {
        // The function now uses JavaScript execution internally to click elements by text content
        const result = await extractWithFirecrawlInteractive(url, log);

        if (hasVisibleTracks(result.textContent)) {
          return { success: true, result };
        }

        // Even if hasVisibleTracks fails, return the result if it has more content
        // This allows us to use longer content even if pattern matching fails
        return { success: false, result };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    });

    if (firecrawlInteractiveResult.success && firecrawlInteractiveResult.result) {
      return {
        ...firecrawlInteractiveResult.result,
        tracklistSignalDetected: tracklistSignal.detected,
        stagesAttempted,
      };
    }
  }

  // Return best available result - prefer longer content as it likely has the tracklist
  // Priority: interactive (if has more content) > extended > cheerio
  const interactiveContent = firecrawlInteractiveResult.result?.textContent || '';
  const extendedContent = firecrawlExtendedResult.result?.textContent || '';

  let bestResult: ScrapingResult | undefined;

  // If interactive has significantly more content (>20% more), prefer it
  if (firecrawlInteractiveResult.result &&
      interactiveContent.length > extendedContent.length * 1.2) {
    bestResult = firecrawlInteractiveResult.result;
    log.info('Using interactive result due to longer content', {
      interactiveLength: interactiveContent.length,
      extendedLength: extendedContent.length,
    });
  } else if (firecrawlExtendedResult.result) {
    bestResult = firecrawlExtendedResult.result;
  } else {
    bestResult = cheerioResult.result;
  }

  if (bestResult) {
    log.info('Returning best available result after all stages', {
      stagesAttempted,
      tracklistSignalDetected: tracklistSignal.detected,
      method: bestResult.method,
    });

    return {
      ...bestResult,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  // No result at all - this shouldn't happen but handle gracefully
  throw new ScrapingError(
    'All extraction methods failed',
    tracklistSignal.detected ? 'E013' : 'E012',
    false
  );
}

/**
 * Firecrawl-only strategy for platforms that require JavaScript rendering
 * Skips Cheerio and embedded data extraction, goes straight to Firecrawl
 */
async function runFirecrawlOnlyStrategy(
  url: string,
  log: ReturnType<typeof logger.child>,
  stagesAttempted: string[]
): Promise<OrchestrationResult> {
  let tracklistSignal: TracklistSignal = {
    detected: false,
    confidence: 'none',
    indicators: [],
  };

  // Stage 3: Firecrawl Extended
  const firecrawlExtendedResult = await runStage('firecrawl-extended', stagesAttempted, async () => {
    try {
      const result = await extractWithFirecrawlExtended(url, log);

      // Detect tracklist signal
      tracklistSignal = detectTracklistSignal(result.textContent);

      if (hasVisibleTracks(result.textContent)) {
        return { success: true, result };
      }

      return { success: false, result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  if (firecrawlExtendedResult.success && firecrawlExtendedResult.result) {
    return {
      ...firecrawlExtendedResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  // Stage 4: Firecrawl Interactive (if signal detected)
  if (tracklistSignal.detected && tracklistSignal.confidence !== 'low') {
    const firecrawlInteractiveResult = await runStage('firecrawl-interactive', stagesAttempted, async () => {
      try {
        const result = await extractWithFirecrawlInteractive(url, log);

        if (hasVisibleTracks(result.textContent)) {
          return { success: true, result };
        }

        return { success: false, result };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    });

    if (firecrawlInteractiveResult.success && firecrawlInteractiveResult.result) {
      return {
        ...firecrawlInteractiveResult.result,
        tracklistSignalDetected: tracklistSignal.detected,
        stagesAttempted,
      };
    }

    // Return interactive result if it has more content
    if (firecrawlInteractiveResult.result &&
        firecrawlInteractiveResult.result.textContent.length >
        (firecrawlExtendedResult.result?.textContent.length || 0) * 1.2) {
      return {
        ...firecrawlInteractiveResult.result,
        tracklistSignalDetected: tracklistSignal.detected,
        stagesAttempted,
      };
    }
  }

  // Return extended result or throw
  if (firecrawlExtendedResult.result) {
    return {
      ...firecrawlExtendedResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  throw new ScrapingError(
    'Firecrawl extraction failed',
    tracklistSignal.detected ? 'E013' : 'E012',
    false
  );
}

/**
 * Firecrawl scroll strategy for infinite scroll pages (YouTube Music playlists)
 * Uses JavaScript-based scrolling to load all content before extraction
 */
async function runFirecrawlScrollStrategy(
  url: string,
  log: ReturnType<typeof logger.child>,
  stagesAttempted: string[]
): Promise<OrchestrationResult> {
  // Playlists always have tracks - set high confidence signal
  const tracklistSignal: TracklistSignal = {
    detected: true,
    confidence: 'high',
    indicators: ['youtube-music-playlist'],
  };

  // Run scroll extraction
  const scrollResult = await runStage('firecrawl-scroll', stagesAttempted, async () => {
    try {
      const result = await extractWithFirecrawlScroll(url, log);

      // Check if we got content
      if (result.textContent && result.textContent.length > 100) {
        return { success: true, result };
      }

      return { success: false, result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  if (scrollResult.success && scrollResult.result) {
    return {
      ...scrollResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  // If scroll failed, try interactive as fallback (clicking might reveal content)
  log.info('Scroll extraction did not succeed, trying interactive fallback');

  const interactiveResult = await runStage('firecrawl-interactive', stagesAttempted, async () => {
    try {
      const result = await extractWithFirecrawlInteractive(url, log);

      if (result.textContent && result.textContent.length > 100) {
        return { success: true, result };
      }

      return { success: false, result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  if (interactiveResult.success && interactiveResult.result) {
    return {
      ...interactiveResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  // Return whatever we got from scroll, or throw
  if (scrollResult.result) {
    return {
      ...scrollResult.result,
      tracklistSignalDetected: tracklistSignal.detected,
      stagesAttempted,
    };
  }

  throw new ScrapingError(
    'Scroll extraction failed for YouTube Music playlist',
    'E012',
    false
  );
}

/**
 * Run a stage with logging and error handling
 */
async function runStage(
  stageName: string,
  stagesAttempted: string[],
  stageFn: () => Promise<StageResult>
): Promise<StageResult> {
  stagesAttempted.push(stageName);

  try {
    const result = await stageFn();
    logger.debug(`Stage ${stageName} completed`, {
      success: result.success,
      hasResult: !!result.result,
    });
    return result;
  } catch (error) {
    logger.warn(`Stage ${stageName} threw error`, {
      error: error instanceof Error ? error.message : 'Unknown',
    });
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Format embedded tracks as text for AI processing
 */
function formatEmbeddedTracksAsText(
  tracks: Array<{ artist: string; title: string; position?: number }>
): string {
  const lines = tracks.map((track) => {
    const pos = track.position ? `${track.position}. ` : '';
    return `${pos}${track.artist} - ${track.title}`;
  });

  return `Tracklist:\n${lines.join('\n')}`;
}
