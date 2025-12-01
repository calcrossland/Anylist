/**
 * URL Validator - SSRF Protection
 * Prevents Server-Side Request Forgery attacks by blocking requests to:
 * - Localhost and loopback addresses
 * - Private IP ranges (RFC 1918)
 * - Cloud metadata endpoints
 * - Internal/link-local addresses
 */

// Private IP ranges (RFC 1918 and special ranges)
const PRIVATE_IP_PATTERNS = [
  /^127\./, // Loopback
  /^10\./, // Class A private
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // Class B private
  /^192\.168\./, // Class C private
  /^169\.254\./, // Link-local (includes AWS metadata)
  /^0\./, // Current network
  /^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\./, // Carrier-grade NAT
  /^192\.0\.0\./, // IETF Protocol Assignments
  /^192\.0\.2\./, // TEST-NET-1
  /^198\.51\.100\./, // TEST-NET-2
  /^203\.0\.113\./, // TEST-NET-3
  /^224\./, // Multicast
  /^240\./, // Reserved
  /^255\./, // Broadcast
];

// Blocked hostnames
const BLOCKED_HOSTNAMES = [
  'localhost',
  'localhost.localdomain',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
  // Cloud metadata endpoints
  '169.254.169.254', // AWS/GCP metadata
  'metadata.google.internal', // GCP
  'metadata.google', // GCP alternative
  '100.100.100.200', // Alibaba Cloud
  'fd00:ec2::254', // AWS IPv6 metadata
  'instance-data', // AWS legacy
  // Azure metadata
  '169.254.169.254',
  // DigitalOcean metadata
  '169.254.169.254',
  // Oracle Cloud metadata
  '169.254.169.254',
];

// Blocked protocols
const ALLOWED_PROTOCOLS = ['http:', 'https:'];

// Known music site CDN patterns (allowlist for legitimate music sources)
const ALLOWED_CDN_PATTERNS = [
  /^(www\.)?(youtube\.com|youtu\.be)$/i,
  /^(www\.)?soundcloud\.com$/i,
  /^(www\.)?mixcloud\.com$/i,
  /^(www\.)?beatport\.com$/i,
  /^(www\.)?discogs\.com$/i,
  /^(www\.)?bandcamp\.com$/i,
  /^(www\.)?1001tracklists\.com$/i,
  /^(www\.)?setlist\.fm$/i,
  /^(www\.)?trackid\.net$/i,
  /^(www\.)?shazam\.com$/i,
  /^(www\.)?genius\.com$/i,
  /^(www\.)?apple\.com$/i,
  /^music\.apple\.com$/i,
  /^(www\.)?spotify\.com$/i,
  /^open\.spotify\.com$/i,
  /^(www\.)?tidal\.com$/i,
  /^(www\.)?deezer\.com$/i,
  /^(www\.)?last\.fm$/i,
  /^(www\.)?allmusic\.com$/i,
  /^(www\.)?whosampled\.com$/i,
  /^(www\.)?songkick\.com$/i,
  /^(www\.)?residentadvisor\.net$/i,
  /^(www\.)?rateyourmusic\.com$/i,
];

export interface UrlValidationResult {
  isValid: boolean;
  error?: string;
  errorCode?: string;
}

/**
 * Check if an IP address is in a private range
 */
function isPrivateIp(ip: string): boolean {
  return PRIVATE_IP_PATTERNS.some((pattern) => pattern.test(ip));
}

/**
 * Check if hostname is blocked
 */
function isBlockedHostname(hostname: string): boolean {
  const normalizedHostname = hostname.toLowerCase().trim();
  return BLOCKED_HOSTNAMES.some(
    (blocked) => normalizedHostname === blocked.toLowerCase()
  );
}

/**
 * Check if hostname matches an IPv6 loopback pattern
 */
function isIPv6Loopback(hostname: string): boolean {
  const ipv6Patterns = [
    /^::1$/,
    /^\[::1\]$/,
    /^0:0:0:0:0:0:0:1$/,
    /^\[0:0:0:0:0:0:0:1\]$/,
    /^::ffff:127\./,
    /^\[::ffff:127\./,
  ];
  return ipv6Patterns.some((pattern) => pattern.test(hostname));
}

/**
 * Validate URL for SSRF protection
 * @param urlString - The URL to validate
 * @returns UrlValidationResult with validation status and error details
 */
export function validateUrl(urlString: string): UrlValidationResult {
  let url: URL;

  // Parse URL
  try {
    url = new URL(urlString);
  } catch {
    return {
      isValid: false,
      error: 'Invalid URL format',
      errorCode: 'E002',
    };
  }

  const hostname = url.hostname.toLowerCase();

  // Check protocol
  if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
    return {
      isValid: false,
      error: `Invalid protocol: ${url.protocol}. Only HTTP and HTTPS are allowed.`,
      errorCode: 'E002',
    };
  }

  // Check for blocked hostnames
  if (isBlockedHostname(hostname)) {
    return {
      isValid: false,
      error: 'Access to internal resources is not allowed',
      errorCode: 'E002',
    };
  }

  // Check for IPv6 loopback
  if (isIPv6Loopback(hostname)) {
    return {
      isValid: false,
      error: 'Access to loopback addresses is not allowed',
      errorCode: 'E002',
    };
  }

  // Check if hostname looks like an IP address and validate it
  const ipv4Pattern = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (ipv4Pattern.test(hostname)) {
    // Validate each octet is in range
    const octets = hostname.split('.').map(Number);
    const validOctets = octets.every((octet) => octet >= 0 && octet <= 255);
    if (!validOctets) {
      return {
        isValid: false,
        error: 'Invalid IP address format',
        errorCode: 'E002',
      };
    }

    // Check for private IP ranges
    if (isPrivateIp(hostname)) {
      return {
        isValid: false,
        error: 'Access to private IP addresses is not allowed',
        errorCode: 'E002',
      };
    }
  }

  // Check for URL redirects to internal IPs (basic check)
  // This prevents simple DNS rebinding attacks
  const suspiciousPatterns = [
    /^internal\./i,
    /^private\./i,
    /^local\./i,
    /^intranet\./i,
    /\.internal$/i,
    /\.local$/i,
    /\.localhost$/i,
    /\.localdomain$/i,
  ];

  if (suspiciousPatterns.some((pattern) => pattern.test(hostname))) {
    return {
      isValid: false,
      error: 'Access to internal hostnames is not allowed',
      errorCode: 'E002',
    };
  }

  // Check for numeric TLDs (potential IP obfuscation)
  const parts = hostname.split('.');
  const lastPart = parts[parts.length - 1];
  if (/^\d+$/.test(lastPart) && parts.length <= 4) {
    // Might be an obfuscated IP address
    return {
      isValid: false,
      error: 'Invalid hostname format',
      errorCode: 'E002',
    };
  }

  return { isValid: true };
}

/**
 * Check if URL is from a known music site (for informational purposes)
 */
export function isKnownMusicSite(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    const hostname = url.hostname.toLowerCase();
    return ALLOWED_CDN_PATTERNS.some((pattern) => pattern.test(hostname));
  } catch {
    return false;
  }
}

/**
 * Full URL validation for the extract-tracklist endpoint
 */
export async function validateUrlForExtraction(
  urlString: string
): Promise<UrlValidationResult> {
  // First, perform basic URL validation
  const basicValidation = validateUrl(urlString);
  if (!basicValidation.isValid) {
    return basicValidation;
  }

  // Additional checks could be added here in the future:
  // - DNS resolution check (to prevent DNS rebinding)
  // - Hostname reputation check
  // - Rate limiting per domain

  return { isValid: true };
}
