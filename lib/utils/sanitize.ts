/**
 * Content Sanitization Utilities
 *
 * Unicode-aware sanitization that preserves international characters
 * while removing control characters and malicious content.
 */

// Generic/empty titles that should trigger fallback
const GENERIC_TITLES = [
  'home',
  'index',
  'untitled',
  'document',
  'page',
  'welcome',
  '',
];

/**
 * Sanitize playlist name while preserving international characters
 *
 * Rules:
 * - Remove control characters (U+0000-U+001F except tabs/newlines)
 * - Remove zero-width characters (U+200B-U+200D, U+FEFF)
 * - Decode common HTML entities
 * - Preserve international characters (CJK, Arabic, Cyrillic, etc.)
 * - Trim to 100 characters (Spotify limit)
 * - Use fallback for empty/generic titles
 */
export function sanitizePlaylistName(
  title: string,
  sourceDomain?: string
): string {
  let sanitized = title
    // Remove control characters (but keep tabs and newlines for multi-line handling)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    // Remove zero-width characters
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Remove variation selectors
    .replace(/[\uFE00-\uFE0F]/g, '')
    // Decode common HTML entities
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_match, dec) => String.fromCharCode(dec))
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    // Collapse multiple spaces/newlines into single space
    .replace(/\s+/g, ' ')
    // Remove common website suffixes
    .replace(
      /\s*[-|–—]\s*(YouTube|Spotify|SoundCloud|Mixcloud|Beatport|Discogs).*$/i,
      ''
    )
    .trim();

  // Check for generic/empty titles
  if (GENERIC_TITLES.includes(sanitized.toLowerCase())) {
    const date = new Date().toLocaleDateString('en-GB');
    sanitized = sourceDomain
      ? `MakeList - ${extractDomainName(sourceDomain)} - ${date}`
      : `MakeList Playlist - ${date}`;
  }

  // Trim to Spotify's 100 char limit
  if (sanitized.length > 100) {
    // Try to cut at a word boundary
    const truncated = sanitized.substring(0, 97);
    const lastSpace = truncated.lastIndexOf(' ');
    if (lastSpace > 80) {
      sanitized = `${truncated.substring(0, lastSpace)}...`;
    } else {
      sanitized = `${truncated}...`;
    }
  }

  return sanitized;
}

/**
 * Extract a clean domain name from a URL for fallback titles
 */
function extractDomainName(urlOrDomain: string): string {
  try {
    // If it looks like a URL, parse it
    if (urlOrDomain.includes('://')) {
      const url = new URL(urlOrDomain);
      return cleanDomainName(url.hostname);
    }
    return cleanDomainName(urlOrDomain);
  } catch {
    return cleanDomainName(urlOrDomain);
  }
}

/**
 * Clean a domain name for display
 */
function cleanDomainName(hostname: string): string {
  return hostname
    .replace(/^www\./i, '')
    .replace(/\.(com|net|org|io|co|tv|fm)$/i, '')
    .replace(/[.-]/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Sanitize a general string value (for descriptions, etc.)
 */
export function sanitizeString(input: string, maxLength = 1000): string {
  let sanitized = input
    // Remove control characters
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    // Remove zero-width characters
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Collapse multiple spaces
    .replace(/\s+/g, ' ')
    .trim();

  if (sanitized.length > maxLength) {
    sanitized = `${sanitized.substring(0, maxLength - 3)}...`;
  }

  return sanitized;
}

/**
 * Sanitize URL for display (remove tracking parameters)
 */
export function sanitizeUrlForDisplay(url: string): string {
  try {
    const parsed = new URL(url);

    // Remove common tracking parameters
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
      'ref',
      'ref_',
      'source',
    ];

    for (const param of trackingParams) {
      parsed.searchParams.delete(param);
    }

    return parsed.toString();
  } catch {
    return url;
  }
}
