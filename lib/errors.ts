/**
 * Error Code System - User-friendly error messages with actionable guidance
 *
 * Error Format:
 * - User sees: Human-readable message + actionable guidance + small error code
 * - Server logs: Full error details for debugging
 */

export interface AppError {
  code: string;
  message: string;
  guidance: string;
  httpStatus: number;
}

export const ERROR_CODES: Record<string, AppError> = {
  // URL and Request Errors
  E001: {
    code: 'E001',
    message: 'Unable to access this URL',
    guidance:
      'Please check the URL loads in your browser, or try a different link to the same tracklist.',
    httpStatus: 400,
  },
  E002: {
    code: 'E002',
    message: 'Invalid URL format',
    guidance: 'Please enter a complete URL starting with https://',
    httpStatus: 400,
  },

  // Extraction Errors
  E003: {
    code: 'E003',
    message: 'Could not extract tracks from this page',
    guidance:
      "We couldn't find a tracklist on this page. Try a page that shows a numbered list of songs.",
    httpStatus: 404,
  },
  E004: {
    code: 'E004',
    message: 'Spotify search temporarily unavailable',
    guidance: 'Please try again in a few moments.',
    httpStatus: 503,
  },

  // Playlist Creation Errors
  E005: {
    code: 'E005',
    message: 'Unable to create playlist',
    guidance:
      'Please check your Spotify account has permission to create playlists, or try signing in again.',
    httpStatus: 500,
  },

  // Rate Limiting
  E006: {
    code: 'E006',
    message: 'Too many requests',
    guidance: 'Please wait a moment before trying again.',
    httpStatus: 429,
  },

  // Authentication Errors
  E007: {
    code: 'E007',
    message: 'Session expired',
    guidance: 'Please sign in again to continue.',
    httpStatus: 401,
  },
  E008: {
    code: 'E008',
    message: 'Spotify authentication required',
    guidance: 'Please sign in with Spotify to create playlists.',
    httpStatus: 401,
  },

  // Input Validation Errors
  E009: {
    code: 'E009',
    message: 'Invalid request',
    guidance: 'Please check your input and try again.',
    httpStatus: 400,
  },
  E010: {
    code: 'E010',
    message: 'No valid tracks to add',
    guidance:
      'None of the extracted tracks could be found on Spotify. Try a different tracklist source.',
    httpStatus: 400,
  },

  // Scraping Service Errors
  E011: {
    code: 'E011',
    message: 'Extraction service temporarily unavailable',
    guidance:
      'Our content extraction service is at capacity. Please try again in a few minutes.',
    httpStatus: 503,
  },
  E012: {
    code: 'E012',
    message: 'Could not render page content',
    guidance:
      'This website requires special handling. Try a different source for this tracklist.',
    httpStatus: 422,
  },
  E013: {
    code: 'E013',
    message: 'Tracklist detected but could not be extracted',
    guidance:
      'We found a tracklist on this page but couldn\'t extract it. The content may be behind a login or in a format we don\'t support yet. Try copying the tracklist manually.',
    httpStatus: 422,
  },

  // Server Errors
  E500: {
    code: 'E500',
    message: 'Something went wrong',
    guidance: 'Please try again. If the problem persists, try again later.',
    httpStatus: 500,
  },
};

/**
 * Get an AppError by code, with fallback to generic error
 */
export function getError(code: string): AppError {
  return ERROR_CODES[code] || ERROR_CODES.E500;
}

/**
 * Create an error response object for API responses
 */
export function createErrorResponse(
  code: string,
  retryAfter?: number
): {
  success: false;
  error: {
    code: string;
    message: string;
    guidance: string;
    retryAfter?: number;
  };
} {
  const appError = getError(code);
  return {
    success: false,
    error: {
      code: appError.code,
      message: appError.message,
      guidance: appError.guidance,
      ...(retryAfter && { retryAfter }),
    },
  };
}

/**
 * Get HTTP status code for an error
 */
export function getErrorStatus(code: string): number {
  return getError(code).httpStatus;
}

/**
 * Create rate limit error with dynamic retry timing
 */
export function createRateLimitError(retryAfter: number): {
  success: false;
  error: {
    code: string;
    message: string;
    guidance: string;
    retryAfter: number;
  };
} {
  const error = getError('E006');
  return {
    success: false,
    error: {
      code: error.code,
      message: error.message,
      guidance: `Please wait ${retryAfter} seconds before trying again.`,
      retryAfter,
    },
  };
}
