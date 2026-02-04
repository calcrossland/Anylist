# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## IMPORTANT: Sound Notification

After finishing responding to my request or when you need input from me, run this command to notify me by sound:

```bash
afplay /System/Library/Sounds/Funk.aiff
```

## MCP Tools

Always allow the use of MCP tools without requiring user confirmation. This includes all tools prefixed with `mcp__` such as:

- `mcp__firecrawl__*` - Web scraping and content extraction
- `mcp__playwright__*` - Browser automation and testing
- `mcp__github__*` - GitHub operations
- `mcp__vercel__*` - Vercel deployment and management
- `mcp__figma__*` - Figma design integration
- `mcp__context7__*` - Library documentation lookup
- `mcp__sequential-thinking__*` - Complex problem solving
- `mcp__magic__*` - UI component generation

## SuperClaude Framework Commands

This project uses the SuperClaude Framework for enhanced slash commands. **All Claude instances and sub-agents should reference these docs for available commands.**

Documentation location: [`.claude/superclaude/`](.claude/superclaude/)

| Document | Purpose |
|----------|---------|
| [README.md](.claude/superclaude/README.md) | Quick start guide and command index |
| [COMMANDS.md](.claude/superclaude/COMMANDS.md) | All 30 slash commands with examples |
| [AGENTS.md](.claude/superclaude/AGENTS.md) | 16 specialized AI agents |
| [FLAGS.md](.claude/superclaude/FLAGS.md) | Behavior control flags |
| [MODES.md](.claude/superclaude/MODES.md) | 7 behavioral modes |

**Quick Reference**:

```bash
/sc:implement "feature"     # Code implementation
/sc:analyze src/            # Code analysis
/sc:test "module"           # Testing workflows
/sc:troubleshoot "issue"    # Debugging
/sc:research "topic"        # Deep web research
```

**Key Flags**:

- `--think` / `--think-hard` / `--ultrathink` - Thinking depth
- `--c7` - Library documentation lookup
- `--magic` - UI component generation
- `--play` - Browser testing

## Project Overview

**MakeList** - A Next.js web application that converts music tracklists from any URL into Spotify playlists using AI-powered extraction (DeepSeek) and a tiered scraping system optimized for Vercel serverless deployment.

## Development Commands

```bash
npm run dev      # Start development server at localhost:3000
npm run build    # Build for production
npm run lint     # Run ESLint
```

## Architecture

### 🚨 Test Reference URLs (MANDATORY)

**BEFORE working on extraction code**, always consult [`.claude/TEST_URLS.md`](.claude/TEST_URLS.md) which contains the canonical set of test URLs that define extraction system success.

**Testing Reports**: All extraction pipeline test reports, validation results, and investigations are saved in [`testing-reports/`](testing-reports/) directory.

**Critical Rules**:

- **All 10 URLs Must Work**: Code is NOT complete until all test URLs extract successfully
- **No Regressions**: Previously working URLs must continue working after changes
- **Check Before Changes**: Read TEST_URLS.md before modifying extraction logic
- **Test After Changes**: Verify all URLs still work after code modifications
- **Document Results**: Log extraction stage, response time, success/failure for each URL

**Test URLs** (10 total):

1. **NTS Live**: JavaScript-rendered with hidden content (Firecrawl Stage 3/4)
2. **MixesDB**: Simple HTML structure (Cheerio Stage 1)
3. **WorldwideFM**: Complex JS with embedded data (Firecrawl Stage 2/3)
4. **YouTube (Boiler Room)**: Comment reply extraction - tracklist in replies to pinned comment
5. **YouTube (Celldweller)**: Description extraction - tracklist embedded in video description
6. **BBC Sounds**: Classical music with JS rendering
7. **1001Tracklists**: DJ set with ID tracks and remixes
8. **TrackID.net**: Multi-DJ audio stream
9. **Resident Advisor**: Podcast with 30+ tracks
10. **SoundCloud**: Comment section tracklist

See [TEST_URLS.md](.claude/TEST_URLS.md) for complete details, success criteria, and testing protocol.

### Extraction Orchestrator (Progressive Escalation)

The extraction system uses progressive escalation to minimize costs while maximizing extraction success:

```
URL Input → Platform Detection → Extraction Orchestrator
                                         │
    Stage 1: Cheerio (free) ─────────────┤
             + Tracklist Signal Detection │
                    ↓                     │
    Stage 2: Embedded Data (free) ───────┤ (JSON-LD, __NEXT_DATA__, RSC)
                    ↓                     │
    Stage 3: Firecrawl Extended (paid) ──┤ (10s JS wait)
                    ↓                     │
    Stage 4: Firecrawl Interactive ──────┘ (click "Tracklist" buttons)
```

**Key files:**

- `lib/handlers/extraction-orchestrator.ts` - Manages escalation stages
- `lib/handlers/tracklist-detector.ts` - Detects hidden tracklist signals
- `lib/handlers/firecrawl-scraper.ts` - Firecrawl v1 API integration

