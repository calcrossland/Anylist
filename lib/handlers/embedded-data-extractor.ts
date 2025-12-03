/**
 * Embedded Data Extractor
 *
 * Extracts tracklist data from non-visible sources in HTML:
 * - JSON-LD structured data
 * - Next.js RSC payloads (self.__next_f.push)
 * - Next.js __NEXT_DATA__
 * - Schema.org microdata
 * - Data attributes
 */

import { logger } from '@/lib/logger';

export interface EmbeddedTrack {
  artist: string;
  title: string;
  position?: number;
}

export interface EmbeddedExtractionResult {
  tracks: EmbeddedTrack[];
  source: 'json-ld' | 'next-rsc' | 'next-data' | 'microdata' | 'data-attrs' | 'none';
  rawData?: string;
}

/**
 * Main entry point - try all extraction methods
 */
export function extractFromEmbeddedData(rawHtml: string): EmbeddedExtractionResult {
  const log = logger.child({ module: 'embedded-data-extractor' });

  // Try each method in order of reliability
  const methods: Array<() => EmbeddedExtractionResult> = [
    () => extractFromJsonLd(rawHtml),
    () => extractFromNextData(rawHtml),
    () => extractFromNextRsc(rawHtml),
    () => extractFromMicrodata(rawHtml),
    () => extractFromDataAttributes(rawHtml),
  ];

  for (const method of methods) {
    try {
      const result = method();
      if (result.tracks.length > 0) {
        log.debug('Embedded extraction successful', {
          source: result.source,
          trackCount: result.tracks.length,
        });
        return result;
      }
    } catch (error) {
      log.debug('Embedded extraction method failed', {
        error: error instanceof Error ? error.message : 'Unknown',
      });
    }
  }

  return { tracks: [], source: 'none' };
}

/**
 * Extract from JSON-LD structured data
 * Looks for MusicRecording, MusicPlaylist, ItemList schemas
 */
function extractFromJsonLd(html: string): EmbeddedExtractionResult {
  const tracks: EmbeddedTrack[] = [];

  // Find all JSON-LD script tags
  const jsonLdRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const jsonLdMatches = html.matchAll(jsonLdRegex);

  for (const match of jsonLdMatches) {
    try {
      const data = JSON.parse(match[1]);
      const extracted = extractTracksFromJsonLdObject(data);
      tracks.push(...extracted);
    } catch {
      // Invalid JSON, skip
    }
  }

  return { tracks: normalizePositions(tracks), source: 'json-ld' };
}

/**
 * Recursively extract tracks from JSON-LD object
 */
function extractTracksFromJsonLdObject(obj: unknown): EmbeddedTrack[] {
  const tracks: EmbeddedTrack[] = [];

  if (!obj || typeof obj !== 'object') return tracks;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      tracks.push(...extractTracksFromJsonLdObject(item));
    }
    return tracks;
  }

  const record = obj as Record<string, unknown>;
  const type = record['@type'];

  // MusicRecording schema
  if (type === 'MusicRecording' || type === 'Track') {
    const track = extractTrackFromSchema(record);
    if (track) tracks.push(track);
  }

  // MusicPlaylist or ItemList
  if (type === 'MusicPlaylist' || type === 'ItemList') {
    const items = record.track || record.itemListElement;
    if (Array.isArray(items)) {
      tracks.push(...extractTracksFromJsonLdObject(items));
    }
  }

  // ListItem wrapper
  if (type === 'ListItem') {
    const item = record.item;
    if (item) {
      const extracted = extractTracksFromJsonLdObject(item);
      const position = typeof record.position === 'number' ? record.position : undefined;
      if (extracted.length > 0 && position !== undefined) {
        extracted[0].position = position;
      }
      tracks.push(...extracted);
    }
  }

  // Check nested properties
  for (const value of Object.values(record)) {
    if (value && typeof value === 'object') {
      tracks.push(...extractTracksFromJsonLdObject(value));
    }
  }

  return tracks;
}

/**
 * Extract track from schema.org record
 */
function extractTrackFromSchema(record: Record<string, unknown>): EmbeddedTrack | null {
  const name = record.name as string | undefined;
  const artist = extractArtistFromSchema(record);

  if (name && artist) {
    return {
      artist,
      title: name,
      position: typeof record.position === 'number' ? record.position : undefined,
    };
  }

  return null;
}

/**
 * Extract artist name from schema record
 */
function extractArtistFromSchema(record: Record<string, unknown>): string | undefined {
  const byArtist = record.byArtist;

  if (typeof byArtist === 'string') return byArtist;

  if (byArtist && typeof byArtist === 'object') {
    const artistObj = byArtist as Record<string, unknown>;
    if (typeof artistObj.name === 'string') return artistObj.name;
  }

  // Check creator as fallback
  const creator = record.creator;
  if (typeof creator === 'string') return creator;
  if (creator && typeof creator === 'object') {
    const creatorObj = creator as Record<string, unknown>;
    if (typeof creatorObj.name === 'string') return creatorObj.name;
  }

  return undefined;
}

/**
 * Extract from Next.js __NEXT_DATA__ script
 */
