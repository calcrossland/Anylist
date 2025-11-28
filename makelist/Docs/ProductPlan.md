# Universal Tracklist Extractor

A stateless Next.js application that uses AI to extract tracklist data from any website and create Spotify playlists automatically.

## Overview

This tool is a simplified, universal version of the NTS-to-Spotify converter. Instead of hardcoded Cheerio selectors that only work with NTS Radio, it uses **DeepSeek AI** to intelligently parse HTML content from any music-related webpage and extract track information.

### Key Differences from NTS-to-Spotify

| Feature | NTS-to-Spotify | Universal Extractor |
|---------|----------------|---------------------|
| Data Source | NTS Radio only | Any website |
| Parsing Method | Cheerio selectors | DeepSeek AI |
| Database | Supabase (caching) | None (stateless) |
| User Tracking | Full profile system | Session-only |
| Subscription Tiers | Free/Pro limits | Unlimited |

## Tech Stack

### Core Framework
- **Next.js 15** with App Router
- **React 19** with TypeScript
- **Tailwind CSS v4** for styling
- **Vercel** for deployment

### APIs & Services
- **DeepSeek API** - AI-powered content extraction (~$0.14/million input tokens)
- **Spotify Web API** - Track validation and playlist creation
- **NextAuth.js 4** - Spotify OAuth authentication

### Dependencies
```json
{
  "dependencies": {
    "next": "^15.0.0",
    "react": "^19.0.0",
    "next-auth": "^4.24.11",
    "cheerio": "^1.1.2"
  }
}
```

## Architecture

### Project Structure
```
src/
├── app/
│   ├── page.tsx                    # Homepage with URL input form
│   ├── layout.tsx                  # Root layout
│   ├── globals.css                 # Global styles
│   └── api/
│       ├── extract-tracklist/
│       │   └── route.ts            # AI-powered extraction
│       ├── spotify/
│       │   ├── search-track/
│       │   │   └── route.ts        # Individual track search
│       │   └── create-playlist/
│       │       └── route.ts        # Playlist creation
│       └── auth/
│           └── [...nextauth]/
│               └── route.ts        # NextAuth handler
├── lib/
│   └── auth.ts                     # Spotify OAuth configuration
└── types/
    └── auth.d.ts                   # NextAuth type extensions
```

### Data Flow

1. **URL Submission** → User submits any webpage URL
2. **HTML Fetching** → Server fetches page content with browser-like headers
3. **AI Extraction** → DeepSeek parses HTML and extracts structured track data
4. **Track Validation** → Spotify API validates tracks exist (client credentials)
5. **Playlist Creation** → User authenticates and creates playlist (OAuth)

## Environment Variables

```env
# DeepSeek API
DEEPSEEK_API_KEY=your_deepseek_api_key

# Spotify API Credentials
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
SPOTIFY_REDIRECT_URI=https://your-domain.vercel.app/api/auth/callback/spotify

# NextAuth Configuration
NEXTAUTH_URL=https://your-domain.vercel.app
NEXTAUTH_SECRET=your_nextauth_secret_32_chars_min
```

## Implementation Guide

### 1. AI-Powered Extraction Route

Replace hardcoded Cheerio selectors with DeepSeek AI:

