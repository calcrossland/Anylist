/**
 * Scraper Types and Interfaces
 *
 * Shared types for the tiered scraping system.
 */

import type { TracklistSignal } from './tracklist-detector';

export type ScrapingMethod =
  | 'cheerio'
  | 'firecrawl'
  | 'firecrawl-extended'
  | 'firecrawl-interactive'
  | 'firecrawl-scroll'
  | 'embedded-data'
  | 'youtube-api';

export interface ScrapingResult {
  textContent: string;
  pageTitle: string;
  method: ScrapingMethod;
  /** Raw HTML for embedded data extraction */
  rawHtml?: string;
  /** Detected tracklist signal info */
  tracklistSignal?: TracklistSignal;
}

export type ScrapingStrategy =
  | 'youtube-api'
  | 'cheerio-first'
  | 'firecrawl-only'
  | 'firecrawl-scroll'
  | 'cheerio-only';

export interface PlatformConfig {
  strategy: ScrapingStrategy;
  name: string;
}

export class ScrapingError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable: boolean = false
  ) {
    super(message);
    this.name = 'ScrapingError';
  }
}
