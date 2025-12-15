import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import {
  checkRateLimit,
  createRateLimitHeaders,
} from '@/lib/security/rate-limiter';
import { logger, generateRequestId } from '@/lib/logger';
import {
  createErrorResponse,
  createRateLimitError,
  getErrorStatus,
} from '@/lib/errors';

interface SearchResult {
  found: boolean;
  spotifyUri?: string;
  spotifyUrl?: string;
  spotifyName?: string;
  spotifyArtist?: string;
  confidence?: number;
}

interface ApiResponse {
  success: boolean;
  data?: SearchResult;
  error?: {
    code: string;
    message: string;
    guidance: string;
    retryAfter?: number;
  };
}

const ENDPOINT = '/api/spotify/search-track';

// Get client credentials token (no user auth needed)
async function getClientToken(): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(
          `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
        ).toString('base64')}`,
      },
      body: 'grant_type=client_credentials',
      signal: controller.signal,
    });

    const data = await response.json();
    return data.access_token;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const requestId = generateRequestId();
  const log = logger.child({ requestId, endpoint: ENDPOINT });

  try {
    // Rate limiting check
    const rateLimitResult = await checkRateLimit(request, ENDPOINT);
    if (!rateLimitResult.success) {
      log.warn('Rate limit exceeded', { retryAfter: rateLimitResult.retryAfter });
      return NextResponse.json<ApiResponse>(
        createRateLimitError(rateLimitResult.retryAfter || 60) as ApiResponse,
        {
          status: 429,
          headers: createRateLimitHeaders(rateLimitResult),
        }
      );
    }

    const { artist, title } = await request.json();

    if (!artist || !title) {
      return NextResponse.json<ApiResponse>(
        createErrorResponse('E009') as ApiResponse,
        { status: getErrorStatus('E009') }
      );
    }

    log.debug('Searching track', { artist, title });

    const token = await getClientToken();

    // Search strategies (try multiple query formats)
    const queries = [
      `track:${title} artist:${artist}`,
      `${artist} ${title}`,
      `${title} ${artist}`,
    ];

    interface SpotifyTrack {
      uri: string;
      name: string;
      artists: Array<{ name: string }>;
      external_urls: { spotify: string };
    }

    let bestMatch: {
      track: SpotifyTrack;
      confidence: number;
      query: string;
    } | null = null;

    for (const query of queries) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      try {
        const searchResponse = await fetch(
          `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=10`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );

        clearTimeout(timeout);

        if (!searchResponse.ok) continue;

        const data = await searchResponse.json();
        const tracks = data.tracks?.items || [];

        // Evaluate all tracks from this query
        for (const track of tracks) {
          const trackArtists = track.artists
            .map((a: { name: string }) => a.name)
            .join(', ');

          // Calculate confidence score
          const artistLower = artist.toLowerCase().trim();
          const titleLower = title.toLowerCase().trim();
          const trackArtistLower = trackArtists.toLowerCase();
          const trackTitleLower = track.name.toLowerCase();

          // More sophisticated matching
          const artistExactMatch = trackArtistLower === artistLower;
          const artistContainsMatch =
            trackArtistLower.includes(artistLower) ||
            artistLower.includes(trackArtistLower);
          const titleExactMatch = trackTitleLower === titleLower;
          const titleContainsMatch =
            trackTitleLower.includes(titleLower) ||
            titleLower.includes(trackTitleLower);

          let confidence = 0;
          if (artistExactMatch) confidence += 0.5;
          else if (artistContainsMatch) confidence += 0.3;

          if (titleExactMatch) confidence += 0.5;
          else if (titleContainsMatch) confidence += 0.3;

          // Lower confidence threshold for better matching
          // 0.4 = one exact match OR two contains matches
          if (confidence >= 0.4) {
            if (!bestMatch || confidence > bestMatch.confidence) {
              bestMatch = { track, confidence, query };
            }
          }
        }
      } catch {
        clearTimeout(timeout);
        // Continue to next query on timeout/error
      }
    }

    if (bestMatch) {
      const track = bestMatch.track;
      const trackArtists = track.artists
        .map((a: { name: string }) => a.name)
        .join(', ');

      log.debug('Track found', {
        spotifyName: track.name,
        spotifyArtist: trackArtists,
        confidence: bestMatch.confidence,
      });

      const result: SearchResult = {
        found: true,
        spotifyUri: track.uri,
        spotifyUrl: track.external_urls.spotify,
        spotifyName: track.name,
        spotifyArtist: trackArtists,
        confidence: bestMatch.confidence,
      };

      return NextResponse.json<ApiResponse>(
        { success: true, data: result },
        { headers: createRateLimitHeaders(rateLimitResult) }
      );
    }

    log.debug('Track not found', { artist, title });

    return NextResponse.json<ApiResponse>(
      {
        success: true,
        data: { found: false } as SearchResult,
      },
      { headers: createRateLimitHeaders(rateLimitResult) }
    );
  } catch (error) {
    log.error('Track search failed', error);
    return NextResponse.json<ApiResponse>(
      createErrorResponse('E004') as ApiResponse,
      { status: getErrorStatus('E004') }
    );
  }
}
