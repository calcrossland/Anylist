# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**MakeList** - A Next.js web application that converts music tracklists from any URL into Spotify playlists using AI-powered extraction (DeepSeek) and a tiered scraping system optimized for Vercel serverless deployment.

## Development Commands

```bash
npm run dev      # Start development server at localhost:3000
npm run build    # Build for production
npm run lint     # Run ESLint
```

## Architecture

### Tiered Content Extraction System

The app uses a cost-optimized extraction strategy that routes URLs to the appropriate scraping method:

```
URL Input → Platform Detection → Strategy Selection
                                       │
            ┌──────────────────────────┼──────────────────────────┐
            │                          │                          │
       YouTube API              Cheerio (Static)          Firecrawl (JS)
         (Free)                     (Free)                  (Paid)
            │                          │                          │
    youtube.com              beatport.com              soundcloud.com
    youtu.be                 discogs.com               mixcloud.com
                             bandcamp.com
                             1001tracklists.com*

                    * cheerio-first: tries Cheerio, falls back to Firecrawl
```

| Strategy | Platforms | Cost |
|----------|-----------|------|
| `youtube-api` | YouTube | Free |
| `cheerio-only` | Beatport, Discogs, Bandcamp, Last.fm | Free |
| `cheerio-first` | 1001Tracklists, Genius, Setlist.fm | Free → Paid fallback |
| `firecrawl-only` | SoundCloud, Mixcloud | 500 free/month |

### Core Application Flow

1. **URL Input** → User pastes tracklist URL
2. **Platform Detection** → `lib/handlers/platform-router.ts` determines scraping strategy
3. **Content Extraction** → YouTube API, Cheerio, or Firecrawl based on platform
4. **AI Extraction** → DeepSeek processes page content, returns structured track data
5. **Spotify Validation** → All tracks searched in parallel via `Promise.all()`
6. **Playlist Creation** → User authenticates, playlist created with matched tracks

### Directory Structure

```
app/
├── api/
│   ├── auth/[...nextauth]/route.ts    # NextAuth handler
│   ├── extract-tracklist/route.ts     # Tiered extraction orchestrator
│   └── spotify/
│       ├── search-track/route.ts      # Track search (client credentials)
│       └── create-playlist/route.ts   # Playlist creation (user auth)
├── privacy/page.tsx                    # Privacy Policy
├── terms/page.tsx                      # Terms & Conditions
├── page.tsx                            # Main UI with parallel validation
└── providers.tsx                       # NextAuth SessionProvider

lib/
├── handlers/
│   ├── scraper.ts                      # Shared types (ScrapingResult, ScrapingError)
│   ├── platform-router.ts              # URL → strategy mapping
│   ├── cheerio-scraper.ts              # Static HTML extraction
│   ├── firecrawl-scraper.ts            # JS rendering via Firecrawl API
│   └── youtube.ts                      # YouTube Data API (comments, description)
├── security/
│   ├── rate-limiter.ts                 # Sliding window rate limiting
│   ├── prompt-sanitizer.ts             # AI prompt injection protection
│   └── url-validator.ts                # SSRF protection, URL validation
├── utils/
│   ├── sanitize.ts                     # Input sanitization
│   └── url-detector.ts                 # YouTube video ID extraction
├── auth.ts                             # Spotify OAuth config + token refresh
├── errors.ts                           # Error codes E001-E500 with user guidance
└── logger.ts                           # Structured logging with request IDs

components/
├── AnimatedBackground.tsx              # Pulsating gradient background
├── URLInput.tsx                        # Input with hover/focus/error states
├── LoadingState.tsx                    # Spinner with status messages
└── PlaylistResults.tsx                 # Track display with animations
```

### Key Implementation Details

**Parallel Spotify Validation** (`app/page.tsx`):
- All track searches execute simultaneously via `Promise.all()`
- Results applied with 50ms staggered animation for visual feedback
- ~8x faster than sequential validation

**Platform Router** (`lib/handlers/platform-router.ts`):
- Maps domains to scraping strategies
- Handles subdomains (e.g., `*.bandcamp.com`)
- Default strategy: `cheerio-first` (try free, fallback to paid)

**Firecrawl Integration** (`lib/handlers/firecrawl-scraper.ts`):
- Waits 3s for dynamic content to load
- Returns LLM-ready markdown
- Handles rate limits and service errors gracefully

### Authentication & APIs

**NextAuth + Spotify OAuth:**
- Scopes: `user-read-private`, `user-read-email`, `playlist-modify-public`, `playlist-modify-private`
- Automatic token refresh when expired
- Redirect URI must match exactly in Spotify Dashboard

**DeepSeek AI:**
- Model: `deepseek-chat` (temperature: 0.1)
- Input: Up to 20,000 characters of cleaned page text
- Output: JSON array `[{position, artist, title}]`

## Environment Variables

Required in `.env.local`:

```bash
DEEPSEEK_API_KEY=           # AI extraction
SPOTIFY_CLIENT_ID=          # Spotify Developer Dashboard
SPOTIFY_CLIENT_SECRET=      # Spotify Developer Dashboard
NEXTAUTH_URL=               # http://localhost:3000 or production URL
NEXTAUTH_SECRET=            # openssl rand -base64 32

# Optional - enables faster YouTube extraction
YOUTUBE_API_KEY=

# Optional - required for SoundCloud, Mixcloud, and Cheerio fallbacks
FIRECRAWL_API_KEY=          # Get from firecrawl.dev
```

## Error Codes

| Code | Description | HTTP |
|------|-------------|------|
| E001 | Unable to access URL | 502 |
| E002 | Invalid URL format | 400 |
| E003 | No tracks found | 422 |
| E004 | Spotify search unavailable | 503 |
| E005 | Playlist creation failed | 500 |
| E006 | Rate limit exceeded | 429 |
| E007 | Session expired | 401 |
| E011 | Extraction service unavailable | 503 |
| E012 | Could not render page content | 422 |

## Tech Stack

| Category | Technology |
|----------|------------|
| Framework | Next.js 16 (App Router) |
| Frontend | React 19, TypeScript, Tailwind CSS v4 |
| Animations | Framer Motion |
| Auth | NextAuth.js 4 (Spotify OAuth) |
| AI | DeepSeek API (`deepseek-chat`) |
| Scraping | Cheerio (static), Firecrawl (JS) |

## Key Documentation

- [Docs/scraping-architecture.md](Docs/scraping-architecture.md) - Extraction system details
- [Docs/DESIGN_SYSTEM.md](Docs/DESIGN_SYSTEM.md) - UI components, design tokens
- [Docs/SECURITY_AUDIT.md](Docs/SECURITY_AUDIT.md) - Security assessment
