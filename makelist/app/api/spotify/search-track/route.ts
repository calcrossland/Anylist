import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

interface SearchResult {
  found: boolean;
  spotifyUri?: string;
  spotifyUrl?: string;
  spotifyName?: string;
  spotifyArtist?: string;
  confidence?: number;
}

// Get client credentials token (no user auth needed)
async function getClientToken(): Promise<string> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': `Basic ${Buffer.from(
        `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
      ).toString('base64')}`,
    },
    body: 'grant_type=client_credentials',
  });

  const data = await response.json();
  return data.access_token;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const { artist, title } = await request.json();

    if (!artist || !title) {
      return NextResponse.json(
        { success: false, error: 'Artist and title required' },
        { status: 400 }
      );
    }

    console.log(`🔍 Searching for: "${title}" by "${artist}"`);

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

    let bestMatch: { track: SpotifyTrack; confidence: number; query: string } | null = null;

    for (const query of queries) {
      const searchResponse = await fetch(
        `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=10`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!searchResponse.ok) continue;

      const data = await searchResponse.json();
      const tracks = data.tracks?.items || [];

      // Evaluate all tracks from this query
      for (const track of tracks) {
        const trackArtists = track.artists.map((a: { name: string }) => a.name).join(', ');

        // Calculate confidence score
        const artistLower = artist.toLowerCase().trim();
        const titleLower = title.toLowerCase().trim();
        const trackArtistLower = trackArtists.toLowerCase();
        const trackTitleLower = track.name.toLowerCase();

        // More sophisticated matching
        const artistExactMatch = trackArtistLower === artistLower;
        const artistContainsMatch = trackArtistLower.includes(artistLower) || artistLower.includes(trackArtistLower);
        const titleExactMatch = trackTitleLower === titleLower;
        const titleContainsMatch = trackTitleLower.includes(titleLower) || titleLower.includes(trackTitleLower);

        let confidence = 0;
        if (artistExactMatch) confidence += 0.5;
        else if (artistContainsMatch) confidence += 0.3;

        if (titleExactMatch) confidence += 0.5;
        else if (titleContainsMatch) confidence += 0.3;

        // Only consider matches with reasonable confidence
        if (confidence >= 0.5) {
          if (!bestMatch || confidence > bestMatch.confidence) {
            bestMatch = { track, confidence, query };
          }
        }
      }
    }

    if (bestMatch) {
      const track = bestMatch.track;
      const trackArtists = track.artists.map((a: { name: string }) => a.name).join(', ');

      console.log(`✅ Found: "${track.name}" by "${trackArtists}" (confidence: ${bestMatch.confidence.toFixed(2)}, URI: ${track.uri})`);

      const result: SearchResult = {
        found: true,
        spotifyUri: track.uri,
        spotifyUrl: track.external_urls.spotify,
        spotifyName: track.name,
        spotifyArtist: trackArtists,
        confidence: bestMatch.confidence,
      };

      return NextResponse.json({ success: true, data: result });
    }

    console.log(`❌ Not found: "${title}" by "${artist}"`);

    return NextResponse.json({
      success: true,
      data: { found: false } as SearchResult,
    });

  } catch (error) {
    console.error('Track search error:', error);
    return NextResponse.json(
      { success: false, error: 'Search failed' },
      { status: 500 }
    );
  }
}
