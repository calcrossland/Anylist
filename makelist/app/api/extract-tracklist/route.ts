import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { validateUrlForExtraction } from '@/lib/security/url-validator';
import {
  checkRateLimit,
  createRateLimitHeaders,
} from '@/lib/security/rate-limiter';
import {
  sanitizePromptInput,
  parseAndValidateAiResponse,
} from '@/lib/security/prompt-sanitizer';
import { logger, generateRequestId } from '@/lib/logger';
import {
  createErrorResponse,
  createRateLimitError,
  getErrorStatus,
} from '@/lib/errors';
import { detectPlatform } from '@/lib/utils/url-detector';
import {
  fetchYouTubeData,
  buildTracklistContent,
  isYouTubeApiConfigured,
} from '@/lib/handlers/youtube';
import {
  extractWithCheerio,
  isContentSufficient,
} from '@/lib/handlers/cheerio-scraper';
import {
  extractWithFirecrawl,
  isFirecrawlConfigured,
} from '@/lib/handlers/firecrawl-scraper';
import { getPlatformConfig } from '@/lib/handlers/platform-router';
import type { ScrapingResult } from '@/lib/handlers/scraper';
import { ScrapingError } from '@/lib/handlers/scraper';

export interface ExtractedTrack {
  position: number;
  artist: string;
  title: string;
}

export interface ApiResponse {
  success: boolean;
  data?: {
    sourceUrl: string;
    pageTitle: string;
    tracks: ExtractedTrack[];
  };
  error?: {
    code: string;
    message: string;
    guidance: string;
    retryAfter?: number;
  };
}

const ENDPOINT = '/api/extract-tracklist';

/**
 * Tiered content extraction system
 *
 * Strategy priority:
 * 1. YouTube API (free, for YouTube URLs)
 * 2. Cheerio (free, for static HTML)
 * 3. Firecrawl (paid, for JS-heavy sites)
 */
