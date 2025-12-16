/**
 * YouTube Data API Handler
 * Fetches video metadata and comments using YouTube Data API v3
 */

import { logger } from '@/lib/logger';

export interface YouTubeComment {
  text: string;
  authorDisplayName: string;
  likeCount: number;
  isUploader: boolean;
  isPinned: boolean;
}

export interface YouTubeVideoData {
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  comments: YouTubeComment[];
}

interface YouTubeApiError {
  error: {
    code: number;
    message: string;
    errors: Array<{
      message: string;
      domain: string;
      reason: string;
    }>;
  };
}

/**
 * Fetches video details and comments from YouTube Data API
 */
export async function fetchYouTubeData(videoId: string): Promise<YouTubeVideoData> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  const log = logger.child({ videoId, handler: 'youtube' });

  // Debug: Log whether API key is present (not the value)
  log.info('YouTube API check', {
    hasApiKey: Boolean(apiKey),
    apiKeyLength: apiKey?.length || 0,
  });

  if (!apiKey) {
    const error = new Error('YouTube API key not configured. Please add YOUTUBE_API_KEY to your environment variables.');
    log.error('YouTube API key not configured', error);
    throw error;
  }

  log.info('Fetching YouTube video data');

  // Fetch video details (title, description, channel info)
  const videoResponse = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?` +
    `part=snippet&id=${videoId}&key=${apiKey}`,
    { next: { revalidate: 3600 } } // Cache for 1 hour
  );

  if (!videoResponse.ok) {
    const errorData = await videoResponse.json() as YouTubeApiError;
    const apiError = new Error(errorData.error?.message || 'YouTube API request failed');
    log.error('YouTube API video fetch failed', apiError, { errorData });

    if (errorData.error?.code === 403) {
      throw new Error('YouTube API quota exceeded or access denied. Please try again later.');
    }
    throw new Error('Failed to fetch video details from YouTube');
  }

  const videoData = await videoResponse.json();
  const snippet = videoData.items?.[0]?.snippet;

  if (!snippet) {
    log.warn('Video not found', { videoId });
    throw new Error('Video not found. Please check the URL and try again.');
  }

  const channelId = snippet.channelId;
  log.debug('Video details fetched', {
    title: snippet.title,
    channelTitle: snippet.channelTitle
  });

  // Fetch comments with replies (may fail if comments are disabled)
  const comments: YouTubeComment[] = [];

  try {
    // Request snippet AND replies to get inline replies (up to 5 per comment)
    const commentsResponse = await fetch(
      `https://www.googleapis.com/youtube/v3/commentThreads?` +
      `part=snippet,replies&videoId=${videoId}&maxResults=100&order=relevance&key=${apiKey}`,
      { next: { revalidate: 3600 } }
    );

    if (commentsResponse.ok) {
      const commentsData = await commentsResponse.json();

      // Process each comment thread (top-level comment + its replies)
      for (const item of commentsData.items || []) {
        const topComment = item.snippet.topLevelComment.snippet;

        // Add top-level comment
        // Prefer textOriginal over textDisplay to avoid HTML timestamp links
        comments.push({
          text: topComment.textOriginal || topComment.textDisplay || '',
          authorDisplayName: topComment.authorDisplayName,
          likeCount: topComment.likeCount || 0,
          isUploader: topComment.authorChannelId?.value === channelId,
          isPinned: false,
        });

        // Add replies if they exist (YouTube returns up to 5 inline)
        if (item.replies?.comments) {
          for (const reply of item.replies.comments) {
            const replySnippet = reply.snippet;
            // Prefer textOriginal over textDisplay to avoid HTML timestamp links
            comments.push({
              text: replySnippet.textOriginal || replySnippet.textDisplay || '',
              authorDisplayName: replySnippet.authorDisplayName,
              likeCount: replySnippet.likeCount || 0,
              isUploader: replySnippet.authorChannelId?.value === channelId,
              isPinned: false,
            });
          }
        }

        // If there are more replies than returned inline, fetch them separately
        // Boiler Room pattern: tracklists often in replies to pinned comments
        const totalReplies = item.snippet.totalReplyCount || 0;
        const inlineReplies = item.replies?.comments?.length || 0;

        if (totalReplies > inlineReplies && totalReplies <= 100) {
          // Fetch additional replies for this comment thread
          const parentId = item.snippet.topLevelComment.id;
          try {
            const repliesResponse = await fetch(
              `https://www.googleapis.com/youtube/v3/comments?` +
              `part=snippet&parentId=${parentId}&maxResults=100&key=${apiKey}`,
              { next: { revalidate: 3600 } }
            );

            if (repliesResponse.ok) {
              const repliesData = await repliesResponse.json();
              for (const reply of repliesData.items || []) {
                const replySnippet = reply.snippet;
                // Avoid duplicates from inline replies
                // Prefer textOriginal for clean text without HTML
                const replyText = replySnippet.textOriginal || replySnippet.textDisplay || '';
                const isDuplicate = comments.some(c => c.text === replyText);
                if (!isDuplicate) {
                  comments.push({
                    text: replyText,
                    authorDisplayName: replySnippet.authorDisplayName,
                    likeCount: replySnippet.likeCount || 0,
                    isUploader: replySnippet.authorChannelId?.value === channelId,
                    isPinned: false,
                  });
                }
              }
            }
          } catch {
            // Continue if fetching additional replies fails
          }
        }
      }

      log.debug('Comments fetched', { commentCount: comments.length });
    } else {
      // Comments might be disabled - this is not an error
      log.info('Could not fetch comments (may be disabled)', { videoId });
    }
  } catch (commentError) {
    // Comments fetch failed - continue without them
    log.warn('Comments fetch failed', { error: commentError });
  }

  return {
    title: snippet.title,
    description: snippet.description || '',
    channelTitle: snippet.channelTitle,
    channelId,
    comments,
  };
}