function extractFromNextData(html: string): EmbeddedExtractionResult {
  const tracks: EmbeddedTrack[] = [];

  const nextDataRegex = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i;
  const match = html.match(nextDataRegex);

  if (match) {
    try {
      const data = JSON.parse(match[1]);
      const extracted = findTracksInObject(data);
      tracks.push(...extracted);
    } catch {
      // Invalid JSON
    }
  }

  return { tracks: normalizePositions(tracks), source: 'next-data' };
}

/**
 * Extract from Next.js RSC payloads (self.__next_f.push)
 * Handles both JSON data and RSC text chunks (T format)
 */
function extractFromNextRsc(html: string): EmbeddedExtractionResult {
  const tracks: EmbeddedTrack[] = [];

  // Match self.__next_f.push patterns
  const rscRegex = /self\.__next_f\.push\(\s*\[([\s\S]*?)\]\s*\)/g;
  const rscMatches = html.matchAll(rscRegex);

  for (const match of rscMatches) {
    try {
      // RSC format: [index, "data..."]
      const content = match[1];

      // Extract the data string (usually the second element)
      // Match RSC data string - use [\s\S]* instead of .* with 's' flag for compatibility
      const stringMatch = content.match(/,\s*["']([\s\S]*)["']\s*$/);
      if (stringMatch) {
        const decoded = stringMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');

        // NEW: Look for RSC text chunks with HTML tracklists
        // Format: "XX:T<hex_length>,<html_content>" where XX is hex index
        // These contain HTML like "Artist - Title<br>Artist - Title<br>..."
        const textChunkMatches = decoded.matchAll(/[0-9a-f]+:T[0-9a-f]+,([^"]*)/gi);
        for (const textMatch of textChunkMatches) {
          const htmlContent = textMatch[1];
          // Decode HTML entities
          const decodedHtml = htmlContent
            .replace(/\\u003c/g, '<')
            .replace(/\\u003e/g, '>')
            .replace(/\\u0026/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/&atilde;/g, 'ã')
            .replace(/&eacute;/g, 'é')
            .replace(/&oacute;/g, 'ó');

          // Extract tracks from HTML content (Artist - Title separated by <br>)
          const htmlTracks = extractTracksFromHtmlContent(decodedHtml);
          if (htmlTracks.length >= 3) {
            // Only add if we found multiple tracks (likely a tracklist)
            tracks.push(...htmlTracks);
          }
        }

        // Try to find JSON objects within the decoded content
        const jsonMatches = decoded.matchAll(/\{[^{}]*"(?:track|artist|title|name)"[^{}]*\}/gi);
        for (const jsonMatch of jsonMatches) {
          try {
            const obj = JSON.parse(jsonMatch[0]);
            const extracted = findTracksInObject(obj);
            tracks.push(...extracted);
          } catch {
            // Not valid JSON
          }
        }

        // Also look for array patterns
        const arrayMatches = decoded.matchAll(/\[(?:[^\[\]]*\{[^{}]*"(?:track|artist|title)"[^{}]*\}[^\[\]]*)+\]/gi);
        for (const arrayMatch of arrayMatches) {
          try {
            const arr = JSON.parse(arrayMatch[0]);
            const extracted = findTracksInObject(arr);
            tracks.push(...extracted);
          } catch {
            // Not valid JSON
          }
        }
      }
    } catch {
      // Parse error, continue
    }
  }

  return { tracks: normalizePositions(tracks), source: 'next-rsc' };
}

/**
 * Extract tracks from HTML content with "Artist - Title" format
 * Common in radio station sites like Worldwide FM
 */
function extractTracksFromHtmlContent(html: string): EmbeddedTrack[] {
  const tracks: EmbeddedTrack[] = [];

  // Strip HTML tags except <br> which we use as delimiter
  // Replace <br>, <br/>, <br /> with newlines
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<p>/gi, '')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '') // Remove remaining tags
    .trim();

  // Split by newlines
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  for (const line of lines) {
    // Match "Artist - Title" pattern (with various dash types)
    // Must have content on both sides of the dash
    const trackMatch = line.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    if (trackMatch) {
      const artist = trackMatch[1].trim();
      const title = trackMatch[2].trim();

      // Validate: both parts should have reasonable length
      if (artist.length >= 2 && artist.length <= 100 &&
          title.length >= 2 && title.length <= 200) {
        tracks.push({ artist, title });
      }
    }
  }

  return tracks;
}

/**
 * Extract from microdata (itemscope/itemprop attributes)
 */
function extractFromMicrodata(html: string): EmbeddedExtractionResult {
  const tracks: EmbeddedTrack[] = [];

  // Look for MusicRecording itemscopes
  const itemRegex = /<[^>]+itemtype=["'][^"']*MusicRecording[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/gi;
  const itemMatches = html.matchAll(itemRegex);

  for (const match of itemMatches) {
    const content = match[1];

    // Extract name
    const nameMatch = content.match(/itemprop=["']name["'][^>]*>([^<]+)</i);
    // Extract artist
    const artistMatch = content.match(/itemprop=["']byArtist["'][^>]*>([^<]+)</i);

    if (nameMatch && artistMatch) {
      tracks.push({
        title: nameMatch[1].trim(),
        artist: artistMatch[1].trim(),
      });
    }
  }

  return { tracks: normalizePositions(tracks), source: 'microdata' };
}

/**
 * Extract from data attributes
 */
function extractFromDataAttributes(html: string): EmbeddedExtractionResult {
  const tracks: EmbeddedTrack[] = [];

  // Look for elements with track-related data attributes
  const dataAttrRegex = /<[^>]+(?:data-track|data-song|data-artist|data-title)[^>]*>/gi;
  const matches = html.matchAll(dataAttrRegex);

  for (const match of matches) {
    const element = match[0];

    const trackMatch = element.match(/data-track=["']([^"']+)["']/i);
    const artistMatch = element.match(/data-artist=["']([^"']+)["']/i);
    const titleMatch = element.match(/data-title=["']([^"']+)["']/i) ||
                       element.match(/data-track-title=["']([^"']+)["']/i);
    const songMatch = element.match(/data-song=["']([^"']+)["']/i);

    // Try to extract artist - title from combined fields
    if (trackMatch || songMatch) {
      const combined = trackMatch?.[1] || songMatch?.[1] || '';
      const parts = combined.split(/\s*[-–—]\s*/);
      if (parts.length >= 2) {
        tracks.push({
          artist: parts[0].trim(),
          title: parts.slice(1).join(' - ').trim(),
        });
        continue;
      }
    }

    // Use separate fields
    if (artistMatch && titleMatch) {
      tracks.push({
        artist: artistMatch[1].trim(),
        title: titleMatch[1].trim(),
      });
    }
  }

  return { tracks: normalizePositions(tracks), source: 'data-attrs' };
}

/**
 * Generic recursive search for tracks in any object structure
 */
function findTracksInObject(obj: unknown, depth = 0): EmbeddedTrack[] {
  const tracks: EmbeddedTrack[] = [];

  if (depth > 15 || !obj) return tracks;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      tracks.push(...findTracksInObject(item, depth + 1));
    }
    return tracks;
  }

  if (typeof obj !== 'object') return tracks;

  const record = obj as Record<string, unknown>;

  // Check if this object looks like a track
  const track = tryExtractTrack(record);
  if (track) {
    tracks.push(track);
  }

  // Check if this is a tracklist array
  const tracklistKeys = ['tracks', 'tracklist', 'songs', 'items', 'trackList', 'songList'];
  for (const key of tracklistKeys) {
    if (Array.isArray(record[key])) {
      tracks.push(...findTracksInObject(record[key], depth + 1));
    }
  }

  // Recurse into nested objects
  for (const [key, value] of Object.entries(record)) {
    if (value && typeof value === 'object' && !tracklistKeys.includes(key)) {
      tracks.push(...findTracksInObject(value, depth + 1));
    }
  }

  return tracks;
}

/**
 * Try to extract a track from an object with various field naming conventions
 */
function tryExtractTrack(record: Record<string, unknown>): EmbeddedTrack | null {
  // Field name variations for title
  const titleFields = ['title', 'name', 'trackName', 'songName', 'track_name', 'song_name'];
  // Field name variations for artist
  const artistFields = ['artist', 'artistName', 'byArtist', 'artist_name', 'creator', 'performer'];

  let title: string | undefined;
  let artist: string | undefined;
  let position: number | undefined;

  // Find title
  for (const field of titleFields) {
    if (typeof record[field] === 'string' && record[field]) {
      title = record[field] as string;
      break;
    }
  }

  // Find artist
  for (const field of artistFields) {
    const value = record[field];
    if (typeof value === 'string' && value) {
      artist = value;
      break;
    }
    if (value && typeof value === 'object') {
      const artistObj = value as Record<string, unknown>;
      if (typeof artistObj.name === 'string') {
        artist = artistObj.name;
        break;
      }
    }
  }

  // Find position
  const positionFields = ['position', 'index', 'trackNumber', 'track_number', 'order'];
  for (const field of positionFields) {
    if (typeof record[field] === 'number') {
      position = record[field] as number;
      break;
    }
  }

  if (title && artist) {
    return { title, artist, position };
  }

  return null;
}

/**
 * Normalize track positions (deduplicate and ensure sequential 1-based numbering)
 */
function normalizePositions(tracks: EmbeddedTrack[]): EmbeddedTrack[] {
  if (tracks.length === 0) return tracks;

  // Deduplicate tracks based on artist + title (case-insensitive)
  const seen = new Set<string>();
  const uniqueTracks: EmbeddedTrack[] = [];

  for (const track of tracks) {
    const key = `${track.artist.toLowerCase()}|${track.title.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTracks.push(track);
    }
  }

  // If some tracks have positions, sort by them
  const hasPositions = uniqueTracks.some((t) => t.position !== undefined);

  if (hasPositions) {
    uniqueTracks.sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
  }

  // Assign sequential positions
  return uniqueTracks.map((track, index) => ({
    ...track,
    position: index + 1,
  }));
}
