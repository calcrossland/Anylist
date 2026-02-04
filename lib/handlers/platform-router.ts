/**
 * Platform Router
 *
 * Routes URLs to the appropriate scraping strategy based on domain.
 * Optimizes for cost (free methods first) and reliability.
 */

import type { PlatformConfig, ScrapingStrategy } from './scraper';

/**
 * Platform-specific scraping configurations
 *
 * Strategies:
 * - youtube-api: Use YouTube Data API (free, existing)
 * - cheerio-only: Static HTML only (free, fast)
 * - firecrawl-only: Always use Firecrawl (JS required)
 * - cheerio-first: Try Cheerio, fallback to Firecrawl
 */
const PLATFORM_CONFIGS: Record<string, PlatformConfig> = {
  // YouTube - Use existing API handler
  'youtube.com': { strategy: 'youtube-api', name: 'YouTube' },
  'youtu.be': { strategy: 'youtube-api', name: 'YouTube' },
  'www.youtube.com': { strategy: 'youtube-api', name: 'YouTube' },
  'm.youtube.com': { strategy: 'youtube-api', name: 'YouTube' },
  'music.youtube.com': { strategy: 'firecrawl-scroll', name: 'YouTube Music' },
  'www.music.youtube.com': { strategy: 'firecrawl-scroll', name: 'YouTube Music' },

  // Heavy JS SPAs - Need Firecrawl
  'bbc.co.uk': { strategy: 'firecrawl-only', name: 'BBC Sounds' },
  'www.bbc.co.uk': { strategy: 'firecrawl-only', name: 'BBC Sounds' },
  'soundcloud.com': { strategy: 'firecrawl-only', name: 'SoundCloud' },
  'www.soundcloud.com': { strategy: 'firecrawl-only', name: 'SoundCloud' },
  'mixcloud.com': { strategy: 'firecrawl-only', name: 'Mixcloud' },
  'www.mixcloud.com': { strategy: 'firecrawl-only', name: 'Mixcloud' },
  'nts.live': { strategy: 'firecrawl-only', name: 'NTS Live' },
  'www.nts.live': { strategy: 'firecrawl-only', name: 'NTS Live' },
  'worldwidefm.net': { strategy: 'firecrawl-only', name: 'WorldwideFM' },
  'www.worldwidefm.net': { strategy: 'firecrawl-only', name: 'WorldwideFM' },

  // Static HTML sites - Cheerio works well
  'beatport.com': { strategy: 'cheerio-only', name: 'Beatport' },
  'www.beatport.com': { strategy: 'cheerio-only', name: 'Beatport' },
  'discogs.com': { strategy: 'cheerio-only', name: 'Discogs' },
  'www.discogs.com': { strategy: 'cheerio-only', name: 'Discogs' },
  'mixesdb.com': { strategy: 'cheerio-only', name: 'MixesDB' },
  'www.mixesdb.com': { strategy: 'cheerio-only', name: 'MixesDB' },
  'bandcamp.com': { strategy: 'cheerio-only', name: 'Bandcamp' },
  'last.fm': { strategy: 'cheerio-only', name: 'Last.fm' },
  'www.last.fm': { strategy: 'cheerio-only', name: 'Last.fm' },
  'allmusic.com': { strategy: 'cheerio-only', name: 'AllMusic' },
  'www.allmusic.com': { strategy: 'cheerio-only', name: 'AllMusic' },
  'whosampled.com': { strategy: 'cheerio-only', name: 'WhoSampled' },
  'www.whosampled.com': { strategy: 'cheerio-only', name: 'WhoSampled' },

  // Hybrid - Try Cheerio first, may need JS
  '1001tracklists.com': { strategy: 'cheerio-first', name: '1001Tracklists' },
  'www.1001tracklists.com': {
    strategy: 'cheerio-first',
    name: '1001Tracklists',
  },
  'genius.com': { strategy: 'cheerio-first', name: 'Genius' },
  'www.genius.com': { strategy: 'cheerio-first', name: 'Genius' },
  'setlist.fm': { strategy: 'cheerio-first', name: 'Setlist.fm' },
  'www.setlist.fm': { strategy: 'cheerio-first', name: 'Setlist.fm' },
  'trackid.net': { strategy: 'cheerio-first', name: 'TrackID' },
  'www.trackid.net': { strategy: 'cheerio-first', name: 'TrackID' },
  'residentadvisor.net': {
    strategy: 'cheerio-first',
    name: 'Resident Advisor',
  },
  'www.residentadvisor.net': {
    strategy: 'cheerio-first',
    name: 'Resident Advisor',
  },
  'ra.co': { strategy: 'cheerio-first', name: 'Resident Advisor' },
  'rateyourmusic.com': { strategy: 'cheerio-first', name: 'RateYourMusic' },
  'www.rateyourmusic.com': { strategy: 'cheerio-first', name: 'RateYourMusic' },
};

/**
 * Default configuration for unknown platforms
 */
const DEFAULT_CONFIG: PlatformConfig = {
  strategy: 'cheerio-first',
  name: 'Unknown',
};

/**
 * Get the scraping configuration for a URL
 */
export function getPlatformConfig(url: string): PlatformConfig {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();

    // Check for exact match first
    if (PLATFORM_CONFIGS[hostname]) {
      return PLATFORM_CONFIGS[hostname];
    }

    // Check without www prefix
    const withoutWww = hostname.replace(/^www\./, '');
    if (PLATFORM_CONFIGS[withoutWww]) {
      return PLATFORM_CONFIGS[withoutWww];
    }

    // Check for bandcamp subdomains (artist.bandcamp.com)
    if (hostname.endsWith('.bandcamp.com')) {
      return { strategy: 'cheerio-only', name: 'Bandcamp' };
    }

    return DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

/**
 * Check if a URL is a YouTube URL
 */
export function isYouTubeUrl(url: string): boolean {
  const config = getPlatformConfig(url);
  return config.strategy === 'youtube-api';
}

/**
 * Get all supported platforms for documentation
 */
export function getSupportedPlatforms(): Array<{
  name: string;
  strategy: ScrapingStrategy;
}> {
  const platforms = new Map<string, ScrapingStrategy>();

  for (const config of Object.values(PLATFORM_CONFIGS)) {
    if (!platforms.has(config.name)) {
      platforms.set(config.name, config.strategy);
    }
  }

  return Array.from(platforms.entries()).map(([name, strategy]) => ({
    name,
    strategy,
  }));
}
