import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';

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
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getServerSession(authOptions) as { accessToken?: string } | null;

    if (!session?.accessToken) {
      return NextResponse.json<CreatePlaylistResponse>(
        { success: false, error: 'Spotify authentication required' },
        { status: 401 }
      );
    }

    const { name, description, isPublic = true, trackUris }: CreatePlaylistRequest =
      await request.json();

    // Debug: Log received URIs
    console.log('\n📋 CREATE PLAYLIST REQUEST:');
    console.log(`   Name: ${name}`);
    console.log(`   Track count: ${trackUris?.length || 0}`);
    console.log('   Track URIs received:', trackUris);

    // Validate inputs
    if (!name?.trim()) {
      return NextResponse.json<CreatePlaylistResponse>(
        { success: false, error: 'Playlist name is required' },
        { status: 400 }
      );
    }

    const validUris = trackUris?.filter(uri =>
      uri?.startsWith('spotify:track:')
    ) || [];

    console.log(`   Valid URIs to add (${validUris.length}):`, validUris);

    if (validUris.length === 0) {
      return NextResponse.json<CreatePlaylistResponse>(
        { success: false, error: 'No valid track URIs provided' },
        { status: 400 }
      );
    }

    // Get Spotify user ID
    const userResponse = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });

    if (!userResponse.ok) {
      if (userResponse.status === 401) {
        return NextResponse.json<CreatePlaylistResponse>(
          { success: false, error: 'Spotify token expired. Please sign in again.' },
          { status: 401 }
        );
      }
      throw new Error('Failed to get user info');
    }

    const { id: userId } = await userResponse.json();

    // Create playlist
    const createResponse = await fetch(
      `https://api.spotify.com/v1/users/${userId}/playlists`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description || `Created on ${new Date().toLocaleDateString()}`,
          public: isPublic,
        }),
      }
    );

    if (!createResponse.ok) {
      const error = await createResponse.json();
      throw new Error(error.error?.message || 'Failed to create playlist');
    }

    const playlist = await createResponse.json();

    // Add tracks in batches of 100
    let tracksAdded = 0;
    const batchSize = 100;

    for (let i = 0; i < validUris.length; i += batchSize) {
      const batch = validUris.slice(i, i + batchSize);

      const addResponse = await fetch(
        `https://api.spotify.com/v1/playlists/${playlist.id}/tracks`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ uris: batch }),
        }
      );

      if (!addResponse.ok) {
        console.error(`Failed to add batch ${i / batchSize + 1}`);
        if (i === 0) {
          // Delete empty playlist if first batch fails
          await fetch(`https://api.spotify.com/v1/playlists/${playlist.id}/followers`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${session.accessToken}` },
          }).catch(console.error);
          throw new Error('Failed to add tracks to playlist');
        }
        break;
      }

      tracksAdded += batch.length;

      // Rate limit protection
      if (i + batchSize < validUris.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    console.log(`\n✅ PLAYLIST CREATED SUCCESSFULLY:`);
    console.log(`   Playlist ID: ${playlist.id}`);
    console.log(`   Playlist URL: ${playlist.external_urls.spotify}`);
    console.log(`   Total tracks added: ${tracksAdded} of ${validUris.length}`);

    return NextResponse.json<CreatePlaylistResponse>({
      success: true,
      data: {
        playlistId: playlist.id,
        playlistUrl: playlist.external_urls.spotify,
        name: playlist.name,
        tracksAdded,
      },
    });

  } catch (error) {
    console.error('Playlist creation error:', error);
    return NextResponse.json<CreatePlaylistResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create playlist',
      },
      { status: 500 }
    );
  }
}