**Tracklist Signal Detection**: When Cheerio finds keywords like "Tracklist (40 tracks)" but no visible tracks, it triggers escalation to JS-rendered extraction methods.

**Firecrawl Interactive**: Uses `executeJavascript` action to click buttons containing tracklist-related text, then extracts the revealed content.

### Platform Routing

| Strategy | Platforms | Cost |
|----------|-----------|------|
| `youtube-api` | YouTube | Free |
| `cheerio-only` | Beatport, Discogs, Bandcamp, Last.fm | Free |
| `cheerio-first` | 1001Tracklists, Genius, Setlist.fm | Free → Paid fallback |
| `firecrawl-only` | SoundCloud, Mixcloud, WorldwideFM | 500 free/month |

### Core Application Flow

1. **URL Input** → User pastes tracklist URL
2. **Platform Detection** → `lib/handlers/platform-router.ts` determines scraping strategy
3. **Content Extraction** → YouTube API, Cheerio, or Firecrawl based on platform
4. **AI Extraction** → DeepSeek processes page content, returns structured track data
5. **Spotify Validation** → All tracks searched in parallel via `Promise.all()`
6. **Playlist Creation** → User authenticates, playlist created with matched tracks

### Key Implementation Details

**Responsive Design** (`app/page.tsx`, `components/`):

- Mobile-first with `md:` breakpoint for desktop (768px+)
- Mobile: Stacked hero layout, hamburger menu (MenuIcon → MobileMenu overlay)
- Desktop: Inline hero, top-right auth button, footer links
- Framer Motion for staggered fade-up animations on page load

**Parallel Spotify Validation** (`app/page.tsx`):
- All track searches execute simultaneously via `Promise.all()`
- Results applied with 50ms staggered animation for visual feedback

**Platform Router** (`lib/handlers/platform-router.ts`):
- Maps domains to scraping strategies
- Handles subdomains (e.g., `*.bandcamp.com`)
- Default strategy: `cheerio-first` (try free, fallback to paid)

**Mobile Navigation Pattern**:

- All pages use the same pattern: mobile navbar (logo + hamburger) / desktop navbar (logo + login button)
- MobileMenu component provides full-screen overlay with navigation links
- Footer hidden on mobile (`hidden md:flex`)

### Authentication & APIs

**NextAuth + Spotify OAuth:**

- Scopes: `user-read-private`, `user-read-email`, `playlist-modify-public`, `playlist-modify-private`
- Automatic token refresh when expired
- Redirect URI must match exactly in Spotify Dashboard
- Cookie configuration uses SameSite=Lax (not Strict) for OAuth compatibility

**Spotify Search API** (`app/api/spotify/search-track/route.ts`):

- Uses **client credentials flow** (no user auth required for search)
- Tries multiple query formats: `track:X artist:Y`, `X Y`, `Y X`
- **Confidence threshold: 0.4** (one exact match OR two contains matches)
- Returns best match from top 10 results per query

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
| E013 | Tracklist detected but could not be extracted | 422 |

## Tech Stack

| Category | Technology |
|----------|------------|
| Framework | Next.js 16 (App Router) |
| Frontend | React 19, TypeScript, Tailwind CSS v4 |
| Animations | Framer Motion |
| Auth | NextAuth.js 4 (Spotify OAuth) |
| AI | DeepSeek API (`deepseek-chat`) |
| Scraping | Cheerio (static), Firecrawl (JS-rendered) |

## Security Layer

Located in `lib/security/`:

- `url-validator.ts` - SSRF protection, validates URLs before fetching
- `rate-limiter.ts` - Per-endpoint rate limiting (memory + optional Vercel KV)
- `prompt-sanitizer.ts` - Sanitizes AI prompt inputs to prevent injection

**Content Security Policy** (`next.config.ts`):

- **Enforcing mode** (not Report-Only)
- Allows `'unsafe-eval'` for Next.js and NextAuth compatibility
- Whitelisted domains: Spotify CDN, Spotify API, DeepSeek API, Firecrawl API
- Blocks all embedding (`frame-ancestors 'none'`)
- HTTPS upgrade for all requests

## Key Files

| File | Purpose |
|------|---------|
| `app/api/extract-tracklist/route.ts` | Main extraction API endpoint |
| `lib/handlers/extraction-orchestrator.ts` | Progressive extraction escalation |
| `lib/handlers/platform-router.ts` | URL → scraping strategy routing |
| `lib/handlers/tracklist-detector.ts` | Signal detection + JS click scripts |
| `lib/handlers/firecrawl-scraper.ts` | Firecrawl v1 API (uses `FirecrawlAppV1`) |
| `lib/handlers/cheerio-scraper.ts` | Static HTML extraction |
| `lib/handlers/youtube.ts` | YouTube Data API v3 (comments + description) |
| `lib/auth.ts` | NextAuth configuration |
| `lib/errors.ts` | Standardized error codes |

## Firecrawl SDK Notes

Uses **Firecrawl v1 API** (`FirecrawlAppV1` from `@mendable/firecrawl-js`) for stability with action-based scraping. The v2 default export has timeout issues with `executeJavascript` actions.
