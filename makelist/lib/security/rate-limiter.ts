/**
 * Rate Limiter for Serverless Environments
 *
 * This implementation provides two modes:
 * 1. In-memory fallback (for development/testing)
 * 2. Vercel KV integration (for production - requires @vercel/kv)
 *
 * Note: In-memory rate limiting will NOT work properly on Vercel serverless
 * as each function invocation may run in a fresh instance. For production,
 * configure Vercel KV or Upstash Redis.
 */

export interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number; // Seconds until rate limit resets
}

// Endpoint-specific rate limits
export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  '/api/extract-tracklist': {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 10, // 10 requests per minute (IP limit)
  },
  '/api/spotify/search-track': {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 60, // 60 requests per minute
  },
  '/api/spotify/create-playlist': {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 6, // 6 requests per minute
  },
};

// In-memory store for development/fallback
// WARNING: This does NOT work properly on serverless - use Vercel KV in production
const memoryStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Clean up expired entries from memory store
 */
function cleanupMemoryStore(): void {
  const now = Date.now();
  for (const [key, value] of memoryStore.entries()) {
    if (value.resetAt < now) {
      memoryStore.delete(key);
    }
  }
}

/**
 * Check rate limit using in-memory store
 * NOTE: This is a fallback for development. Use Vercel KV in production.
 */
async function checkRateLimitMemory(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  // Periodic cleanup
  if (Math.random() < 0.1) {
    cleanupMemoryStore();
  }

  const now = Date.now();
  const existing = memoryStore.get(key);

  if (existing && existing.resetAt > now) {
    // Within existing window
    if (existing.count >= config.maxRequests) {
      const retryAfter = Math.ceil((existing.resetAt - now) / 1000);
      return {
        success: false,
        remaining: 0,
        resetAt: existing.resetAt,
        retryAfter,
      };
    }

    existing.count++;
    return {
      success: true,
      remaining: config.maxRequests - existing.count,
      resetAt: existing.resetAt,
    };
  }

  // New window
  const resetAt = now + config.windowMs;
  memoryStore.set(key, { count: 1, resetAt });

  return {
    success: true,
    remaining: config.maxRequests - 1,
    resetAt,
  };
}

/**
 * Check rate limit using Vercel KV (production)
 * This function attempts to use Vercel KV if available, otherwise falls back to memory
 */
async function checkRateLimitKV(
  key: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  try {
    // Dynamic import to avoid build errors if @vercel/kv is not installed
    // @ts-expect-error - Module may not be installed; runtime fallback handles this
    const { kv } = await import('@vercel/kv');

    const now = Date.now();
    const windowKey = `ratelimit:${key}:${Math.floor(now / config.windowMs)}`;

    // Increment counter
    const count = await kv.incr(windowKey);

    // Set expiry on first request in window
    if (count === 1) {
      await kv.expire(windowKey, Math.ceil(config.windowMs / 1000) + 1);
    }

    const resetAt = (Math.floor(now / config.windowMs) + 1) * config.windowMs;

    if (count > config.maxRequests) {
      const retryAfter = Math.ceil((resetAt - now) / 1000);
      return {
        success: false,
        remaining: 0,
        resetAt,
        retryAfter,
      };
    }

    return {
      success: true,
      remaining: config.maxRequests - count,
      resetAt,
    };
  } catch {
    // Vercel KV not available, fall back to memory store
    // Log warning in development only
    if (process.env.NODE_ENV === 'development') {
      console.warn('[RateLimiter] Vercel KV not available, using memory fallback');
    }
    return checkRateLimitMemory(key, config);
  }
}

/**
 * Get client IP address from request headers
 */
export function getClientIp(request: Request): string {
  // Vercel/Cloudflare provide these headers
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }

  // Fallback for development
  return '127.0.0.1';
}

/**
 * Generate rate limit key from IP and endpoint
 */
function generateKey(ip: string, endpoint: string): string {
  // Hash IP for privacy (simple hash, not cryptographic)
  const ipHash = ip
    .split('')
    .reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0)
    .toString(36);

  return `${ipHash}:${endpoint}`;
}

/**
 * Check rate limit for a request
 * @param request - The incoming request
 * @param endpoint - The API endpoint path
 * @returns RateLimitResult with success status and metadata
 */
export async function checkRateLimit(
  request: Request,
  endpoint: string
): Promise<RateLimitResult> {
  const config = RATE_LIMITS[endpoint];

  if (!config) {
    // No rate limit configured for this endpoint
    return {
      success: true,
      remaining: -1, // Unlimited
      resetAt: 0,
    };
  }

  const ip = getClientIp(request);
  const key = generateKey(ip, endpoint);

  // Use Vercel KV if in production, otherwise memory
  if (process.env.VERCEL || process.env.KV_REST_API_URL) {
    return checkRateLimitKV(key, config);
  }

  return checkRateLimitMemory(key, config);
}

/**
 * Create rate limit headers for response
 */
export function createRateLimitHeaders(result: RateLimitResult): Headers {
  const headers = new Headers();

  headers.set('X-RateLimit-Remaining', String(result.remaining));
  headers.set('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));

  if (!result.success && result.retryAfter) {
    headers.set('Retry-After', String(result.retryAfter));
  }

  return headers;
}
