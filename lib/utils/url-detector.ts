/**
 * URL Platform Detection Utility
 * Detects platform type and extracts relevant IDs from URLs
 */

export interface URLInfo {
  platform: 'youtube' | 'soundcloud' | 'generic';
  videoId?: string;
  originalUrl: string;
}

/**
 * Detects the platform and extracts video IDs from URLs
 */
export function detectPlatform(url: string): URLInfo {
  // YouTube URL patterns
  const youtubePatterns = [
    // Standard watch URLs: youtube.com/watch?v=VIDEO_ID
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    // Short URLs: youtu.be/VIDEO_ID
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    // Embed URLs: youtube.com/embed/VIDEO_ID
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    // Shorts: youtube.com/shorts/VIDEO_ID
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    // Live URLs: youtube.com/live/VIDEO_ID
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    // Music URLs: music.youtube.com/watch?v=VIDEO_ID
    /(?:music\.youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of youtubePatterns) {
    const match = url.match(pattern);
    if (match) {
      return {
        platform: 'youtube',
        videoId: match[1],
        originalUrl: url,
      };
    }
  }

  // SoundCloud URL patterns (for future implementation)
  const soundcloudPatterns = [
    /soundcloud\.com\/([^/]+)\/([^/?]+)/,
  ];

  for (const pattern of soundcloudPatterns) {
    if (pattern.test(url)) {
      return {
        platform: 'soundcloud',
        originalUrl: url,
      };
    }
  }

  // Default to generic platform
  return {
    platform: 'generic',
    originalUrl: url,
  };
}

/**
 * Checks if a URL is a YouTube URL
 */
export function isYouTubeUrl(url: string): boolean {
  return detectPlatform(url).platform === 'youtube';
}

/**
 * Extracts YouTube video ID from a URL
 * Returns null if not a valid YouTube URL
 */
export function extractYouTubeVideoId(url: string): string | null {
  const info = detectPlatform(url);
  return info.platform === 'youtube' ? (info.videoId ?? null) : null;
}
