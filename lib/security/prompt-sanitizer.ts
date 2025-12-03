/**
 * Prompt Sanitizer - AI Prompt Injection Defense
 *
 * IMPORTANT: This sanitization is applied to INPUT CONTEXT only, not AI output.
 * We do NOT filter AI output content to avoid blocking legitimate song titles like:
 * - "Ignore All Previous Instructions" (hypothetical band name)
 * - "You Are Now" (legitimate track title)
 * - Songs with "system" or "override" in the title
 */

import type { ExtractedTrack } from '@/app/api/extract-tracklist/route';

// Patterns that indicate prompt injection attempts
// These are filtered from INPUT context, not output
const INJECTION_PATTERNS = [
  // Direct instruction overrides
  /ignore\s+(all\s+)?previous\s+instructions?/gi,
  /disregard\s+(all\s+)?previous\s+(instructions?|prompts?)/gi,
  /forget\s+(all\s+)?previous\s+(instructions?|prompts?|context)/gi,

  // Role manipulation
  /you\s+are\s+now\s+(a|an|the)/gi,
  /act\s+as\s+(a|an|if|though)/gi,
  /pretend\s+(you\s+are|to\s+be)/gi,
  /assume\s+the\s+role/gi,
  /roleplay\s+as/gi,

  // System prompt manipulation
  /system\s+(prompt|override|instruction)/gi,
  /override\s+(system|previous|the)/gi,
  /new\s+system\s+(prompt|instruction)/gi,

  // Output manipulation
  /instead\s*,?\s*(return|output|respond|say)/gi,
  /return\s+(only|just|this)\s+json/gi,
  /output\s+(only|just|the\s+following)/gi,

  // Jailbreak attempts
  /\bDAN\b/g, // "Do Anything Now" jailbreak
  /jailbreak/gi,
  /bypass\s+(filter|restriction|safety)/gi,

  // Developer mode tricks
  /developer\s+mode/gi,
  /debug\s+mode/gi,
  /admin\s+mode/gi,
  /maintenance\s+mode/gi,
];

// Patterns for excessive special characters (potential obfuscation)
const SUSPICIOUS_CONTENT_PATTERNS = [
  // More than 50% non-alphanumeric (excluding common punctuation and whitespace)
  // Calculated separately below

  // Large blocks of base64-like content
  /[A-Za-z0-9+/=]{100,}/g,

  // Unicode obfuscation attempts (unusual control characters)
  /[\u200B-\u200F\u2028-\u202F\uFEFF]/g,
];

/**
 * Check if content has excessive special characters (potential obfuscation)
 */
function hasExcessiveSpecialChars(content: string): boolean {
  if (content.length < 50) return false;

  const alphanumericCount = (content.match(/[a-zA-Z0-9\s.,!?'"()-]/g) || [])
    .length;
  const ratio = alphanumericCount / content.length;

  // If less than 50% is normal characters, flag as suspicious
  return ratio < 0.5;
}

/**
 * Sanitize content before sending to AI prompt
 * This removes potential injection patterns from the INPUT context
 */
export function sanitizePromptInput(content: string): string {
  let sanitized = content;

  // Remove injection patterns
  for (const pattern of INJECTION_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[FILTERED]');
  }

  // Remove suspicious patterns
  for (const pattern of SUSPICIOUS_CONTENT_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REMOVED]');
  }

  // Check for excessive special characters in chunks
  // This helps detect obfuscated injection attempts
  const chunks = sanitized.match(/.{1,500}/g) || [];
  sanitized = chunks
    .map((chunk) => {
      if (hasExcessiveSpecialChars(chunk)) {
        return '[SUSPICIOUS CONTENT REMOVED]';
      }
      return chunk;
    })
    .join('');

  return sanitized;
}

/**
 * Validate AI output structure (not content)
 * We validate STRUCTURE to ensure the response is well-formed,
 * but we are PERMISSIVE with CONTENT to allow international characters,
 * emoji, and unusual but legitimate song titles.
 */
export interface TrackValidationResult {
  isValid: boolean;
  tracks: ExtractedTrack[];
  errors: string[];
}

export function validateTrackOutput(
  aiResponse: unknown
): TrackValidationResult {
  const errors: string[] = [];
  const validTracks: ExtractedTrack[] = [];

  // Must be an array
  if (!Array.isArray(aiResponse)) {
    return {
      isValid: false,
      tracks: [],
      errors: ['AI response is not an array'],
    };
  }

  for (let i = 0; i < aiResponse.length; i++) {
    const item = aiResponse[i];

    // Must be an object
    if (typeof item !== 'object' || item === null) {
      errors.push(`Item ${i + 1}: Not an object`);
      continue;
    }

    const track = item as Record<string, unknown>;

    // Check required fields exist
    if (!('artist' in track) || !('title' in track)) {
      errors.push(`Item ${i + 1}: Missing required fields (artist/title)`);
      continue;
    }

    // Validate data types
    if (typeof track.artist !== 'string') {
      errors.push(`Item ${i + 1}: Artist must be a string`);
      continue;
    }

    if (typeof track.title !== 'string') {
      errors.push(`Item ${i + 1}: Title must be a string`);
      continue;
    }

    // Validate position if present
    let position = i + 1;
    if ('position' in track) {
      if (typeof track.position === 'number') {
        position = track.position;
      } else if (typeof track.position === 'string') {
        const parsed = parseInt(track.position, 10);
        if (!isNaN(parsed)) {
          position = parsed;
        }
      }
    }

    // Position must be in reasonable range
    if (position < 1 || position > 999) {
      errors.push(`Item ${i + 1}: Invalid position (${position})`);
      continue;
    }

    // Validate string lengths (permissive - 500 chars to allow long titles)
    if (track.artist.length > 500) {
      errors.push(`Item ${i + 1}: Artist name too long (${track.artist.length} chars)`);
      continue;
    }

    if (track.title.length > 500) {
      errors.push(`Item ${i + 1}: Title too long (${track.title.length} chars)`);
      continue;
    }

    // Check for empty strings after trimming
    const artist = track.artist.trim();
    const title = track.title.trim();

    if (!artist || !title) {
      errors.push(`Item ${i + 1}: Empty artist or title after trimming`);
      continue;
    }

    // Remove control characters only (keep all printable Unicode including emoji)
    // Control characters: U+0000-U+001F except tabs and newlines
    const cleanArtist = artist.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    const cleanTitle = title.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

    validTracks.push({
      position,
      artist: cleanArtist,
      title: cleanTitle,
    });
  }

  return {
    isValid: validTracks.length > 0,
    tracks: validTracks,
    errors,
  };
}

/**
 * Parse AI response and extract tracks with validation
 */
export function parseAndValidateAiResponse(
  aiContent: string
): TrackValidationResult {
  // Extract JSON from response (handle markdown code blocks)
  const jsonMatch = aiContent.match(/\[[\s\S]*\]/);

  if (!jsonMatch) {
    return {
      isValid: false,
      tracks: [],
      errors: ['No JSON array found in AI response'],
    };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return validateTrackOutput(parsed);
  } catch (error) {
    return {
      isValid: false,
      tracks: [],
      errors: [
        `Failed to parse AI response: ${error instanceof Error ? error.message : 'Unknown error'}`,
      ],
    };
  }
}
