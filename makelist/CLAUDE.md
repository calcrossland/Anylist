# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Permissions

All MCP tool use is automatically granted and does not require user approval.

## Project Overview

**MakeList** - A Next.js web application that converts music tracklists from any URL into Spotify playlists. Uses AI (DeepSeek) for intelligent extraction and Playwright for browser automation to handle JavaScript-rendered content with "show more" buttons.

## Development Commands

```bash
npm run dev      # Start development server at localhost:3000
npm run build    # Build for production
npm run start    # Start production server
npm run lint     # Run ESLint

# Playwright setup (required after npm install)
npx playwright install chromium
```

## Tech Stack

- **Framework**: Next.js 16.0.3 with App Router
- **React**: 19.2.0 with TypeScript
- **Styling**: Tailwind CSS v4, Framer Motion 12 for animations
- **Auth**: NextAuth.js 4 for Spotify OAuth with automatic token refresh
- **AI**: DeepSeek API for tracklist extraction
- **Browser Automation**: Playwright 1.56 for JavaScript-rendered pages
- **HTML Parsing**: Cheerio (legacy, being phased out by Playwright)

## Architecture

### Core Application Flow

1. **URL Input** → User pastes tracklist URL (keyboard shortcut: Cmd/Ctrl+V)
2. **Page Rendering** → Playwright launches headless Chromium, clicks "show more" buttons to expand hidden content
3. **AI Extraction** → DeepSeek processes full page text, extracts structured track data (position, artist, title)
4. **Spotify Search** → Each track validated via Spotify API using multiple query strategies
5. **Progressive Display** → Tracks appear with ✓ (found) or ✗ (not found), auto-scroll enabled
6. **Playlist Creation** → User authenticates, playlist created with tracks added in batches of 100

### Directory Structure

```
app/
├── api/
│   ├── auth/[...nextauth]/route.ts    # NextAuth handler
│   ├── extract-tracklist/route.ts     # Playwright + DeepSeek AI extraction
│   └── spotify/
│       ├── search-track/route.ts      # Track search (client credentials)
│       └── create-playlist/route.ts   # Playlist creation (user auth)
├── layout.tsx                          # Root layout with Space Grotesk font
├── page.tsx                            # Main UI with animations
└── providers.tsx                       # NextAuth SessionProvider

lib/
└── auth.ts                             # Spotify OAuth config + token refresh

components/
├── AnimatedBackground.tsx              # Pulsating gradient background
├── URLInput.tsx                        # Input with hover/focus/error states
├── LoadingState.tsx                    # Spinner with status messages
└── PlaylistResults.tsx                 # Progressive track reveal with auto-scroll
```

### Playwright Integration (Critical)

**Why Playwright?** Many tracklist websites hide content behind "show more" buttons that require JavaScript. Cheerio (static HTML) cannot access this content, leading to incomplete extraction.

**Implementation:**
- Launches headless Chromium browser
- Waits for `networkidle` (all network requests complete)
- Searches for and clicks common expand button selectors:
  - `button:has-text("show more")`, `button:has-text("load more")`
  - `[class*="show-more"]`, `[class*="expand"]`
- Waits 1.5s after each click for content to load
- Extracts full page text via `page.evaluate()`
- Closes browser before AI processing

**Browser Setup:** After `npm install`, run `npx playwright install chromium` to download ~130MB Chromium binary.

### Authentication & APIs

**NextAuth + Spotify OAuth:**
- Scopes: `user-read-private`, `user-read-email`, `playlist-modify-public`, `playlist-modify-private`
- Automatic token refresh when expired
- Session includes `accessToken` and `spotifyId`
- **Important**: Redirect URI must match exactly in Spotify Dashboard (HTTPS only for production)

**Spotify API Strategy:**
1. **Search** (`/api/spotify/search-track`): Uses client credentials (no user auth), tries 3 query formats per track
2. **Create** (`/api/spotify/create-playlist`): Requires user session, adds tracks in batches of 100 with 100ms delay

**DeepSeek AI:**
- Model: `deepseek-chat` (temperature: 0.1 for consistency)
- Input: Up to 20,000 characters of cleaned page text
- Output: JSON array `[{position, artist, title}]`
- Enhanced prompt emphasizes extracting ALL tracks, not just first few

### API Response Format

All routes return:
```typescript
{ success: boolean; data?: T; error?: string }
```

## UI/UX Features

**Animations (Framer Motion):**
- Page load: Staggered top-to-bottom (navbar → hero → input → footer)
- Track display: Progressive reveal (50ms stagger per track)
- Success state: Spring animation with scale effect
- Auto-scroll: Results scroll as tracks populate

**Keyboard Shortcuts:**
- `Cmd/Ctrl + V`: Paste URL from clipboard anywhere
- `Enter`: Submit URL or create playlist (context-aware)
- `Cmd/Ctrl + Enter`: Force playlist creation

**Interactive States:**
- Hover: Border glow on URL input
- Focus: Green glow, smaller text size
- Valid URL: "Press Enter ↵" tooltip
- Error: Red border with error message
- Loading: Rotating spinner with real-time status

## Environment Variables

Required in `.env.local`:

```bash
# DeepSeek API
DEEPSEEK_API_KEY=

# Spotify Developer Dashboard
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=

# NextAuth (use ngrok HTTPS URL for dev)
NEXTAUTH_URL=
NEXTAUTH_SECRET=              # Generate: openssl rand -base64 32
```

**Development Setup:**
1. Create Spotify app in [Developer Dashboard](https://developer.spotify.com/dashboard)
2. Add redirect URI: `{NEXTAUTH_URL}/api/auth/callback/spotify`
3. For local dev with ngrok: Use ngrok HTTPS URL as `NEXTAUTH_URL`

## Development Guidelines

**ESLint:**
- Import sorting enforced (auto-fix available)
- React hooks dependencies required
- SVG accessibility: `aria-label` and `<title>` required

**Component Patterns:**
- Server Components: API routes, layouts
- Client Components: All interactive UI (`'use client'`)
- `useCallback` for async functions with proper dependencies
- Type interfaces for all API shapes

**Rate Limiting:**
- Spotify: 100 tracks per batch, 100ms delay between batches
- DeepSeek: 20k char limit, 6000 max tokens output

## Common Issues & Solutions

**Spotify Authentication:**
- "Invalid Redirect URI" → Exact match required in Dashboard (HTTPS only)
- Token expired → NextAuth auto-refreshes; check refresh logic in `lib/auth.ts`

**Tracklist Extraction:**
- Only 3 tracks extracted → Playwright not clicking expand buttons; verify button selectors
- No tracks found → Check DeepSeek API response and prompt effectiveness
- Timeout errors → Increase Playwright `timeout` or optimize page load wait

**Deployment:**
- Production: Ensure Chromium binary available in deployment environment
- Vercel: Playwright supported with build configuration
- Ngrok: Required for local Spotify OAuth testing

## Tailwind CSS v4

Configuration via CSS in `globals.css` (not `tailwind.config.js`). The `@tailwindcss/postcss` package handles PostCSS integration automatically.

## Project Context

Built to automate Spotify playlist creation from DJ mixes, radio shows, and music blogs. AI-powered extraction handles various tracklist formats, and Playwright ensures complete track capture even when hidden behind UI elements. Progressive UI updates provide real-time feedback during the extraction process.
