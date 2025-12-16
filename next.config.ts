import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Security headers configuration
  async headers() {
    return [
      {
        // Apply to all routes
        source: '/:path*',
        headers: [
          // DNS Prefetch Control
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          // Strict Transport Security (HTTPS enforcement)
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          // Prevent MIME type sniffing
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // Clickjacking protection (allows same-origin frames)
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          // XSS Protection (legacy browser support)
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          // Referrer Policy
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Permissions Policy (restrict browser features)
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          // Content Security Policy - Enforcing mode
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Scripts: self + inline (required for Next.js) + eval (required for Next.js dev) + Vercel Live
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://vercel.live",
              // Styles: self + inline (required for styled-jsx and Tailwind)
              "style-src 'self' 'unsafe-inline'",
              // Images: self + data URIs + Spotify CDN
              "img-src 'self' data: https://i.scdn.co https://*.scdn.co https://*.spotifycdn.com",
              // Fonts: self + data URIs
              "font-src 'self' data:",
              // Connect: self + Spotify API + DeepSeek API + Vercel Live
              "connect-src 'self' https://api.spotify.com https://accounts.spotify.com https://api.deepseek.com https://firecrawl.dev https://api.firecrawl.dev https://vercel.live wss://ws-us3.pusher.com",
              // Frames: Allow Vercel Live preview toolbar
              "frame-src https://vercel.live",
              // Frame ancestors: none (no embedding of our site)
              "frame-ancestors 'none'",
              // Form actions: self only
              "form-action 'self'",
              // Base URI: self only
              "base-uri 'self'",
              // Upgrade insecure requests
              'upgrade-insecure-requests',
            ].join('; '),
          },
        ],
      },
      {
        // API-specific headers
        source: '/api/:path*',
        headers: [
          // Prevent caching of API responses with sensitive data
          {
            key: 'Cache-Control',
            value: 'no-store, max-age=0',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