/**
 * Builds a consolidated text content from YouTube video data
 * Prioritizes sources most likely to contain tracklists
 */
export function buildTracklistContent(data: YouTubeVideoData): string {
  const parts: string[] = [];

  // Add video title for context
  parts.push(`=== VIDEO: ${data.title} by ${data.channelTitle} ===`);

  // Add description first (most common location for tracklists)
  if (data.description) {
    parts.push('\n=== VIDEO DESCRIPTION ===');
    parts.push(data.description);
  }

  // Prioritize uploader comments (very likely to have tracklist)
  const uploaderComments = data.comments.filter(c => c.isUploader);
  if (uploaderComments.length > 0) {
    parts.push('\n=== UPLOADER COMMENTS ===');
    uploaderComments.forEach(c => parts.push(c.text));
  }

  // Regex patterns to detect timestamps (common in tracklists)
  // Matches formats like: 0:00, 00:00, 1:23:45, 16:08, etc.
  const timestampPattern = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;

  // PRIORITY: Find highly-liked comments with tracklist indicators
  // These are community-provided tracklists that get upvoted (Boiler Room pattern)
  const tracklistIndicators = ['tracklist', 'track list', 'setlist', 'set list'];
  const popularTracklistComments = data.comments
    .filter(c => !c.isUploader && c.likeCount >= 100)
    .filter(c => {
      const hasKeyword = tracklistIndicators.some(kw => c.text.toLowerCase().includes(kw));
      const timestamps = c.text.match(new RegExp(timestampPattern, 'g'));
      const hasTimestamps = timestamps && timestamps.length >= 3;
      return hasKeyword || hasTimestamps;
    })
    .sort((a, b) => b.likeCount - a.likeCount)
    .slice(0, 5);

  if (popularTracklistComments.length > 0) {
    parts.push('\n=== COMMUNITY TRACKLIST COMMENTS (HIGHLY UPVOTED) ===');
    popularTracklistComments.forEach(c => {
      parts.push(`[${c.likeCount} likes] ${c.text}`);
    });
  }

  // Add top popular comments for general context
  const popularComments = data.comments
    .filter(c => !c.isUploader && c.likeCount >= 3)
    .filter(c => !popularTracklistComments.includes(c)) // Avoid duplicates
    .sort((a, b) => b.likeCount - a.likeCount)
    .slice(0, 15);

  if (popularComments.length > 0) {
    parts.push('\n=== POPULAR COMMENTS ===');
    popularComments.forEach(c => {
      parts.push(`[${c.likeCount} likes] ${c.text}`);
    });
  }

  // Add comments containing tracklist keywords or timestamp patterns
  const tracklistKeywords = [
    'tracklist',
    'track list',
    'songs:',
    'tracks:',
    'setlist',
    'set list',
    'playlist:',
    'id?',
    'song id',
    'track id',
  ];

  // Find comments with timestamps (strong indicator of tracklist)
  const timestampComments = data.comments
    .filter(c => !c.isUploader && c.likeCount < 3)
    .filter(c => {
      // Must have multiple timestamps (at least 3) to be a tracklist
      const matches = c.text.match(new RegExp(timestampPattern, 'g'));
      return matches && matches.length >= 3;
    })
    .slice(0, 10);

  if (timestampComments.length > 0) {
    parts.push('\n=== TIMESTAMP COMMENTS (LIKELY TRACKLISTS) ===');
    timestampComments.forEach(c => parts.push(c.text));
  }

  // Find comments with tracklist keywords
  const keywordComments = data.comments
    .filter(c => !c.isUploader && c.likeCount < 3)
    .filter(c => !timestampComments.includes(c)) // Avoid duplicates
    .filter(c => tracklistKeywords.some(kw => c.text.toLowerCase().includes(kw)))
    .slice(0, 5);

  if (keywordComments.length > 0) {
    parts.push('\n=== TRACKLIST KEYWORD COMMENTS ===');
    keywordComments.forEach(c => parts.push(c.text));
  }

  // Find comments with track-like patterns (Artist - Title format, multiple lines)
  const trackPatternComments = data.comments
    .filter(c => !c.isUploader && c.likeCount < 3)
    .filter(c => !timestampComments.includes(c) && !keywordComments.includes(c))
    .filter(c => {
      // Look for multiple lines with dash separators (Artist - Title format)
      const lines = c.text.split('\n').filter(line => line.trim());
      const trackLikeLines = lines.filter(line =>
        /[-–—]/.test(line) && line.length > 10 && line.length < 150
      );
      return trackLikeLines.length >= 3;
    })
    .slice(0, 5);

  if (trackPatternComments.length > 0) {
    parts.push('\n=== TRACK PATTERN COMMENTS ===');
    trackPatternComments.forEach(c => parts.push(c.text));
  }

  return parts.join('\n\n');
}

/**
 * Check if YouTube API is configured
 */
export function isYouTubeApiConfigured(): boolean {
  return Boolean(process.env.YOUTUBE_API_KEY);
}