```typescript
// src/app/api/extract-tracklist/route.ts
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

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
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const { url } = await request.json();

    if (!url) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'URL is required' },
        { status: 400 }
      );
    }

    // Validate URL format
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Invalid URL format' },
        { status: 400 }
      );
    }

    // Fetch HTML content
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Failed to fetch page: ${response.statusText}`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Extract page title for context
    const pageTitle = $('title').text().trim() ||
                      $('h1').first().text().trim() ||
                      'Unknown Page';

    // Get text content for AI processing (strip scripts/styles)
    $('script, style, nav, footer, header').remove();
    const textContent = $('body').text().replace(/\s+/g, ' ').trim();

    // Limit content to avoid token limits (approximately 15k characters)
    const truncatedContent = textContent.slice(0, 15000);

    // Call DeepSeek API for intelligent extraction
    const deepseekResponse = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: `You are a music tracklist extractor. Extract track information from webpage content.
Return ONLY a valid JSON array of tracks, no other text.
Each track object must have: "artist" (string), "title" (string), "position" (number starting from 1).
If multiple artists, combine them with commas.
If no tracks found, return an empty array [].
Clean up track titles by removing unnecessary prefixes like "Track:", time stamps, or quality indicators.`
          },
          {
            role: 'user',
            content: `Extract the tracklist from this webpage content:\n\n${truncatedContent}`
          }
        ],
        temperature: 0.1,
        max_tokens: 4000,
      }),
    });

    if (!deepseekResponse.ok) {
      const errorData = await deepseekResponse.json();
      throw new Error(`DeepSeek API error: ${errorData.error?.message || 'Unknown error'}`);
    }

    const aiResult = await deepseekResponse.json();
    const aiContent = aiResult.choices[0]?.message?.content || '[]';

    // Parse AI response
    let tracks: ExtractedTrack[];
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = aiContent.match(/\[[\s\S]*\]/);
      tracks = jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    } catch {
      console.error('Failed to parse AI response:', aiContent);
      tracks = [];
    }

    if (tracks.length === 0) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'No tracks found on this page' },
        { status: 404 }
      );
    }

    // Validate and clean track data
    const validTracks = tracks
      .filter(track => track.artist && track.title)
      .map((track, index) => ({
        position: track.position || index + 1,
        artist: String(track.artist).trim(),
        title: String(track.title).trim(),
      }));

    return NextResponse.json<ApiResponse>({
      success: true,
      data: {
        sourceUrl: url,
        pageTitle,
        tracks: validTracks,
      },
    });

  } catch (error) {
    console.error('Error extracting tracklist:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to extract tracklist',
      },
      { status: 500 }
    );
  }
}
```

### 2. Spotify OAuth Configuration

Simplified auth without database storage:

```typescript
// src/lib/auth.ts
import SpotifyProvider from 'next-auth/providers/spotify';
import type { JWT } from 'next-auth/jwt';

const scope = [
  'user-read-private',
  'user-read-email',
  'playlist-modify-public',
  'playlist-modify-private',
].join(' ');

