/**
 * Tracklist Signal Detector
 *
 * Detects keywords and patterns that indicate tracklist data exists on a page,
 * even if the tracks themselves aren't immediately visible in the HTML.
 * Used to trigger progressive extraction escalation.
 */

export interface TracklistSignal {
  detected: boolean;
  confidence: 'high' | 'medium' | 'low' | 'none';
  indicators: string[];
  trackCountHint?: number;
}

/**
 * Primary keywords that strongly indicate tracklist presence
 */
const PRIMARY_KEYWORDS = [
  'tracklist',
  'track list',
  'track-list',
  'setlist',
  'set list',
  'set-list',
  'playlist',
  'play list',
];

/**
 * Secondary keywords that suggest tracklist presence
 */
const SECONDARY_KEYWORDS = [
  'songs played',
  'tracks played',
  'tracks:',
  'view tracklist',
  'show tracklist',
  'hide tracklist',
  'expand tracklist',
  'full tracklist',
  'complete tracklist',
  'song list',
  'track listing',
];

/**
 * Pattern to detect track count indicators like "Tracklist (50 tracks)" or "12 songs"
 */
const TRACK_COUNT_PATTERNS = [
  /tracklist\s*\(?\s*(\d+)\s*(?:tracks?|songs?)\s*\)?/i,
  /(\d+)\s*(?:tracks?|songs?)\s*(?:in\s*)?(?:this\s*)?(?:set|playlist|tracklist)/i,
  /(?:set|playlist|tracklist)\s*(?:with\s*)?(\d+)\s*(?:tracks?|songs?)/i,
  /showing\s*(\d+)\s*(?:of\s*\d+\s*)?tracks/i,
];

/**
 * Patterns that indicate interactive tracklist elements (buttons, toggles)
 */
const INTERACTIVE_PATTERNS = [
  /(?:click|tap|press)\s*(?:to\s*)?(?:view|show|expand|reveal)\s*tracklist/i,
  /tracklist\s*(?:button|toggle|expand|collapse)/i,
  /<button[^>]*>.*?tracklist.*?<\/button>/i,
  /aria-label=["'][^"']*tracklist[^"']*["']/i,
];

/**
 * Detect tracklist signals in page content
 */
export function detectTracklistSignal(
  content: string,
  rawHtml?: string
): TracklistSignal {
  const contentLower = content.toLowerCase();
  const htmlLower = rawHtml?.toLowerCase() || contentLower;
  const indicators: string[] = [];
  let trackCountHint: number | undefined;

  // Check primary keywords (high confidence)
  const primaryMatches = PRIMARY_KEYWORDS.filter((kw) =>
    contentLower.includes(kw)
  );
  if (primaryMatches.length > 0) {
    indicators.push(...primaryMatches.map((kw) => `primary: "${kw}"`));
  }

  // Check secondary keywords (medium confidence)
  const secondaryMatches = SECONDARY_KEYWORDS.filter((kw) =>
    contentLower.includes(kw)
  );
  if (secondaryMatches.length > 0) {
    indicators.push(...secondaryMatches.map((kw) => `secondary: "${kw}"`));
  }

  // Check for track count patterns
  for (const pattern of TRACK_COUNT_PATTERNS) {
    const match = content.match(pattern);
    if (match && match[1]) {
      const count = parseInt(match[1], 10);
      if (count > 0 && count < 500) {
        // Sanity check
        trackCountHint = count;
        indicators.push(`track count hint: ${count}`);
        break;
      }
    }
  }

  // Check for interactive elements in HTML
  if (rawHtml) {
    for (const pattern of INTERACTIVE_PATTERNS) {
      if (pattern.test(htmlLower)) {
        indicators.push('interactive element detected');
        break;
      }
    }
  }

  // Calculate confidence based on indicators
  const confidence = calculateConfidence(
    primaryMatches.length,
    secondaryMatches.length,
    trackCountHint !== undefined,
    indicators.some((i) => i.includes('interactive'))
  );

  return {
    detected: confidence !== 'none',
    confidence,
    indicators,
    trackCountHint,
  };
}

/**
 * Calculate confidence level based on signal strength
 */
function calculateConfidence(
  primaryCount: number,
  secondaryCount: number,
  hasTrackCount: boolean,
  hasInteractive: boolean
): TracklistSignal['confidence'] {
  // High confidence: primary keyword + track count, or multiple primary keywords
  if ((primaryCount > 0 && hasTrackCount) || primaryCount >= 2) {
    return 'high';
  }

  // High confidence: primary keyword + interactive element
  if (primaryCount > 0 && hasInteractive) {
    return 'high';
  }

  // Medium confidence: any primary keyword
  if (primaryCount > 0) {
    return 'medium';
  }

  // Low confidence: secondary keywords only
  if (secondaryCount > 0 || hasTrackCount) {
    return 'low';
  }

  return 'none';
}

/**
 * Check if content appears to already contain extracted track data
 * (to avoid unnecessary escalation when tracks are visible)
 */
export function hasVisibleTracks(content: string): boolean {
  // Look for patterns that suggest tracks are already visible in the content
  const trackPatterns = [
    // "1. Artist - Title" or "01. Artist - Title"
    /^\s*\d{1,3}\.\s+[^-\n]+-\s+[^\n]+/m,
    // "Artist - Title" repeated multiple times
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s*[-–—]\s*[^\n]+\n?){3,}/,
    // Numbered list of tracks
    /(?:track\s*)?#?\d{1,3}[.:]\s*[^\n]+\n(?:(?:track\s*)?#?\d{1,3}[.:]\s*[^\n]+\n?){2,}/i,
  ];

  return trackPatterns.some((pattern) => pattern.test(content));
}

