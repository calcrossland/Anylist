/**
 * Structured Logger - Environment-aware logging utility
 *
 * Features:
 * - Environment-aware: Debug logs only in development
 * - Automatic PII/credential sanitization
 * - Structured JSON output for production log aggregation
 * - Request context support
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  userId?: string; // Will be hashed, never raw
  endpoint?: string;
  duration?: number;
  [key: string]: unknown;
}

// Patterns to sanitize from log context
const SENSITIVE_PATTERNS = [
  /access_?token/i,
  /refresh_?token/i,
  /api_?key/i,
  /secret/i,
  /password/i,
  /authorization/i,
  /bearer/i,
  /cookie/i,
  /session/i,
  /credential/i,
  /private_?key/i,
];

// Keys that should be completely removed
const SENSITIVE_KEYS = [
  'accessToken',
  'refreshToken',
  'apiKey',
  'secret',
  'password',
  'authorization',
  'cookie',
  'session',
  'privateKey',
  'clientSecret',
];

/**
 * Hash a string for safe logging (not cryptographic, just obfuscation)
 */
function hashForLogging(value: string): string {
  const hash = value
    .split('')
    .reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0)
    .toString(36);
  return `[hashed:${hash}]`;
}

/**
 * Sanitize a value that might contain sensitive data
 */
function sanitizeValue(key: string, value: unknown): unknown {
  // Check if key is sensitive
  const keyLower = key.toLowerCase();
  if (SENSITIVE_KEYS.some((k) => keyLower.includes(k.toLowerCase()))) {
    return '[REDACTED]';
  }

  // Check if key matches sensitive patterns
  if (SENSITIVE_PATTERNS.some((pattern) => pattern.test(key))) {
    return '[REDACTED]';
  }

  // Check string values for sensitive content
  if (typeof value === 'string') {
    // Hash user IDs for privacy
    if (keyLower === 'userid' || keyLower === 'user_id' || keyLower === 'spotifyid') {
      return hashForLogging(value);
    }

    // Truncate long strings
    if (value.length > 500) {
      return `${value.substring(0, 500)}... [truncated]`;
    }

    // Check for token-like patterns in values
    if (/^(ey|Bearer |Basic )/i.test(value) || value.length > 100) {
      // Might be a token or encoded data
      if (value.includes('.') && value.split('.').length === 3) {
        // Looks like a JWT
        return '[JWT REDACTED]';
      }
    }
  }

  return value;
}

/**
 * Deep sanitize an object for logging
 */
function sanitizeContext(context?: LogContext): LogContext | undefined {
  if (!context) return undefined;

  const sanitized: LogContext = {};

  for (const [key, value] of Object.entries(context)) {
    if (value === undefined || value === null) continue;

    if (typeof value === 'object' && !Array.isArray(value)) {
      // Recursively sanitize nested objects
      sanitized[key] = sanitizeContext(value as LogContext);
    } else if (Array.isArray(value)) {
      // Sanitize arrays
      sanitized[key] = value.map((item, index) =>
        typeof item === 'object'
          ? sanitizeContext(item as LogContext)
          : sanitizeValue(`${key}[${index}]`, item)
      );
    } else {
      sanitized[key] = sanitizeValue(key, value);
    }
  }

  return sanitized;
}

/**
 * Format log entry for output
 */
function formatLogEntry(
  level: LogLevel,
  message: string,
  context?: LogContext,
  error?: Error
): string {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(context && { context: sanitizeContext(context) }),
    ...(error && {
      error: {
        name: error.name,
        message: error.message,
        // Only include stack in development
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
      },
    }),
  };

  // In development, use pretty formatting
  if (process.env.NODE_ENV === 'development') {
    return JSON.stringify(entry, null, 2);
  }

  // In production, use compact JSON for log aggregation
  return JSON.stringify(entry);
}

/**
 * Logger interface for type safety
 */
export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, error: Error | unknown, context?: LogContext): void;
  child(baseContext: LogContext): Logger;
}

/**
 * Structured logger instance
 */
export const logger: Logger = {
  /**
   * Debug level - only logs in development
   */
  debug(message: string, context?: LogContext): void {
    if (process.env.NODE_ENV === 'development') {
      console.log(formatLogEntry('debug', message, context));
    }
    // In production, debug logs are dropped
  },

  /**
   * Info level - logs in all environments
   */
  info(message: string, context?: LogContext): void {
    console.log(formatLogEntry('info', message, context));
  },

  /**
   * Warning level - logs in all environments
   */
  warn(message: string, context?: LogContext): void {
    console.warn(formatLogEntry('warn', message, context));
  },

  /**
   * Error level - logs in all environments with error details
   */
  error(message: string, error: Error | unknown, context?: LogContext): void {
    const errorObj = error instanceof Error ? error : new Error(String(error));
    console.error(formatLogEntry('error', message, context, errorObj));
  },

  /**
   * Create a child logger with preset context
   */
  child(baseContext: LogContext): Logger {
    return {
      debug: (message: string, context?: LogContext) =>
        logger.debug(message, { ...baseContext, ...context }),
      info: (message: string, context?: LogContext) =>
        logger.info(message, { ...baseContext, ...context }),
      warn: (message: string, context?: LogContext) =>
        logger.warn(message, { ...baseContext, ...context }),
      error: (message: string, error: Error | unknown, context?: LogContext) =>
        logger.error(message, error, { ...baseContext, ...context }),
      child: (additionalContext: LogContext) =>
        logger.child({ ...baseContext, ...additionalContext }),
    };
  },
};

/**
 * Generate a unique request ID
 */
export function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
}