export const authOptions = {
  providers: [
    SpotifyProvider({
      clientId: process.env.SPOTIFY_CLIENT_ID || '',
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
      authorization: {
        params: {
          scope,
          redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, user }: any) {
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.accessTokenExpires = account.expires_at * 1000;
        token.spotifyId = user?.id || '';
      }

      // Return token if not expired
      if (Date.now() < (token.accessTokenExpires as number)) {
        return token;
      }

      // Refresh expired token
      return await refreshAccessToken(token);
    },
    async session({ session, token }: any) {
      return {
        ...session,
        accessToken: token.accessToken,
        spotifyId: token.spotifyId,
        error: token.error,
      };
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};

async function refreshAccessToken(token: JWT): Promise<JWT> {
  try {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(
          `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
        ).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: token.refreshToken as string,
      }),
    });

    const refreshed = await response.json();

    if (!response.ok) throw refreshed;

    return {
      ...token,
      accessToken: refreshed.access_token,
      accessTokenExpires: Date.now() + refreshed.expires_in * 1000,
      refreshToken: refreshed.refresh_token ?? token.refreshToken,
    };
  } catch (error) {
    console.error('Token refresh error:', error);
    return { ...token, error: 'RefreshAccessTokenError' };
  }
}
```

### 3. Playlist Creation Route

Simplified without database tracking:

```typescript
// src/app/api/spotify/create-playlist/route.ts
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
    const session = await getServerSession(authOptions) as any;

    if (!session?.accessToken) {
      return NextResponse.json<CreatePlaylistResponse>(
        { success: false, error: 'Spotify authentication required' },
        { status: 401 }
      );
    }

    const { name, description, isPublic = true, trackUris }: CreatePlaylistRequest =
      await request.json();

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
```

### 4. Track Search Route

For validating tracks before playlist creation:

```typescript
// src/app/api/spotify/search-track/route.ts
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

    const token = await getClientToken();

    // Search strategies (try multiple query formats)
    const queries = [
      `track:${title} artist:${artist}`,
      `${artist} ${title}`,
      `${title} ${artist}`,
    ];

    for (const query of queries) {
      const searchResponse = await fetch(
        `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=5`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!searchResponse.ok) continue;

      const data = await searchResponse.json();
      const tracks = data.tracks?.items || [];

      if (tracks.length > 0) {
        const track = tracks[0];
        const trackArtists = track.artists.map((a: any) => a.name).join(', ');

        // Calculate simple confidence score
        const artistMatch = trackArtists.toLowerCase().includes(artist.toLowerCase());
        const titleMatch = track.name.toLowerCase().includes(title.toLowerCase());
        const confidence = (artistMatch ? 0.5 : 0) + (titleMatch ? 0.5 : 0);

        const result: SearchResult = {
          found: true,
          spotifyUri: track.uri,
          spotifyUrl: track.external_urls.spotify,
          spotifyName: track.name,
          spotifyArtist: trackArtists,
          confidence,
        };

        return NextResponse.json({ success: true, data: result });
      }
    }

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
```

## MCP Tools for Development

When building this application with Claude Code, these MCP tools are particularly useful:

### Context7
Use for looking up documentation for libraries:
- Next.js App Router patterns
- NextAuth.js configuration
- Spotify Web API endpoints
- DeepSeek API documentation

```
--c7 flag or automatic activation on library imports
```

### Playwright
Use for E2E testing of the complete flow:
- Test URL submission and extraction
- Validate OAuth flow works correctly
- Test playlist creation end-to-end

```
--play flag for testing workflows
```

### Sequential Thinking
Use for complex debugging and architecture decisions:
- Debugging AI prompt engineering
- Optimizing search strategies
- Planning error handling flows

```
--seq flag or --think for complex analysis
```

## Vercel Deployment

### Configuration

Create `vercel.json` for optimal settings:

```json
{
  "functions": {
    "src/app/api/extract-tracklist/route.ts": {
      "maxDuration": 60
    }
  },
  "env": {
    "DEEPSEEK_API_KEY": "@deepseek-api-key",
    "SPOTIFY_CLIENT_ID": "@spotify-client-id",
    "SPOTIFY_CLIENT_SECRET": "@spotify-client-secret",
    "NEXTAUTH_SECRET": "@nextauth-secret"
  }
}
```

### Deployment Steps

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/your-username/universal-tracklist-extractor.git
   git push -u origin main
   ```

2. **Connect to Vercel**
   - Import project from GitHub
   - Configure environment variables in Vercel dashboard
   - Set `NEXTAUTH_URL` to your Vercel deployment URL
   - Set `SPOTIFY_REDIRECT_URI` to `https://your-domain.vercel.app/api/auth/callback/spotify`

3. **Update Spotify App Settings**
   - Add your Vercel domain to redirect URIs in Spotify Developer Dashboard
   - Ensure all redirect URIs match exactly

### Environment Variable Setup

In Vercel dashboard, add these environment variables:

| Variable | Value |
|----------|-------|
| `DEEPSEEK_API_KEY` | Your DeepSeek API key |
| `SPOTIFY_CLIENT_ID` | From Spotify Developer Dashboard |
| `SPOTIFY_CLIENT_SECRET` | From Spotify Developer Dashboard |
| `SPOTIFY_REDIRECT_URI` | `https://your-domain.vercel.app/api/auth/callback/spotify` |
| `NEXTAUTH_URL` | `https://your-domain.vercel.app` |
| `NEXTAUTH_SECRET` | Generate with `openssl rand -base64 32` |

## Cost Estimation

### DeepSeek API
- **Input**: ~$0.14 per million tokens
- **Output**: ~$0.28 per million tokens
- **Per extraction**: ~$0.001-0.003 (15k input + 2k output tokens)
- **Monthly (1000 extractions)**: ~$1-3

### Vercel
- **Hobby**: Free (100GB bandwidth, 100 hours serverless)
- **Pro**: $20/month (1TB bandwidth, 1000 hours serverless)

### Spotify API
- Free (rate limited to ~180 requests/minute)

## Security Considerations

### URL Validation
- Validate URL protocol (HTTP/HTTPS only)
- Set reasonable timeout (30 seconds)
- Limit HTML content size for AI processing

### API Key Protection
- Never expose DeepSeek or Spotify keys client-side
- Use environment variables exclusively
- Rotate keys if compromised

### Rate Limiting
Consider adding rate limiting for production:
- Per-IP limits on extraction endpoint
- Daily limits per user session
- Batch Spotify API calls with delays

## Limitations

1. **AI Accuracy**: DeepSeek may not correctly identify all track formats
2. **No Caching**: Each request re-fetches and re-processes the page
3. **Page Structure**: Very dynamic/JS-heavy pages may not extract well
4. **Token Limits**: Large pages truncated to 15k characters

## Future Enhancements

- **Multiple AI Models**: Fallback to Claude/GPT if DeepSeek fails
- **Better Confidence Scoring**: Use fuzzy matching for Spotify searches
- **Playlist Preview**: Show matches before creating playlist
- **Bulk Processing**: Handle multiple URLs at once
- **Export Options**: CSV/JSON export of extracted tracks
