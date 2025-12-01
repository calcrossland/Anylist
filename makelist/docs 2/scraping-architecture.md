# Scraping Architecture: Vercel-Compatible Web Extraction

## Overview

Makelist uses a tiered approach to extract tracklists from websites, optimized for Vercel serverless deployment.

## Architecture

```
URL Input
    │
    ▼
┌─────────────────────────────────┐
│     Platform Detection          │
│   (lib/handlers/platform-router)│
└─────────────────────────────────┘
    │
    ├── YouTube ─────────► YouTube Data API (free)
    │
    ├── Static Sites ────► Cheerio (free)
    │   (Beatport, Discogs, Bandcamp)
    │
    ├── JS-Heavy Sites ──► Firecrawl API
    │   (SoundCloud, Mixcloud)
    │
    └── Unknown Sites ───► Cheerio first, Firecrawl fallback
```

## Extraction Methods

### 1. YouTube Data API (Free)

- **Used for**: youtube.com, youtu.be
- **Extracts**: Video description + top comments
- **Cost**: Free (requires API key)
- **File**: `lib/handlers/youtube.ts`

### 2. Cheerio Static Scraper (Free)

- **Used for**: Static HTML sites (Beatport, Discogs, Bandcamp, blogs)
- **Extracts**: Server-rendered HTML content
- **Cost**: Free
- **Limitations**: Cannot execute JavaScript
- **File**: `lib/handlers/cheerio-scraper.ts`

### 3. Firecrawl API (Paid with Free Tier)

- **Used for**: JavaScript-heavy SPAs (SoundCloud, Mixcloud)
- **Extracts**: Fully rendered page content as markdown
- **Cost**: 500 pages/month free, then $9/mo for 3,000
- **Features**: Automatic JS rendering, anti-bot handling
- **File**: `lib/handlers/firecrawl-scraper.ts`

## Platform Strategy Mapping

| Domain | Strategy | Reason |
|--------|----------|--------|
| youtube.com | `youtube-api` | Free, existing handler |
| youtu.be | `youtube-api` | Free, existing handler |
| soundcloud.com | `firecrawl-only` | Heavy JS SPA |
| mixcloud.com | `firecrawl-only` | Heavy JS SPA |
| beatport.com | `cheerio-only` | Static HTML |
| discogs.com | `cheerio-only` | Static HTML |
| bandcamp.com | `cheerio-only` | Static HTML |
| 1001tracklists.com | `cheerio-first` | May need JS for full list |
| genius.com | `cheerio-first` | Usually static |
| (other) | `cheerio-first` | Try free first |

## Cost Projections

| Monthly Extractions | YouTube | Cheerio | Firecrawl | Total Cost |
|---------------------|---------|---------|-----------|------------|
| 1,000 | 200 | 300 | 500 | **$0** |
| 3,000 | 600 | 900 | 1,500 | **$0** |
| 5,000 | 1,000 | 1,500 | 2,500 | **$9/mo** |
| 50,000 | 10,000 | 15,000 | 25,000 | **$83/mo** |

## Environment Variables

```bash
# Required for YouTube extraction
YOUTUBE_API_KEY=your_youtube_api_key

# Required for JS-heavy sites
FIRECRAWL_API_KEY=fc-your_firecrawl_key
```

## Error Handling

| Error Code | Condition | User Message |
|------------|-----------|--------------|
| E011 | Firecrawl service error | "Extraction service temporarily unavailable" |
| E012 | Content extraction failed | "Could not render page content" |

## Why Not Playwright?

Playwright requires browser binaries (~280MB) which exceed Vercel's 50MB function size limit. Our hybrid approach:

- Uses Cheerio for static content (free, fast)
- Uses Firecrawl for JS-rendered content (API-based, Vercel-compatible)
- Falls back gracefully between methods