/**
 * Extract potential clickable element selectors for tracklist buttons
 * Used by Firecrawl interactive mode
 */
export function getTracklistButtonSelectors(): string[] {
  return [
    // Common button patterns
    'button:has-text("Tracklist")',
    'button:has-text("tracklist")',
    'button:has-text("Show Tracklist")',
    'button:has-text("View Tracklist")',
    '[aria-label*="tracklist" i]',
    '[data-testid*="tracklist" i]',
    // Accordion/expand patterns
    '.tracklist-toggle',
    '.tracklist-expand',
    '[class*="tracklist"][class*="button"]',
    '[class*="tracklist"][class*="toggle"]',
    // Generic expand buttons near tracklist text
    '.accordion-trigger:has-text("Tracklist")',
    '[role="button"]:has-text("Tracklist")',
  ];
}

/**
 * Keywords to search for when clicking interactive elements
 */
const TRACKLIST_CLICK_KEYWORDS = [
  'tracklist',
  'track list',
  'track-list',
  'setlist',
  'set list',
  'set-list',
  'show tracks',
  'view tracks',
  'expand',
  'show more',
  'load more',
];

/**
 * CSS selectors for clickable elements that might reveal tracklists
 */
const CLICKABLE_ELEMENT_SELECTORS = [
  'button',
  '[role="button"]',
  '[class*="toggle"]',
  '[class*="expand"]',
  '[class*="accordion"]',
  '[class*="collapse"]',
  '[class*="tab"]',
  '[data-toggle]',
  '[aria-expanded]',
  '[aria-controls]',
].join(', ');

/**
 * Generate JavaScript code that clicks all elements containing tracklist-related text.
 * This is used with Firecrawl's executeJavascript action since Firecrawl doesn't
 * support Playwright-style :has-text() selectors.
 */
export function getTracklistClickScript(): string {
  return `
    (function() {
      const keywords = ${JSON.stringify(TRACKLIST_CLICK_KEYWORDS)};
      const clickables = document.querySelectorAll('${CLICKABLE_ELEMENT_SELECTORS}');
      let clicked = 0;

      clickables.forEach(el => {
        const text = (el.textContent || '').toLowerCase().trim();
        if (keywords.some(kw => text.includes(kw))) {
          try {
            el.click();
            clicked++;
          } catch (e) {
            // Ignore click errors
          }
        }
      });

      return { clicked };
    })();
  `;
}