async function extractContent(
  url: string,
  log: ReturnType<typeof logger.child>
): Promise<ScrapingResult> {
  const platform = getPlatformConfig(url);
  const urlInfo = detectPlatform(url);

  log.debug('Platform detected', {
    platform: platform.name,
    strategy: platform.strategy,
  });

  // Strategy: youtube-api
  if (platform.strategy === 'youtube-api') {
    if (urlInfo.videoId && isYouTubeApiConfigured()) {
      log.info('Using YouTube API for extraction', { videoId: urlInfo.videoId });

      try {
        const youtubeData = await fetchYouTubeData(urlInfo.videoId);
        return {
          textContent: buildTracklistContent(youtubeData),
          pageTitle: youtubeData.title,
          method: 'youtube-api',
        };
      } catch (youtubeError) {
        log.warn('YouTube API failed', {
          error:
            youtubeError instanceof Error
              ? youtubeError.message
              : 'Unknown error',
        });
        // Fall through to Cheerio/Firecrawl
      }
    } else if (!isYouTubeApiConfigured()) {
      log.info('YouTube URL detected but API not configured');
    }
  }

  // Strategy: cheerio-only
  if (platform.strategy === 'cheerio-only') {
    log.info('Using Cheerio extraction (static HTML)', {
      platform: platform.name,
    });
    return extractWithCheerio(url, log);
  }

  // Strategy: firecrawl-only
  if (platform.strategy === 'firecrawl-only') {
    if (!isFirecrawlConfigured()) {
      throw new ScrapingError(
        'Firecrawl API key not configured for JS-heavy site',
        'E011',
        false
      );
    }
    log.info('Using Firecrawl extraction (JS required)', {
      platform: platform.name,
    });
    return extractWithFirecrawl(url, log);
  }

  // Strategy: cheerio-first (try Cheerio, fallback to Firecrawl)
  log.info('Trying Cheerio first, will fallback to Firecrawl if needed');

  try {
    const cheerioResult = await extractWithCheerio(url, log);

    if (isContentSufficient(cheerioResult)) {
      log.info('Cheerio extraction sufficient', {
        contentLength: cheerioResult.textContent.length,
      });
      return cheerioResult;
    }

    log.info('Cheerio content insufficient, falling back to Firecrawl', {
      contentLength: cheerioResult.textContent.length,
    });
  } catch (cheerioError) {
    log.warn('Cheerio extraction failed, falling back to Firecrawl', {
      error:
        cheerioError instanceof Error ? cheerioError.message : 'Unknown error',
    });
  }

  // Fallback to Firecrawl
  if (!isFirecrawlConfigured()) {
    throw new ScrapingError(
      'Static extraction insufficient and Firecrawl not configured',
      'E012',
      false
    );
  }

  return extractWithFirecrawl(url, log);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const requestId = generateRequestId();
  const log = logger.child({ requestId, endpoint: ENDPOINT });

  try {
    // Rate limiting check
    const rateLimitResult = await checkRateLimit(request, ENDPOINT);
    if (!rateLimitResult.success) {
      log.warn('Rate limit exceeded', {
        retryAfter: rateLimitResult.retryAfter,
      });
      return NextResponse.json<ApiResponse>(
        createRateLimitError(rateLimitResult.retryAfter || 60) as ApiResponse,
        {
          status: 429,
          headers: createRateLimitHeaders(rateLimitResult),
        }
      );
    }

    const body = await request.json();
    const { url } = body;

    if (!url) {
      log.debug('Request missing URL');
      return NextResponse.json<ApiResponse>(
        createErrorResponse('E002') as ApiResponse,
        { status: getErrorStatus('E002') }
      );
    }

    // SSRF Protection: Validate URL
    const urlValidation = await validateUrlForExtraction(url);
    if (!urlValidation.isValid) {
      log.warn('URL validation failed', {
        error: urlValidation.error,
        errorCode: urlValidation.errorCode,
      });
      return NextResponse.json<ApiResponse>(
        createErrorResponse(urlValidation.errorCode || 'E002') as ApiResponse,
        { status: getErrorStatus(urlValidation.errorCode || 'E002') }
      );
    }

    log.info('Starting tracklist extraction', { url });

    // Extract content using tiered strategy
    let scrapingResult: ScrapingResult;

    try {
      scrapingResult = await extractContent(url, log);
    } catch (scrapingError) {
      if (scrapingError instanceof ScrapingError) {
        log.warn('Scraping failed', {
          code: scrapingError.code,
          message: scrapingError.message,
          retryable: scrapingError.retryable,
        });
        return NextResponse.json<ApiResponse>(
          createErrorResponse(scrapingError.code) as ApiResponse,
          { status: getErrorStatus(scrapingError.code) }
        );
      }
      throw scrapingError;
    }

    const { textContent, pageTitle, method } = scrapingResult;

    log.debug('Content extracted', {
      method,
      contentLength: textContent.length,
      pageTitle,
    });

    // Limit content to avoid token limits (approximately 20k characters)
    const truncatedContent = textContent.replace(/\s+/g, ' ').trim().slice(0, 20000);

    // Sanitize content before sending to AI (prompt injection defense)
    const sanitizedContent = sanitizePromptInput(truncatedContent);

    log.debug('Calling AI for extraction', {
      contentLength: sanitizedContent.length,
    });

    // Call DeepSeek API for intelligent extraction
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000); // 60s timeout

    try {
      const deepseekResponse = await fetch(
        'https://api.deepseek.com/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [
              {
                role: 'system',
                content: `You are a music tracklist extractor. Extract ALL tracks from webpage content.
Return ONLY a valid JSON array of tracks, no other text.
Each track object must have: "artist" (string), "title" (string), "position" (number starting from 1).
If multiple artists, combine them with commas.
If no tracks found, return an empty array [].
Clean up track titles by removing unnecessary prefixes like "Track:", time stamps, or quality indicators.
IMPORTANT: Extract ALL tracks from the content, not just the first few.`,
              },
              {
                role: 'user',
                content: `Extract the COMPLETE tracklist from this webpage content. Make sure to include ALL tracks:\n\n${sanitizedContent}`,
              },
            ],
            temperature: 0.1,
            max_tokens: 6000,
          }),
          signal: controller.signal,
        }
      );

      clearTimeout(timeout);

      if (!deepseekResponse.ok) {
        const errorData = await deepseekResponse.json();
        log.error('DeepSeek API error', errorData, { url });
        throw new Error('AI extraction service temporarily unavailable');
      }

      const aiResult = await deepseekResponse.json();
      const aiContent = aiResult.choices[0]?.message?.content || '[]';

      // Parse and validate AI response (output validation)
      const validationResult = parseAndValidateAiResponse(aiContent);

      if (!validationResult.isValid || validationResult.tracks.length === 0) {
        log.warn('No tracks extracted', {
          errors: validationResult.errors,
          url,
        });
        return NextResponse.json<ApiResponse>(
          createErrorResponse('E003') as ApiResponse,
          { status: getErrorStatus('E003') }
        );
      }

      log.info('Extraction successful', {
        trackCount: validationResult.tracks.length,
        method,
        url,
      });

      return NextResponse.json<ApiResponse>(
        {
          success: true,
          data: {
            sourceUrl: url,
            pageTitle,
            tracks: validationResult.tracks,
          },
        },
        { headers: createRateLimitHeaders(rateLimitResult) }
      );
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    log.error('Extraction failed', error, { endpoint: ENDPOINT });

    // Return generic error to user, log full details server-side
    return NextResponse.json<ApiResponse>(
      createErrorResponse('E001') as ApiResponse,
      { status: getErrorStatus('E001') }
    );
  }
}
