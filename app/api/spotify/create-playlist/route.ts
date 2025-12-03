import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';

import { authOptions } from '@/lib/auth';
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
import { sanitizePlaylistName, sanitizeString } from '@/lib/utils/sanitize';

export interface CreatePlaylistRequest {
  name: string;
  description?: string;
  isPublic?: boolean;
  trackUris: string[];
}

export interface CreatePlaylistResponse {
  success: boolean;
  data?: {
    playlistId: string;
    playlistUrl: string;
    name: string;
    tracksAdded: number;
  };
  error?: {
    code: string;
    message: string;
    guidance: string;
    retryAfter?: number;
  };
}

const ENDPOINT = '/api/spotify/create-playlist';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const requestId = generateRequestId();
  const log = logger.child({ requestId, endpoint: ENDPOINT });

  try {
    // Rate limiting check
    const rateLimitResult = await checkRateLimit(request, ENDPOINT);
    if (!rateLimitResult.success) {
      log.warn('Rate limit exceeded', { retryAfter: rateLimitResult.retryAfter });
      return NextResponse.json<CreatePlaylistResponse>(
        createRateLimitError(rateLimitResult.retryAfter || 60) as CreatePlaylistResponse,
        {
          status: 429,
          headers: createRateLimitHeaders(rateLimitResult),
        }
      );
    }

    const session = (await getServerSession(authOptions)) as {
      accessToken?: string;
    } | null;

    if (!session?.accessToken) {
      log.debug('No session token');
      return NextResponse.json<CreatePlaylistResponse>(
        createErrorResponse('E008') as CreatePlaylistResponse,
        { status: getErrorStatus('E008') }
      );
    }

    const {
      name,
      description,
      isPublic = true,
      trackUris,
    }: CreatePlaylistRequest = await request.json();

    // Validate inputs
    if (!name?.trim()) {
      return NextResponse.json<CreatePlaylistResponse>(
        createErrorResponse('E009') as CreatePlaylistResponse,
        { status: getErrorStatus('E009') }
      );
    }

    const validUris =
      trackUris?.filter((uri) => uri?.startsWith('spotify:track:')) || [];

    log.debug('Creating playlist', {
      trackCount: validUris.length,
      totalProvided: trackUris?.length || 0,
    });

    if (validUris.length === 0) {
      return NextResponse.json<CreatePlaylistResponse>(
        createErrorResponse('E010') as CreatePlaylistResponse,
        { status: getErrorStatus('E010') }
      );
    }

    // Sanitize playlist name and description
    const sanitizedName = sanitizePlaylistName(name);
    const sanitizedDescription = description
      ? sanitizeString(description, 300)
      : `Created on ${new Date().toLocaleDateString()}`;

    // Get Spotify user ID with timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const userResponse = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${session.accessToken}` },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!userResponse.ok) {
        if (userResponse.status === 401) {
          log.warn('Spotify token expired');
          return NextResponse.json<CreatePlaylistResponse>(
            createErrorResponse('E007') as CreatePlaylistResponse,
            { status: getErrorStatus('E007') }
          );
        }
        throw new Error('Failed to get user info');
      }

      const { id: userId } = await userResponse.json();

      // Create playlist with timeout
      const createController = new AbortController();
      const createTimeout = setTimeout(() => createController.abort(), 15000);

      const createResponse = await fetch(
        `https://api.spotify.com/v1/users/${userId}/playlists`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: sanitizedName,
            description: sanitizedDescription,
            public: isPublic,
          }),
          signal: createController.signal,
        }
      );

      clearTimeout(createTimeout);

      if (!createResponse.ok) {
        const error = await createResponse.json();
        log.error('Playlist creation failed', error);
        throw new Error('Failed to create playlist');
      }

      const playlist = await createResponse.json();

      // Add tracks in batches of 100
      let tracksAdded = 0;
      const batchSize = 100;

      for (let i = 0; i < validUris.length; i += batchSize) {
        const batch = validUris.slice(i, i + batchSize);

        const addController = new AbortController();
        const addTimeout = setTimeout(() => addController.abort(), 15000);

        try {
          const addResponse = await fetch(
            `https://api.spotify.com/v1/playlists/${playlist.id}/tracks`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ uris: batch }),
              signal: addController.signal,
            }
          );

          clearTimeout(addTimeout);

          if (!addResponse.ok) {
            log.warn('Failed to add batch', { batchNumber: i / batchSize + 1 });
            if (i === 0) {
              // Delete empty playlist if first batch fails
              await fetch(
                `https://api.spotify.com/v1/playlists/${playlist.id}/followers`,
                {
                  method: 'DELETE',
                  headers: { Authorization: `Bearer ${session.accessToken}` },
                }
              ).catch(() => {
                // Ignore cleanup errors
              });
              throw new Error('Failed to add tracks to playlist');
            }
            break;
          }

          tracksAdded += batch.length;

          // Rate limit protection
          if (i + batchSize < validUris.length) {
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
        } catch {
          clearTimeout(addTimeout);
          if (i === 0) throw new Error('Failed to add tracks to playlist');
          break;
        }
      }

      log.info('Playlist created', {
        playlistId: playlist.id,
        tracksAdded,
        totalRequested: validUris.length,
      });

      return NextResponse.json<CreatePlaylistResponse>(
        {
          success: true,
          data: {
            playlistId: playlist.id,
            playlistUrl: playlist.external_urls.spotify,
            name: playlist.name,
            tracksAdded,
          },
        },
        { headers: createRateLimitHeaders(rateLimitResult) }
      );
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    log.error('Playlist creation error', error);
    return NextResponse.json<CreatePlaylistResponse>(
      createErrorResponse('E005') as CreatePlaylistResponse,
      { status: getErrorStatus('E005') }
    );
  }
}
