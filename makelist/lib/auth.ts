import SpotifyProvider from 'next-auth/providers/spotify';
import type { JWT } from 'next-auth/jwt';
import type { NextAuthOptions } from 'next-auth';

import { logger } from '@/lib/logger';

// Environment variables - validated at runtime, not build time
// During Vercel builds, env vars may not be available, so we use fallbacks
const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID ?? '';
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET ?? '';
const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET ?? '';

// Runtime validation helper - only validates when actually needed
function validateCredentials() {
  if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET) {
    throw new Error(
      'Missing required Spotify credentials. Please set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET environment variables.'
    );
  }
  if (!NEXTAUTH_SECRET) {
    throw new Error(
      'Missing NEXTAUTH_SECRET. Please set the NEXTAUTH_SECRET environment variable.'
    );
  }
}

const scope = [
  'user-read-private',
  'user-read-email',
  'playlist-modify-public',
  'playlist-modify-private',
].join(' ');

export const authOptions: NextAuthOptions = {
  providers: [
    SpotifyProvider({
      clientId: SPOTIFY_CLIENT_ID,
      clientSecret: SPOTIFY_CLIENT_SECRET,
      authorization: {
        params: {
          scope,
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, user }) {
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.accessTokenExpires = (account.expires_at ?? 0) * 1000;
        token.spotifyId = user?.id || '';
      }

      if (Date.now() < (token.accessTokenExpires as number)) {
        return token;
      }

      return await refreshAccessToken(token);
    },
    async session({ session, token }) {
      return {
        ...session,
        accessToken: token.accessToken,
        spotifyId: token.spotifyId,
        error: token.error,
      };
    },
  },
  // CSRF protection with SameSite=Lax (NOT Strict - Strict breaks OAuth redirects)
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === 'production'
          ? '__Secure-next-auth.session-token'
          : 'next-auth.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax', // CRITICAL: Use 'lax' not 'strict' for OAuth compatibility
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
    callbackUrl: {
      name:
        process.env.NODE_ENV === 'production'
          ? '__Secure-next-auth.callback-url'
          : 'next-auth.callback-url',
      options: {
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
    csrfToken: {
      name:
        process.env.NODE_ENV === 'production'
          ? '__Host-next-auth.csrf-token'
          : 'next-auth.csrf-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  },
  secret: NEXTAUTH_SECRET,
  // Session configuration
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
};

async function refreshAccessToken(token: JWT): Promise<JWT> {
  const log = logger.child({ operation: 'refreshToken' });

  try {
    // Validate credentials at runtime when actually needed
    validateCredentials();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(
          `${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`
        ).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: token.refreshToken as string,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const refreshed = await response.json();

    if (!response.ok) {
      log.error('Token refresh failed', refreshed);
      throw refreshed;
    }

    log.debug('Token refreshed successfully');

    return {
      ...token,
      accessToken: refreshed.access_token,
      accessTokenExpires: Date.now() + refreshed.expires_in * 1000,
      refreshToken: refreshed.refresh_token ?? token.refreshToken,
    };
  } catch (error) {
    log.error('Token refresh error', error);
    return { ...token, error: 'RefreshAccessTokenError' };
  }
}
