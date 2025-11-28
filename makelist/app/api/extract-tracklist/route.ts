import { type Browser, chromium } from 'playwright';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

export interface ExtractedTrack {
  position: number;
  artist: string;
  title: string;
}

export interface ApiResponse {
  success: boolean;
  data?: {
    sourceUrl: string;
    pageTitle: string;
    tracks: ExtractedTrack[];
  };
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let browser: Browser | null = null;

  try {
    const { url } = await request.json();

    if (!url) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'URL is required' },
        { status: 400 }
      );
    }

    // Validate URL format
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Invalid URL format' },
        { status: 400 }
      );
    }

    // Launch browser with Playwright
    browser = await chromium.launch({
      headless: true,
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    });

    const page = await context.newPage();

    // Navigate to URL with timeout
    await page.goto(url, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });

    // Wait a bit for any lazy-loaded content
    await page.waitForTimeout(2000);

    // Try to click "show more", "load more", "see all" buttons
    const expandButtons = [
      'button:has-text("show more")',
      'button:has-text("Show More")',
      'button:has-text("load more")',
      'button:has-text("Load More")',
      'button:has-text("see all")',
      'button:has-text("See All")',
      'button:has-text("View All")',
      'button:has-text("view all")',
      'a:has-text("show more")',
      'a:has-text("Show More")',
      '[class*="show-more"]',
      '[class*="load-more"]',
      '[class*="expand"]',
    ];

    for (const selector of expandButtons) {
      try {
        const button = await page.locator(selector).first();
        if (await button.isVisible({ timeout: 1000 })) {
          await button.click();
          await page.waitForTimeout(1500); // Wait for content to load
          console.log(`Clicked expand button: ${selector}`);
        }
      } catch {
        // Button not found or not clickable, continue
      }
    }

    // Extract page title
    const pageTitle = await page.title();

    // Get full page text content
    const textContent = await page.evaluate(() => {
      // Remove scripts, styles, and navigation elements
      const elementsToRemove = document.querySelectorAll('script, style, nav, footer, header');
      elementsToRemove.forEach(el => el.remove());

      return document.body.innerText;
    });

    // Close browser
    await browser.close();
    browser = null;

    // Limit content to avoid token limits (approximately 20k characters)
    const truncatedContent = textContent.replace(/\s+/g, ' ').trim().slice(0, 20000);

    // Call DeepSeek API for intelligent extraction
    const deepseekResponse = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: `You are a music tracklist extractor. Extract ALL tracks from webpage content.
Return ONLY a valid JSON array of tracks, no other text.
Each track object must have: "artist" (string), "title" (string), "position" (number starting from 1).
If multiple artists, combine them with commas.
If no tracks found, return an empty array [].
Clean up track titles by removing unnecessary prefixes like "Track:", time stamps, or quality indicators.
IMPORTANT: Extract ALL tracks from the content, not just the first few.`
          },
          {
            role: 'user',
            content: `Extract the COMPLETE tracklist from this webpage content. Make sure to include ALL tracks:\n\n${truncatedContent}`
          }
        ],
        temperature: 0.1,
        max_tokens: 6000,
      }),
    });

    if (!deepseekResponse.ok) {
      const errorData = await deepseekResponse.json();
      throw new Error(`DeepSeek API error: ${errorData.error?.message || 'Unknown error'}`);
    }

    const aiResult = await deepseekResponse.json();
    const aiContent = aiResult.choices[0]?.message?.content || '[]';

    // Parse AI response
    let tracks: ExtractedTrack[];
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = aiContent.match(/\[[\s\S]*\]/);
      tracks = jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    } catch {
      console.error('Failed to parse AI response:', aiContent);
      tracks = [];
    }

    if (tracks.length === 0) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'No tracks found on this page' },
        { status: 404 }
      );
    }

    // Validate and clean track data
    const validTracks = tracks
      .filter(track => track.artist && track.title)
      .map((track, index) => ({
        position: track.position || index + 1,
        artist: String(track.artist).trim(),
        title: String(track.title).trim(),
      }));

    return NextResponse.json<ApiResponse>({
      success: true,
      data: {
        sourceUrl: url,
        pageTitle,
        tracks: validTracks,
      },
    });

  } catch (error) {
    console.error('Error extracting tracklist:', error);

    // Make sure browser is closed on error
    if (browser) {
      try {
        await browser.close();
      } catch (e) {
        console.error('Error closing browser:', e);
      }
    }

    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to extract tracklist',
      },
      { status: 500 }
    );
  }
}
