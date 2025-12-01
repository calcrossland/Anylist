/**
 * Scraper Types and Interfaces
 *
 * Shared types for the tiered scraping system.
 */

export interface ScrapingResult {
  textContent: string;
  pageTitle: string;
  method: 'cheerio' | 'firecrawl' | 'youtube-api';
}

export type ScrapingStrategy =
  | 'youtube-api'
  | 'cheerio-first'
  | 'firecrawl-only'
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
