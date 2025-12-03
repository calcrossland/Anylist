/**
 * Cheerio Static HTML Scraper
 *
 * Extracts content from static HTML pages without JavaScript execution.
 * Fast and free - used as first attempt for unknown sites.
 */

import * as cheerio from 'cheerio';

import { logger } from '@/lib/logger';
import type { ScrapingResult } from './scraper';
import { ScrapingError } from './scraper';
import { detectTracklistSignal } from './tracklist-detector';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * Extract content from a URL using Cheerio (static HTML only)
 */
export async function extractWithCheerio(
  url: string,
  log: ReturnType<typeof logger.child>
): Promise<ScrapingResult> {
  log.debug('Starting Cheerio extraction', { url });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new ScrapingError(
        `HTTP ${response.status}: ${response.statusText}`,
        'E001',
        response.status >= 500
      );
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Preserve raw HTML for embedded data extraction (before removing elements)
    // Extract JSON-LD and __NEXT_DATA__ scripts before removal
    const preservedScripts: string[] = [];
    $('script[type="application/ld+json"]').each((_, el) => {
      preservedScripts.push($(el).html() || '');
    });
    const nextDataScript = $('#__NEXT_DATA__').html();
    if (nextDataScript) {
      preservedScripts.push(nextDataScript);
    }
    // Also preserve Next.js RSC payloads
    $('script').each((_, el) => {
      const content = $(el).html() || '';
      if (content.includes('self.__next_f.push')) {
        preservedScripts.push(content);
      }
    });

    // Build rawHtml with preserved scripts for embedded extraction
    const rawHtml = html;

    // Remove noise elements
    $(
      'script, style, nav, footer, header, aside, .ad, .ads, .advertisement, .sidebar, .cookie-banner, .popup, noscript'
    ).remove();

    // Extract page title
    const pageTitle =
      $('title').text().trim() ||
      $('h1').first().text().trim() ||
      $('meta[property="og:title"]').attr('content')?.trim() ||
      'Untitled';

    // Extract main content - try specific content areas first
    let textContent = '';

    // Look for tracklist-specific containers
    const tracklistSelectors = [
      '.tracklist',
      '.track-list',
      '.tracks',
      '.setlist',
      '.song-list',
      '[class*="tracklist"]',
      '[class*="track-list"]',
      'article',
      'main',
      '.content',
      '#content',
      '.post-content',
      '.entry-content',
    ];

    for (const selector of tracklistSelectors) {
      const content = $(selector).text().replace(/\s+/g, ' ').trim();
      if (content.length > textContent.length) {
        textContent = content;
      }
    }

    // Fallback to body if no specific content found
    if (textContent.length < 200) {
      textContent = $('body').text().replace(/\s+/g, ' ').trim();
    }

    // Detect tracklist signals in content and HTML
    const tracklistSignal = detectTracklistSignal(textContent, rawHtml);

    log.debug('Cheerio extraction complete', {
      contentLength: textContent.length,
      pageTitle,
      tracklistSignal: tracklistSignal.detected ? tracklistSignal.confidence : 'none',
    });

    return {
      textContent,
      pageTitle,
      method: 'cheerio',
      rawHtml,
      tracklistSignal,
    };
  } catch (error) {
    clearTimeout(timeout);

    if (error instanceof ScrapingError) {
      throw error;
    }

    if (error instanceof Error && error.name === 'AbortError') {
      throw new ScrapingError('Request timed out', 'E001', true);
    }

    throw new ScrapingError(
      error instanceof Error ? error.message : 'Cheerio extraction failed',
      'E001',
      false
    );
  }
}

/**
 * Heuristic check if Cheerio extraction captured enough content
 * Returns true if content appears to contain a tracklist
 */
export function isContentSufficient(result: ScrapingResult): boolean {
  const { textContent } = result;

  // Minimum content length
  if (textContent.length < 300) {
    return false;
  }

  // Check for tracklist patterns
  const hasTimestamps = /\d{1,2}:\d{2}/.test(textContent);
  const hasTrackNumbers = /^\s*\d{1,3}[\.\)]\s+/m.test(textContent);
  const hasArtistTitlePattern = /[\w\s]+-[\w\s]+/.test(textContent);
  const hasMultipleLines = (textContent.match(/\n/g) || []).length >= 5;

  // Content is sufficient if it has tracklist indicators
  return (
    (hasTimestamps || hasTrackNumbers) &&
    (hasArtistTitlePattern || hasMultipleLines)
  );
}
